import { createApp, nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QcPanel from "./QcPanel.vue";
import type { ScenarioCollectHandler } from "../../type";
import type { ScenarioRegisterCollector } from "../../type";
import type { ScenarioLayoutMessageProps } from "../../type";
import { createDemoLabels, createDemoObjects } from "./mock";

/** 挂载业务布局及真实模板，验证输入、收集与历史回显的协作。 */
function createForm(
  registerCollector: ScenarioRegisterCollector,
  messageProps: Partial<ScenarioLayoutMessageProps> = {},
) {
  return createApp(QcPanel, { ...messageProps, registerCollector });
}

const route = vi.hoisted(() => ({ query: {} as Record<string, string> }));
vi.mock("vue-router", () => ({ useRoute: () => route }));

// jsdom 没有媒体查询，补齐 Ant Design 表单实际依赖的浏览器能力。
beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});
afterEach(() => vi.unstubAllGlobals());
describe("Demo mock quality workflow", () => {
  it("两个标签各有两个独立对象，标注不重复且表单字段正确", () => {
    const labels = createDemoLabels();
    const objects = createDemoObjects();
    expect(
      labels.map((label) =>
        label.attributes.map((attribute) => attribute.attributeName),
      ),
    ).toEqual([
      ["时间", "备注"],
      ["尺寸", "备注"],
    ]);
    for (const label of labels)
      expect(
        objects.filter((object) => object.labelKey === label.labelId),
      ).toHaveLength(2);
    expect(new Set(objects.flatMap((object) => object.annotations)).size).toBe(
      4,
    );
    objects[0]!.form["2"] = "edited";
    expect(createDemoObjects()[0]!.form["2"]).toBe("第一条时间记录");
  });
  it("布局接收管理器通信 props，不产生属性继承警告或透传到 DOM", () => {
    route.query = {};
    const element = document.createElement("div");
    const app = createForm(() => () => {}, {
      annotationInfo: null,
      taskId: "1",
      registerMessageHandler: () => () => {},
    });
    const warn = vi.fn();
    app.config.warnHandler = warn;
    app.mount(element);
    try {
      expect(warn).not.toHaveBeenCalled();
      expect(
        element.querySelector(
          "[taskid], [annotationinfo], [registermessagehandler]",
        ),
      ).toBeNull();
    } finally {
      app.unmount();
    }
  });
  it("编辑意见必填、返回模板数据，卸载时注销收集", async () => {
    route.query = {};
    let handler: ScenarioCollectHandler | undefined;
    const unregister = vi.fn();
    const element = document.createElement("div");
    const app = createForm(
      (_purpose: string, collect: ScenarioCollectHandler) => {
        handler = collect;
        return unregister;
      },
    );
    app.mount(element);
    try {
      expect(handler?.({ purpose: "quality-submit" })).toEqual({
        status: false,
        message: "请输入审核意见",
        data: undefined,
      });
      const textarea = element.querySelector("textarea")!;
      textarea.value = "检查通过";
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      expect(handler?.({ purpose: "quality-submit" })).toEqual({
        status: true,
        message: "",
        data: { annotationId: "demo-annotation-1", opinion: "检查通过" },
      });
    } finally {
      app.unmount();
    }
    expect(unregister).toHaveBeenCalledOnce();
  });
  it("历史查看不参与收集，回显样本记录且禁止编辑", () => {
    route.query = { mode: "view", qcId: "demo-qc-2" };
    const register = vi.fn();
    const element = document.createElement("div");
    const app = createForm(register);
    app.mount(element);
    expect(register).not.toHaveBeenCalled();
    expect(element.querySelector("textarea")?.value).toBe(
      "请检查样本整体完整性",
    );
    expect(element.querySelector("textarea")?.disabled).toBe(true);
    app.unmount();
  });
});
