import { createApp, h, nextTick, ref, shallowRef } from "vue";
import type { Component } from "vue";
import { createI18n } from "vue-i18n";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import seed from "../../../../mock/data/multimodal-annotation-design-v1.json";
import messages from "@/locales/messages/multimodal-design";
import { isDesignState } from "@/api/multimodal-design/validation";
import type {
  DesignAction,
  DesignSample,
  DesignState,
} from "@/api/multimodal-design";
import MultimodalPage from "@/views/multimodal-design/index.vue";
import ReviewWorkbench from "./ReviewWorkbench.vue";

let context: ReturnType<typeof createContext>;
let leaveGuard: (() => boolean) | undefined;
const cleanups: (() => void)[] = [];
// 隔离持久化与生成时钟，保留真实页面、工作台及任务面板之间的协作。
vi.mock("@/views/multimodal-design/useMultimodalDesign", () => ({
  useMultimodalDesign: () => context,
}));
// 捕获本页注册的离页门禁，避免测试导航触发真实路由或登录请求。
vi.mock("vue-router", () => ({
  useRouter: () => ({
    push: vi.fn(),
    currentRoute: { value: { query: { tab: "review", fromDataset: "demo" } } },
  }),
  onBeforeRouteLeave: (guard: () => boolean) => {
    leaveGuard = guard;
  },
}));
// Ant Design 响应式订阅需要浏览器媒体查询；jsdom 不提供该能力。
Object.defineProperty(window, "matchMedia", {
  configurable: true,
  value: () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }),
});

afterEach(async () => {
  await nextTick();
  cleanups.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
  leaveGuard = undefined;
  vi.restoreAllMocks();
});

/**
 * 使用符合规范的两批结果：A 返修、B 待审核。
 * 两批采用不同身份，能独立验证禁止切换和允许处理其他任务。
 */
function createState(): DesignState {
  const state: unknown = structuredClone(seed);
  // JSON 导入会拓宽元组与字面量类型，先校验完整契约而不是强制断言。
  if (!isDesignState(state)) throw new Error("Invalid seed fixture");
  const sample: DesignSample = {
    id: "sample-a",
    name: "frame-a",
    videoId: "video-a",
    clipId: "clip-a",
    time: 1,
    image: "/mock/multimodal-road.svg",
    status: "success",
    error: "",
    semantic: '{"天气":"晴天","道路风险":"无"}',
    originalSemantic: "原始设计输出",
    objects: [],
  };
  state.batches = [
    {
      id: "batch-a",
      name: "批次A",
      configVersion: 1,
      config: state.config,
      status: "rework",
      reviewLevel: 0,
      samples: [sample],
      rejection: "",
    },
    {
      id: "batch-b",
      name: "批次B",
      configVersion: 1,
      config: structuredClone(state.config),
      status: "review",
      reviewLevel: 1,
      samples: [{ ...sample, id: "sample-b", name: "frame-b" }],
      rejection: "",
    },
  ];
  return state;
}

/**
 * 提供页面完整的编排接口；API 写入由 spy 截获，测试不改 mock 文件。
 * 保留 state、busy、conflict 和 load 的真实页面契约。
 * 只替代外部持久化与时钟，不替换被测交互组件。
 */
function createContext() {
  return {
    state: shallowRef<DesignState | null>(createState()),
    loading: ref(false),
    busy: ref(false),
    error: ref(""),
    conflict: ref(false),
    load: vi.fn(),
    dispatch: vi
      .fn<(action: DesignAction) => Promise<void>>()
      .mockResolvedValue(undefined),
    exportResult: vi.fn(),
  };
}

/**
 * 以真实 Ant Design 和本模块中文文案挂载，卸载只由测试负责。
 * 通过 DOM 观察草稿和按钮行为，不暴露生产测试专用方法。
 * 每个实例独立清理，避免共享下拉或消息容器污染下一项。
 */
function mount(component: Component): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp(component)
    .use(Antd)
    .use(
      createI18n({
        legacy: false,
        locale: "zh",
        messages: { zh: { multimodal: messages } },
      }),
    );
  app.mount(host);
  cleanups.push(() => app.unmount());
  return host;
}

/**
 * 用户操作以可见按钮定位，不读取组件源码或私有内部状态。
 * 断言的是按钮是否可操作及发出的业务事件。
 * 名称来自语言包，不把任意 CSS 或模板文本当作测试目标。
 */
function button(root: Element, label: string): HTMLButtonElement {
  const match = Array.from(root.querySelectorAll("button")).find(
    (item) => item.textContent?.replace(/\s/g, "") === label.replace(/\s/g, ""),
  );
  expect(match, label).toBeTruthy();
  return match!;
}

/**
 * 切换标签后等待真实子面板完成渲染，保留其内部草稿实例。
 * 这条路径专门捕获主页面与任务面板之间的集成回归。
 * 不通过重新挂载工作台模拟用户切换标签。
 */
async function tab(root: Element, label: string): Promise<void> {
  const target = Array.from(
    root.querySelectorAll<HTMLElement>("[role=tab]"),
  ).find((item) => item.textContent?.includes(label));
  expect(target).toBeTruthy();
  target!.click();
  await nextTick();
  await nextTick();
}

/**
 * 模拟语义输入，随后可观察 dirty 门禁与跨面板动作。
 * 输入在组件自己的草稿中，fixture 保存版本保持原值。
 * 下一轮 DOM 更新后检查实际可见的交互状态。
 */
async function edit(root: Element): Promise<void> {
  const input = root.querySelector<HTMLTextAreaElement>("#rw-semantic")!;
  input.value = "尚未保存的人工修订";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
}

/**
 * 显式放弃只调用已有用户按钮，不能用父层重挂载冒充丢弃。
 * 放弃应同时恢复保存内容与解除父级门禁。
 * 因此后续测试可以验证切批和提交重新变得可用。
 */
async function discard(root: Element): Promise<void> {
  button(root, messages.workbench.reset).click();
  await nextTick();
}

describe("review draft integration", () => {
  it("无关批次整体快照刷新保留语义草稿，并通知父级仍有未保存内容", async () => {
    const state = shallowRef(createState());
    const changed = vi.fn();
    const host = mount({
      setup: () => () =>
        h(ReviewWorkbench, {
          state: state.value,
          batch: state.value.batches[0]!,
          busy: false,
          onDirtyChange: changed,
        }),
    });
    await edit(host);
    const next = structuredClone(state.value);
    next.revision += 1;
    next.batches[1]!.name = "其他批次进度更新";
    state.value = next;
    await nextTick();
    expect(host.querySelector<HTMLTextAreaElement>("#rw-semantic")!.value).toBe(
      "尚未保存的人工修订",
    );
    expect(changed).toHaveBeenLastCalledWith({
      batchId: "batch-a",
      dirty: true,
    });
    await discard(host);
    expect(changed).toHaveBeenLastCalledWith({
      batchId: "batch-a",
      dirty: false,
    });
  });

  it("未保存草稿阻止任务提交和切批，明确放弃后恢复提交", async () => {
    context = createContext();
    const host = mount(MultimodalPage);
    await nextTick();
    await edit(host);
    await tab(host, messages.tabs.tasks);
    const cards = host.querySelectorAll(".mt-batch");
    expect(button(cards[0]!, messages.tasks.submit).disabled).toBe(true);
    expect(button(cards[1]!, messages.tasks.open).disabled).toBe(true);
    button(cards[0]!, messages.tasks.submit).click();
    button(cards[1]!, messages.tasks.open).click();
    expect(context.dispatch).not.toHaveBeenCalled();
    await tab(host, messages.tabs.review);
    expect(
      host.querySelector<HTMLInputElement>(".mdp-batch-select input")!.disabled,
    ).toBe(true);
    expect(host.querySelector<HTMLTextAreaElement>("#rw-semantic")!.value).toBe(
      "尚未保存的人工修订",
    );
    await discard(host);
    expect(
      host.querySelector<HTMLInputElement>(".mdp-batch-select input")!.disabled,
    ).toBe(false);
    await tab(host, messages.tabs.tasks);
    const submit = button(
      host.querySelector(".mt-batch")!,
      messages.tasks.submit,
    );
    expect(submit.disabled).toBe(false);
    submit.click();
    await nextTick();
    expect(context.dispatch).toHaveBeenCalledWith({
      type: "submit-review",
      batchId: "batch-a",
    });
  });

  it("跨标签保留草稿，放弃后可以进入另一批次", async () => {
    context = createContext();
    const host = mount(MultimodalPage);
    await nextTick();
    await edit(host);
    await tab(host, messages.tabs.results);
    await tab(host, messages.tabs.review);
    expect(host.querySelector<HTMLTextAreaElement>("#rw-semantic")!.value).toBe(
      "尚未保存的人工修订",
    );
    await discard(host);
    await tab(host, messages.tabs.tasks);
    button(host.querySelectorAll(".mt-batch")[1]!, messages.tasks.open).click();
    await nextTick();
    expect(
      host.querySelector(".mdp-batch-select .ant-select-selection-item")!
        .textContent,
    ).toContain("批次B");
    expect(context.dispatch).not.toHaveBeenCalled();
  });

  it("离页需明确确认丢弃，取消时保留草稿", async () => {
    context = createContext();
    const host = mount(MultimodalPage);
    await nextTick();
    expect(leaveGuard).toBeTypeOf("function");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    expect(leaveGuard!()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    await edit(host);
    expect(leaveGuard!()).toBe(false);
    expect(host.querySelector<HTMLTextAreaElement>("#rw-semantic")!.value).toBe(
      "尚未保存的人工修订",
    );
    confirm.mockReturnValue(true);
    expect(leaveGuard!()).toBe(true);
    await discard(host);
    confirm.mockClear();
    expect(leaveGuard!()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("保留 query 入口与冲突恢复，未保存时阻止重载直到明确放弃", async () => {
    context = createContext();
    context.conflict.value = true;
    const host = mount(MultimodalPage);
    await nextTick();
    expect(host.textContent).toContain(messages.detachedDataset);
    await edit(host);
    button(host, messages.retry).click();
    expect(context.load).not.toHaveBeenCalled();
    await discard(host);
    button(host, messages.retry).click();
    expect(context.load).toHaveBeenCalledOnce();
  });
});
