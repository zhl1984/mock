import { useMockFileStorage } from "@/test/mock-file-storage";
import { createApp, defineComponent, h, nextTick } from "vue";
import { createPinia } from "pinia";
import Antd, { message } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { createLlmWorkbenchContext } from "./llmWorkbenchFixtures";
let llmApi: typeof import("@/api/llm-image-project");
let Workbench: (typeof import("./index.vue"))["default"];
import { useUserStore } from "@/stores/user";

const testRoute = vi.hoisted(() => ({
  name: "image-annotation-workbench",
  query: {} as Record<string, string>,
}));
const routerPush = vi.hoisted(() => vi.fn());
const routerReplace = vi.hoisted(() => vi.fn());
const toggleObjectDetail = vi.hoisted(() => vi.fn());
const startPaste = vi.hoisted(() => vi.fn());
const cancelPaste = vi.hoisted(() => vi.fn(() => false));
// 用户 store 仅提供审核人；认证请求及其路由依赖不在本测试范围。
vi.mock("@/api/auth", () => ({ getMemberInfoApi: vi.fn() }));
// 页面测试只验证标注和配置协作，图片加载成功状态由帧 API 专项测试覆盖。
vi.mock("@/api/llm-image-annotation-workbench", () => ({
  loadLlmAnnotationFrame: vi.fn(async (sampleId: string, frame: number) => ({
    sampleId,
    frame,
    sceneOffset: 0,
  })),
}));
// 隔离绘制与动画；保留页面保存按钮、状态和真实存储 API。
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => testRoute,
  useRouter: () => ({
    push: routerPush,
    replace: routerReplace,
    back: vi.fn(),
  }),
}));
vi.mock("./components/AnnotationCanvas.vue", () => ({
  default: {
    props: [
      "loading",
      "showLabels",
      "showMeasurement",
      "readonly",
      "imageUrl",
      "results",
    ],
    setup: () => ({ startPaste, cancelPaste }),
    emits: ["create", "toolDrop", "transform"],
    template: `<div :data-image-url="imageUrl" :data-target-count="results?.length" :data-readonly="readonly" :data-show-labels="showLabels" :data-show-measurement="showMeasurement"><button :disabled="loading" @click="$emit('create', {label:'小轿车', x:10,y:10,width:20,height:20,visible:true,isAiSuggestion:false,shape:'rectangle'})">绘制测试矩形</button><button @click="$emit('transform', 'object-1', {x:20,y:10,width:30,height:20})">移动模型目标</button><button @click="$emit('toolDrop', 'move')">拖入移动工具</button></div>`,
  },
}));
vi.mock("./components/AnnotationResultPanel.vue", () => ({
  default: {
    props: ["selectedResultId"],
    emits: [
      "qualityComment",
      "sampleComment",
      "commentSelect",
      "deleteComment",
      "deleteResult",
      "select",
      "visibilityChange",
      "groupVisibilityChange",
      "updateResult",
    ],
    setup: () => ({
      openComments: vi.fn(),
      focusResult: vi.fn(),
      toggleObjectDetail,
    }),
    template: `<div><slot name="llm-details"/><output aria-label="测试选中对象">{{selectedResultId || '未选中'}}</output>
      <button @click="$emit('sampleComment')">样本批注</button>
      <button @click="$emit('commentSelect', '样本')">定位样本批注</button>
      <button @click="$emit('qualityComment', 'result-1')">批注车辆1</button>
      <button @click="$emit('qualityComment', 'result-2')">批注车辆2</button>
      <button @click="$emit('commentSelect', '已删除对象1')">定位已删除对象</button>
      <button @click="$emit('deleteComment', 'comment-1')">删除样本批注</button>
      <button @click="$emit('deleteComment', 'comment-2')">删除车辆批注</button>
      <button @click="$emit('deleteComment', 'comment-4')">删除历史批注</button>
      <button @click="$emit('deleteComment', 'current-comment-1')">删除当前批注1</button>
      <button @click="$emit('deleteComment', 'current-comment-2')">删除当前批注2</button>
      <button @click="$emit('deleteResult', 'result-1')">删除车辆对象</button>
      <button @click="$emit('select', 'result-1')">选中车辆对象</button>
      <button @click="$emit('updateResult', {labelName:'已修复名称'})">修复对象名称</button>
      <button @click="$emit('select', 'global-weather')">选中环境标签</button>
      <button @click="$emit('visibilityChange', 'result-1')">切换车辆对象可见性</button>
      <button @click="$emit('groupVisibilityChange', '车辆')">切换车辆类别可见性</button>
    </div>`,
  },
}));

let dispose = () => {};
useMockFileStorage();

beforeEach(async () => {
  vi.resetModules();
  llmApi = await import("@/api/llm-image-project");
  Workbench = (await import("./index.vue")).default;
  // Ant Design 表单栅格依赖浏览器媒体查询，JSDOM 需要提供兼容实现。
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  testRoute.name = "image-annotation-workbench";
  testRoute.query = {};
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  // JSDOM 不提供浏览器尺寸观察器；配置面板挂载时会注册画布尺寸监听。
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  routerPush.mockReset();
  routerReplace.mockReset();
  toggleObjectDetail.mockClear();
  startPaste.mockClear();
  cancelPaste.mockClear();
  vi.spyOn(message, "success");
  vi.spyOn(message, "error");
  vi.spyOn(message, "info");
  vi.spyOn(message, "warning");
});
afterEach(() => {
  dispose();
  message.destroy();
  vi.unstubAllGlobals();
});

/** 挂载真实工作台，保留页面按钮和 mock API 的保存协作。 */
function mountPage(): HTMLElement {
  const root = document.createElement("div");
  document.body.append(root);
  const app = createApp(defineComponent({ render: () => h(Workbench) }));
  const pinia = createPinia();
  app.use(pinia).use(i18n).use(Antd);
  useUserStore(pinia).user = {
    userName: "测试审核人",
    loginName: "reviewer",
  } as NonNullable<ReturnType<typeof useUserStore>["user"]>;
  app.mount(root);
  dispose = () => {
    app.unmount();
    root.remove();
  };
  return root;
}

/** 按无障碍名称或可见名称操作，同时支持纯图标按钮和文字按钮。 */
function click(page: HTMLElement, label: string): void {
  const button = Array.from(page.querySelectorAll("button")).find(
    // Ant Design 会在两个汉字按钮文字之间插入空格，按可见文案匹配。
    (item) =>
      (item.getAttribute("aria-label") ?? item.textContent)?.replace(
        /\s/g,
        "",
      ) === label.replace(/\s/g, ""),
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  button.click();
}

// 大模型工作台通过真实任务上下文驱动画布和保存。
describe("大模型工作台接入", () => {
  it("试标标注新标签页定位指定样本并只读展示图片和原标注，切图不混入演示结果", async () => {
    const fixture = createLlmWorkbenchContext();
    fixture.reviewLevel = undefined;
    fixture.canEdit = false;
    const second = structuredClone(fixture.sample);
    second.id = "dataset-real-10";
    second.name = "第二张试标图片";
    second.imageUrl = "/second-trial.jpg";
    second.result!.current = {
      data: { targets: [], tags: { road: "郊区" }, caption: "第二张标注描述" },
    };
    second.result!.objects = [];
    second.result!.tags = { road: "郊区" };
    second.result!.caption = "第二张标注描述";
    fixture.task.samples.push(second);
    const frameApi = await import("@/api/llm-image-annotation-workbench");
    // 真实资源经任务上下文读取，不能只在标题中换样本而保留演示底图。
    const frame = vi
      .spyOn(frameApi, "loadLlmAnnotationFrame")
      .mockImplementation(async (id, frame) => {
        const sample = fixture.task.samples.find((sample) => sample.id === id)!;
        return {
          sampleId: id,
          frame,
          sceneOffset: 0,
          imageUrl: sample?.imageUrl,
          imageWidth: sample?.imageWidth,
          imageHeight: sample?.imageHeight,
        };
      });
    vi.spyOn(llmApi, "getLlmProject").mockResolvedValue(fixture.project);
    const load = vi
      .spyOn(llmApi, "getLlmWorkbenchContext")
      .mockImplementation(async (_project, _task, id) => ({
        ...fixture,
        sample:
          fixture.task.samples.find((sample) => sample.id === id) ??
          fixture.sample,
      }));
    testRoute.query = {
      projectId: "PJ-LLM",
      taskId: "ann-1",
      itemId: second.id,
    };
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(load).toHaveBeenCalledWith("PJ-LLM", "ann-1", second.id);
    expect(
      page.querySelector('[aria-label="当前样本序号"]')?.getAttribute("title"),
    ).toBe(second.name);
    expect(
      page.querySelector("[data-readonly]")?.getAttribute("data-readonly"),
    ).toBe("true");
    expect(page.textContent).toContain("第二张标注描述");
    expect(page.textContent).toContain("郊区");
    expect(frame).toHaveBeenCalledWith(second.id, 1, {
      projectId: "PJ-LLM",
      taskId: "ann-1",
    });
    await vi.waitFor(() =>
      expect(
        page.querySelector("[data-image-url]")?.getAttribute("data-image-url"),
      ).toBe(second.imageUrl),
    );
    expect(
      page
        .querySelector("[data-target-count]")
        ?.getAttribute("data-target-count"),
    ).toBe("0");
    expect(
      page.querySelector('[aria-label="保存修订"]')?.hasAttribute("disabled"),
    ).toBe(true);
    click(page, "切换到夜间主题");
    await nextTick();
    expect(
      page
        .querySelector("main")
        ?.classList.contains("annotation-workbench--light"),
    ).toBe(false);
    expect(page.textContent).toContain("第二张标注描述");
    click(page, "切换到日间主题");
    await nextTick();
    expect(
      page
        .querySelector("main")
        ?.classList.contains("annotation-workbench--light"),
    ).toBe(true);
    click(page, "上一样本");
    await vi.waitFor(() =>
      expect(
        page
          .querySelector('[aria-label="当前样本序号"]')
          ?.getAttribute("title"),
      ).toBe(fixture.sample.name),
    );
    await vi.waitFor(() => expect(page.textContent).toContain("原描述"));
    await vi.waitFor(() =>
      expect(
        page.querySelector("[data-image-url]")?.getAttribute("data-image-url"),
      ).toBe(fixture.sample.imageUrl),
    );
    expect(
      page
        .querySelector("[data-target-count]")
        ?.getAttribute("data-target-count"),
    ).toBe("1");
    expect(page.textContent).not.toContain("第二张标注描述");
    expect(message.error).not.toHaveBeenCalled();
  });

  it("审核入口锁定真实任务模式，允许修订像素坐标并带版本保存", async () => {
    const fixture = createLlmWorkbenchContext();
    vi.spyOn(llmApi, "getLlmProject").mockResolvedValue(fixture.project);
    vi.spyOn(llmApi, "getLlmWorkbenchContext").mockResolvedValue(fixture);
    const save = vi
      .spyOn(llmApi, "saveLlmSampleResult")
      .mockResolvedValue(fixture.project);
    testRoute.name = "image-annotation-quality";
    testRoute.query = {
      projectId: "PJ-LLM",
      taskId: "review-1",
      itemId: fixture.sample.id,
    };
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(routerReplace).not.toHaveBeenCalled();
    expect(
      page.querySelector("[data-readonly]")?.getAttribute("data-readonly"),
    ).toBe("false");
    expect(
      page.querySelector('[aria-label="当前样本序号"]')?.getAttribute("title"),
    ).toBe("真实样本");
    click(page, "移动模型目标");
    await nextTick();
    expect(page.textContent).not.toContain("本级已审");
    expect(page.querySelector('[data-action="edit"]')).toBeNull();
    const caption = page.querySelector<HTMLTextAreaElement>(
      '[data-field="caption"]',
    )!;
    caption.value = "面板直接修订描述";
    caption.dispatchEvent(new Event("input", { bubbles: true }));
    const road = page.querySelector<HTMLInputElement>('[data-tag="road"]')!;
    road.value = "普通道路";
    road.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    click(page, i18n.global.t("llmImageWorkbench.save"));
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0]).toEqual([
      "PJ-LLM",
      "review-1",
      fixture.sample.id,
      expect.objectContaining({
        extra: { keep: true },
        data: expect.objectContaining({
          caption: "面板直接修订描述",
          tags: { road: "普通道路" },
          targets: [
            expect.objectContaining({
              box: [200, 50, 500, 150],
              untouched: "source",
            }),
          ],
        }),
      }),
      fixture.project.revision,
    ]);
    expect(fixture.sample.result?.raw).toMatchObject({
      data: { targets: [{ box: [100, 50, 300, 150] }] },
    });
  });

  it("仅审核模式允许通过样本而不允许改标", async () => {
    const fixture = createLlmWorkbenchContext();
    fixture.mode = "review-only";
    fixture.canEdit = false;
    vi.spyOn(llmApi, "getLlmProject").mockResolvedValue(fixture.project);
    vi.spyOn(llmApi, "getLlmWorkbenchContext").mockResolvedValue(fixture);
    const review = vi
      .spyOn(llmApi, "reviewLlmSample")
      .mockResolvedValue(fixture.project);
    const save = vi.spyOn(llmApi, "saveLlmSampleResult");
    testRoute.query = {
      projectId: fixture.project.projectCode,
      taskId: fixture.task.reviewTaskIds[0]!,
      itemId: fixture.sample.id,
    };
    const page = mountPage();
    await vi.waitFor(() =>
      expect(
        page.querySelector("[data-readonly]")?.getAttribute("data-readonly"),
      ).toBe("true"),
    );
    const getButton = (key: string) =>
      Array.from(page.querySelectorAll("button")).find(
        (button) =>
          button.getAttribute("aria-label") ===
          i18n.global.t(`llmImageWorkbench.${key}`),
      );
    expect(getButton("save")?.disabled).toBe(true);
    await vi.waitFor(() =>
      expect(getButton("sampleReject")?.disabled).toBe(false),
    );
    getButton("samplePass")?.click();
    await vi.waitFor(() =>
      expect(review).toHaveBeenCalledWith(
        fixture.project.projectCode,
        fixture.task.reviewTaskIds[0],
        fixture.sample.id,
        "pass",
        undefined,
        fixture.project.revision,
      ),
    );
    expect(save).not.toHaveBeenCalled();
  });

  it("样本通过与任务提交独立，缺少驳回原因时保留弹窗并不调用审核API", async () => {
    const fixture = createLlmWorkbenchContext();
    vi.spyOn(llmApi, "getLlmProject").mockResolvedValue(fixture.project);
    vi.spyOn(llmApi, "getLlmWorkbenchContext").mockResolvedValue(fixture);
    vi.spyOn(llmApi, "saveLlmSampleResult").mockResolvedValue(fixture.project);
    const review = vi
      .spyOn(llmApi, "reviewLlmSample")
      .mockResolvedValue(fixture.project);
    const decide = vi
      .spyOn(llmApi, "decideLlmTask")
      .mockResolvedValue(fixture.project);
    testRoute.query = { projectId: "PJ-LLM", taskId: "review-1" };
    const page = mountPage();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    click(page, i18n.global.t("llmImageWorkbench.samplePass"));
    await vi.waitFor(() =>
      expect(review).toHaveBeenCalledWith(
        "PJ-LLM",
        "review-1",
        fixture.sample.id,
        "pass",
        undefined,
        fixture.project.revision,
      ),
    );
    expect(decide).not.toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(page.querySelector("main")?.getAttribute("aria-busy")).toBe(
        "false",
      ),
    );
    expect(page.textContent).not.toContain(
      i18n.global.t("llmImageWorkbench.taskReject"),
    );
    expect(page.textContent).not.toContain(
      i18n.global.t("llmImageWorkbench.taskPass"),
    );
    click(page, "提交");
    await vi.waitFor(() => expect(decide).toHaveBeenCalledOnce());
    expect(decide).toHaveBeenCalledWith(
      "PJ-LLM",
      "review-1",
      "pass",
      undefined,
      fixture.project.revision,
    );
    click(page, i18n.global.t("llmImageWorkbench.sampleReject"));
    await nextTick();
    click(document.body, "确认");
    await nextTick();
    expect(decide).toHaveBeenCalledOnce();
    expect(review).toHaveBeenCalledOnce();
    expect(
      document.querySelector('[placeholder="请输入驳回原因"]'),
    ).toBeTruthy();
  });
});
