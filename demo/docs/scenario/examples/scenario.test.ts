import { createApp, h, nextTick, type App } from "vue";
import Antd, { Modal } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  initialAnnotations,
  readAnnotations,
  type ScenarioClient,
} from "./sdk";
import ScenarioDemo from "./ScenarioDemo.vue";
import PlatformDemo from "./PlatformDemo.vue";
import PanelValidation from "./PanelValidation.vue";

const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("vitepress", async () => {
  const { ref } = await import("vue");
  return {
    withBase: (path: string) => path,
    useData: () => ({ isDark: ref(false) }),
  };
});
vi.mock("./sdk", async (original) => ({
  ...(await original<typeof import("./sdk")>()),
  loadScenario: mocks.load,
}));
let app: App | undefined;
let host: HTMLElement | undefined;

/** 每例卸载真实 Vue 组件，确保客户端与 DOM 不跨例残留。 */
afterEach(() => {
  app?.unmount();
  host?.remove();
  app = undefined;
  host = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  mocks.load.mockReset();
});
/** 仅补充 jsdom 缺失的媒体查询，保留 Antdv 和实际组件行为。 */
async function mountDemo(
  variant: "full" | "scene" | "platform" | "validation" = "full",
) {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  host = document.createElement("div");
  document.body.append(host);
  app = createApp({
    render: () =>
      variant === "validation"
        ? h(PanelValidation)
        : variant === "platform"
          ? h(PlatformDemo)
          : h(ScenarioDemo, { variant }),
  });
  app.use(Antd).mount(host);
  await nextTick();
}
/** 根据可见按钮触发用户动作，不依赖组件内部方法或样式。 */
async function click(text: string) {
  const button = [...host!.querySelectorAll("button")].find(
    (item) => item.textContent?.replace(/\s/g, "") === text,
  );
  expect(button).toBeDefined();
  button!.click();
  await nextTick();
  await Promise.resolve();
  await nextTick();
}
/** 模拟 SDK 边界以验证宿主生命周期，不在测试中制造真实网络写入。 */
function clientModule() {
  const destroy = vi.fn();
  const createIframe = vi.fn(
    (url: string, options: { container: HTMLElement }) => {
      const frame = document.createElement("iframe");
      frame.src = url;
      options.container.append(frame);
      return frame;
    },
  );
  const client: ScenarioClient = {
    destroy,
    createIframe,
    removeIframe: vi.fn(),
    syncAnnotations: vi.fn(),
    post: vi.fn(),
    collectData: vi.fn(),
    setTheme: vi.fn(),
  };
  const collectData = vi.mocked(client.collectData);
  collectData.mockResolvedValue([]);
  let callbacks:
    | {
        onAnnotationActive(id: string): void;
        onAnnotationsRemove?(ids: string[]): void;
      }
    | undefined;
  class Client {
    constructor(options: NonNullable<typeof callbacks>) {
      callbacks = options;
      return client;
    }
  }
  // 构造模块保留可读取的真实方法边界，写入 spy 用于防止演示误请求。
  const write = vi.fn();
  Object.assign(Client.prototype, {
    saveAnnotations: write,
    submitAnnotations: write,
    saveQualityIssue: write,
    reviewSample: write,
  });
  return {
    module: { ScenarioMessageClient: Client },
    destroy,
    createIframe,
    write,
    collectData,
    post: client.post,
    removeIframe: client.removeIframe,
    syncAnnotations: client.syncAnnotations,
    setTheme: client.setTheme,
    activate: (id: string) => callbacks?.onAnnotationActive(id),
    removeAnnotations: (ids: string[]) => callbacks?.onAnnotationsRemove?.(ids),
  };
}

describe("新开发面板验证", () => {
  it("平台回传删除会更新快照，收集等待期间阻止重复操作", async () => {
    const sdk = clientModule();
    mocks.load.mockResolvedValue(sdk.module);
    await mountDemo("validation");
    await nextTick();
    sdk.activate("1-1");
    sdk.removeAnnotations(["1-1"]);
    await nextTick();
    await click("全量同步");
    expect(sdk.syncAnnotations).toHaveBeenLastCalledWith({
      action: "sync",
      annotations: initialAnnotations().slice(1),
    });
    let resolve!: (value: []) => void;
    sdk.collectData.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await click("暂存收集");
    await click("提交收集");
    await click("新建标注");
    expect(sdk.collectData).toHaveBeenCalledTimes(1);
    expect(host!.textContent).not.toContain("确认标注");
    resolve([]);
    await Promise.resolve();
    await nextTick();
    expect(host!.textContent).toContain("无参与者");
  });

  it("通用操作发送真实主题、标注快照和收集，不执行审核写入", async () => {
    const sdk = clientModule();
    mocks.load.mockResolvedValue(sdk.module);
    await mountDemo("validation");
    await nextTick();
    await click("切换主题");
    expect(sdk.setTheme).toHaveBeenCalledWith("dark");
    await click("全量同步");
    expect(sdk.syncAnnotations).toHaveBeenLastCalledWith({
      action: "sync",
      annotations: initialAnnotations(),
    });
    await click("车辆1");
    expect(sdk.syncAnnotations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "active",
        annotation: initialAnnotations()[0],
      }),
    );
    await click("隐藏");
    expect(sdk.syncAnnotations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "update",
        annotation: expect.objectContaining({ visible: false }),
        annotations: expect.arrayContaining([
          expect.objectContaining({ annotationId: "1-1", visible: false }),
        ]),
      }),
    );
    await click("新建标注");
    expect(sdk.syncAnnotations).toHaveBeenCalledTimes(3);
    await click("确认标注");
    expect(sdk.syncAnnotations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "add",
        annotations: expect.arrayContaining([
          expect.objectContaining({ name: "新标注" }),
        ]),
      }),
    );
    for (const [button, purpose] of [
      ["暂存收集", "annotation-draft"],
      ["提交收集", "annotation-submit"],
      ["质检收集", "quality-submit"],
    ]) {
      await click(button!);
      expect(sdk.collectData).toHaveBeenLastCalledWith(
        purpose,
        expect.any(Object),
      );
    }
    await click("驳回质检");
    expect(host!.textContent).toContain("审核参数预览");
    expect(sdk.write).not.toHaveBeenCalled();
    await click("质检面板");
    // 编辑保留显隐；删除必须等确认且投递删除后的完整快照。
    await click("编辑");
    await click("确认标注");
    expect(sdk.syncAnnotations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "update",
        annotation: expect.objectContaining({
          annotationId: "1-1",
          visible: false,
        }),
      }),
    );
    const confirm = vi
      .spyOn(Modal, "confirm")
      .mockReturnValue({ destroy: vi.fn(), update: vi.fn() });
    const callsBeforeDelete = vi.mocked(sdk.syncAnnotations).mock.calls.length;
    await click("删除");
    expect(sdk.syncAnnotations).toHaveBeenCalledTimes(callsBeforeDelete);
    await confirm.mock.calls[0]![0].onOk?.();
    await nextTick();
    expect(sdk.syncAnnotations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: "delete",
        annotations: expect.not.arrayContaining([
          expect.objectContaining({ annotationId: "1-1" }),
        ]),
      }),
    );
    await click("质检历史");
    expect(
      host!.querySelectorAll('input[aria-label="面板 URL 后缀"]'),
    ).toHaveLength(3);
  });

  it("通过 SDK 加载与替换面板，默认广播自定义事件并在卸载时销毁会话", async () => {
    const sdk = clientModule();
    mocks.load.mockResolvedValue(sdk.module);
    await mountDemo("validation");
    await nextTick();
    const input = host!.querySelector<HTMLInputElement>(
      'input[aria-label="面板 URL 后缀"]',
    )!;
    input.value = "embodied/1172/13572?layoutId=custom";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    await click("加载面板");
    expect(sdk.createIframe).toHaveBeenCalledTimes(1);
    expect(sdk.createIframe.mock.calls[0]![0]).toContain(
      "/scenario-iframe/embodied/1172/13572?layoutId=custom",
    );
    await click("发送/收集");
    expect(sdk.post).toHaveBeenCalledWith(
      "CUSTOM_EVENT",
      { value: 1 },
      { target: "platform" },
    );
    await click("替换/重新加载");
    expect(sdk.removeIframe).toHaveBeenCalledTimes(1);
    expect(sdk.createIframe).toHaveBeenCalledTimes(2);
    await click("增加面板");
    expect(
      host!.querySelectorAll('input[aria-label="面板 URL 后缀"]'),
    ).toHaveLength(2);
    app!.unmount();
    app = undefined;
    expect(sdk.destroy).toHaveBeenCalledOnce();
  });

  it("SDK 延迟加载时离页不会遗留客户端", async () => {
    const sdk = clientModule();
    let resolve!: (value: typeof sdk.module) => void;
    mocks.load.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await mountDemo("validation");
    app!.unmount();
    app = undefined;
    resolve(sdk.module);
    await Promise.resolve();
    expect(sdk.createIframe).not.toHaveBeenCalled();
    expect(sdk.destroy).not.toHaveBeenCalled();
  });
});

describe("Scenario 演示数据边界", () => {
  it("拒绝非法快照，保留合法空列表的清空含义", () => {
    expect(readAnnotations(null)).toBeUndefined();
    expect(readAnnotations([{ annotationId: "broken" }])).toBeUndefined();
    expect(readAnnotations([])).toEqual([]);
    const first = initialAnnotations();
    first[0]!.note = "changed";
    expect(initialAnnotations()[0]!.note).toBe("");
    expect(readAnnotations(initialAnnotations())).toHaveLength(4);
  });
});
describe("Scenario 工作台生命周期", () => {
  it("场景侧没有平台 iframe，收集显示空参与结果而非成功", async () => {
    const sdk = clientModule();
    mocks.load.mockResolvedValue(sdk.module);
    await mountDemo("scene");
    await click("启动场景");
    expect(sdk.createIframe).not.toHaveBeenCalled();
    await click("全量同步");
    expect(host?.textContent).toContain("registerMessageHandler");
    await click("暂存收集");
    expect(sdk.collectData).toHaveBeenCalledWith(
      "annotation-draft",
      expect.any(Object),
    );
    expect(host?.textContent).toContain("没有参与面板，未执行写入");
  });
  it("审核与主题输出实际参数，不执行写入", async () => {
    const sdk = clientModule();
    mocks.load.mockResolvedValue(sdk.module);
    await mountDemo();
    await click("连接演示面板");
    await click("驳回质检");
    expect(host?.textContent).toContain("审核参数预览，未请求接口");
    expect(host?.textContent).toContain('"reviewResult": "REJECTED"');
    expect(sdk.write).not.toHaveBeenCalled();
    await click("切换主题");
    expect(host?.textContent).toContain("发送 SCENARIO_CONTEXT");
  });
  it("加载失败后可以重试，断开会销毁真实边界实例", async () => {
    const sdk = clientModule();
    mocks.load
      .mockRejectedValueOnce(new Error("产物缺失"))
      .mockResolvedValue(sdk.module);
    await mountDemo();
    await click("连接演示面板");
    expect(host?.textContent).toContain("连接失败，可重新连接");
    await click("连接演示面板");
    expect(sdk.createIframe).toHaveBeenCalledTimes(2);
    await click("断开");
    expect(sdk.destroy).toHaveBeenCalledOnce();
  });
  it("离页后才完成的异步加载不会再创建客户端和面板", async () => {
    const sdk = clientModule();
    let resolve: (value: unknown) => void = () => undefined;
    mocks.load.mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await mountDemo();
    await click("连接演示面板");
    app?.unmount();
    app = undefined;
    resolve(sdk.module);
    await Promise.resolve();
    await nextTick();
    expect(sdk.createIframe).not.toHaveBeenCalled();
  });
});

describe("平台侧演练", () => {
  it("双面板发送参数，重新加载先销毁旧实例", async () => {
    const sdk = clientModule();
    mocks.load.mockResolvedValue(sdk.module);
    await mountDemo("platform");
    await click("加载演练面板");
    expect(sdk.createIframe).toHaveBeenCalledTimes(2);
    const frame = host!.querySelector("iframe")!;
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: location.origin,
        source: frame.contentWindow,
        data: { channel: "scenario-annotation", type: "DEMO_PANEL_READY" },
      }),
    );
    await nextTick();
    await click("发送到平台");
    expect(sdk.post).toHaveBeenCalledWith(
      "SCENARIO_CONTEXT",
      { theme: "light", locale: "zh-CN" },
      { target: "label" },
    );
    await click("重新加载面板");
    expect(sdk.destroy).toHaveBeenCalledOnce();
    expect(sdk.createIframe).toHaveBeenCalledTimes(4);
  });
  it("无关窗口不能伪造当前面板的日志或就绪状态", async () => {
    const sdk = clientModule();
    mocks.load.mockResolvedValue(sdk.module);
    await mountDemo("platform");
    await click("加载演练面板");
    window.dispatchEvent(
      new MessageEvent("message", {
        origin: location.origin,
        source: window,
        data: { channel: "scenario-annotation", type: "FORGED_MESSAGE" },
      }),
    );
    await nextTick();
    expect(host?.textContent).not.toContain("FORGED_MESSAGE");
  });
});
