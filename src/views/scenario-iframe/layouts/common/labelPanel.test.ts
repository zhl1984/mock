import {
  createApp,
  h,
  nextTick,
  type App,
  type Component,
  type SetupContext,
} from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import LabelPanel from "./LabelPanel.vue";
import { useControlledLabelPanel } from "./composables/useControlledLabelPanel";
import type { ControlledPanelSnapshot } from "./types";
import type { ScenarioRegisterMessageHandler } from "../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";

vi.mock("vue-router", () => ({
  useRoute: () => ({ query: { taskMode: "ANNOTATION", itemMode: "1" } }),
}));
vi.mock("@/utils", async () => {
  const { lodashUtils } = await import("@/utils/lodash");
  return { default: lodashUtils };
});
// 隔离折叠动画但保留真实 ObjectForm，回归的是用户操作和消息顺序。
vi.mock("../../templates/LabelForm.vue", () => ({
  default: {
    inheritAttrs: false,
    setup(_props: unknown, { slots }: SetupContext) {
      return () => h("div", slots.default?.({ label: { id: 1 } }));
    },
  },
}));
vi.mock("../../templates", async () => {
  const [{ default: label }, { default: object }] = await Promise.all([
    import("../../templates/LabelForm.vue"),
    import("../../templates/ObjectForm.vue"),
  ]);
  return { SCENARIO_TEMPLATE_COMPONENTS: { label, object } };
});

let app: App | undefined;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});

/** 失败用例也释放组件监听和浏览器替身，避免影响其他公共面板测试。 */
afterEach(() => {
  app?.unmount();
  app = undefined;
  host.remove();
  vi.unstubAllGlobals();
});

/** 按用户可见按钮标题定位，不依赖模板内部类名。 */
function button(title: string) {
  const found = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.title === title,
  );
  if (!found) throw new Error(`缺少按钮：${title}`);
  return found;
}

/** 模拟用户输入，驱动真实 v-model 而不直接改写组件内部状态。 */
function typeKeyword(target: Element | null, value: string) {
  const input = target as HTMLInputElement | null;
  if (!input) throw new Error("缺少搜索输入框");
  input.value = value;
  input.dispatchEvent(new Event("input"));
}

/** 同一个挂载入口注册真实 Ant 控件，统一交给 afterEach 释放。 */
function mount(component: Component, props?: Record<string, unknown>) {
  app = createApp(component, props);
  app.use(i18n).use(Antd).mount(host);
}

/** 每次都建立同一份真实关系，策略切换只能改变层级，不能拆分历史标注。 */
function snapshot(multiple: boolean, revision = 1): ControlledPanelSnapshot {
  return {
    context: { taskId: "task", itemId: "item", frameId: "frame", revision },
    labels: [{ id: 1, label: "车辆" }],
    objects: [
      {
        id: "car",
        label: "车辆对象",
        labelKey: 1,
        annotations: ["a", "b"],
        form: {},
      },
    ],
    labelId: 1,
    objectId: "car",
    annotationId: "a",
    readOnly: false,
    annotationNames: { a: "标注甲", b: "标注乙" },
    allowMultipleAnnotationsPerObject: multiple,
  };
}

/** 通过公共 composable 提供受控视图，不手写一套测试专属事件映射。 */
async function mountControlled(disabled = false) {
  const dispatch = vi.fn();
  const register = vi.fn();
  const ready = vi.fn();
  const panel = useControlledLabelPanel({
    scope: () => ({ taskId: "task", itemId: "item" }),
    dispatch,
    allowMultipleAnnotationsPerObject: (): boolean =>
      panel.state.value?.allowMultipleAnnotationsPerObject ?? false,
  });
  panel.acceptSnapshot(snapshot(true));
  mount({
    render: () =>
      h(LabelPanel, {
        controlledView: panel.view.value,
        compact: true,
        disabled,
        registerMessageHandler: register,
        onLabelReady: ready,
      }),
  });
  await nextTick();
  return { panel, dispatch, register, ready };
}

describe("公共 LabelPanel 双接入兼容", () => {
  it("普通受控工作台的编辑属性不发送 road 专属意图", async () => {
    const { dispatch } = await mountControlled();
    button(i18n.global.t("scenarioTemplates.editProperty")).click();
    await nextTick();
    expect(dispatch).not.toHaveBeenCalled();
    button("车辆对象").click();
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      { type: "select-object", objectId: null },
      snapshot(true).context,
    );
  });

  it("旧入口保留同步、选择、显隐、删除保存顺序和卸载注销", async () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    const unregister = vi.fn();
    const activate = vi.fn();
    const visibility = vi.fn();
    const propertyOpen = vi.fn();
    const ready = vi.fn();
    const mutations: string[] = [];
    mount(LabelPanel, {
      labels: [{ id: 1, label: "车辆" }],
      registerMessageHandler(
        handler: Parameters<ScenarioRegisterMessageHandler>[0],
      ) {
        receive = handler;
        return unregister;
      },
      onLabelReady: ready,
      onAnnotationActivate: activate,
      onAnnotationVisibility: visibility,
      onPropertyOpen: propertyOpen,
      onAnnotationRemove: () => mutations.push("remove"),
      onAnnotationsSaveRequest: () => mutations.push("save"),
    });
    expect(ready).toHaveBeenCalledOnce();
    receive?.({
      channel: SCENARIO_MESSAGE_CHANNEL,
      protocolVersion: SCENARIO_PROTOCOL_VERSION,
      source: "scenario",
      target: "label",
      type: "ANNOTATIONS_SYNC",
      payload: {
        action: "sync",
        annotations: [{ annotationId: "a", annotation: { labelId: 1 } }],
      },
    });
    await nextTick();
    button("车辆1").click();
    expect(activate).toHaveBeenLastCalledWith({ annotationId: "a" });
    activate.mockClear();
    button(i18n.global.t("scenarioTemplates.editProperty")).click();
    await nextTick();
    expect(activate).not.toHaveBeenCalled();
    expect(propertyOpen).toHaveBeenCalledOnce();
    button(i18n.global.t("scenarioTemplates.hideObject")).click();
    await nextTick();
    expect(visibility).toHaveBeenLastCalledWith({
      annotationIds: ["a"],
      visible: false,
    });
    expect(activate).toHaveBeenLastCalledWith({ annotationId: null });
    button(i18n.global.t("scenarioTemplates.deleteObject")).click();
    await nextTick();
    expect(mutations).toEqual(["remove", "save"]);
    expect(host.textContent).not.toContain("车辆1");
    app?.unmount();
    app = undefined;
    expect(unregister).toHaveBeenCalledOnce();
  });

  it("对象搜索只按名称过滤并保留原始序号，无命中显示空状态", async () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    mount(LabelPanel, {
      labels: [{ id: 1, label: "车辆" }],
      registerMessageHandler(
        handler: Parameters<ScenarioRegisterMessageHandler>[0],
      ) {
        receive = handler;
        return () => {};
      },
    });
    receive?.({
      channel: SCENARIO_MESSAGE_CHANNEL,
      protocolVersion: SCENARIO_PROTOCOL_VERSION,
      source: "scenario",
      target: "label",
      type: "ANNOTATIONS_SYNC",
      payload: {
        action: "sync",
        annotations: [
          { annotationId: "a", annotation: { labelId: 1 } },
          { annotationId: "b", annotation: { labelId: 1 } },
        ],
      },
    });
    await nextTick();
    // 关键词命中第二条对象，序号必须保留完整集合中的位置。
    typeKeyword(host.querySelector(".slp-search input"), "车辆2");
    await nextTick();
    expect(host.textContent).toContain("车辆2");
    expect(host.textContent).not.toContain("车辆1");
    expect(host.querySelector(".slp-object-index")?.textContent).toBe("2");
    // 无命中时展示统一空状态，而不是清空面板后没有任何反馈。
    typeKeyword(host.querySelector(".slp-search input"), "不存在");
    await nextTick();
    expect(host.textContent).toContain(
      i18n.global.t("scenarioIframeLayout.noSearchResults"),
    );
  });

  it("受控模式不注册旧监听，名称和单多标注层级随配置更新且保留关系", async () => {
    const { panel, dispatch, register, ready } = await mountControlled();
    expect(register).not.toHaveBeenCalled();
    expect(ready).not.toHaveBeenCalled();
    expect(button("b").textContent).toBe("标注乙");
    button("b").click();
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      { type: "select-annotation", objectId: "car", annotationId: "b" },
      snapshot(true).context,
    );
    panel.acceptSnapshot(snapshot(false, 2));
    await nextTick();
    expect(host.querySelector('button[title="b"]')).toBeNull();
    expect(panel.state.value?.objects[0]?.annotations).toEqual(["a", "b"]);
    panel.acceptSnapshot(snapshot(true, 3));
    await nextTick();
    expect(button("b").textContent).toBe("标注乙");
  });

  it("受控删除只发送一次意图，宿主确认前保留对象", async () => {
    const { panel, dispatch } = await mountControlled();
    button(i18n.global.t("scenarioTemplates.deleteObject")).click();
    await nextTick();
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(
      { type: "delete-object", objectId: "car" },
      snapshot(true).context,
    );
    expect(button("车辆对象")).toBeDefined();
    expect(panel.state.value?.objects).toHaveLength(1);
    panel.acceptSnapshot({ ...snapshot(true, 2), objects: [], objectId: null });
    await nextTick();
    expect(host.textContent).not.toContain("车辆对象");
  });

  it("受控只读禁用改名和删除，保留浏览定位", async () => {
    const { dispatch } = await mountControlled(true);
    for (const key of ["rename", "deleteObject"]) {
      const action = button(i18n.global.t(`scenarioTemplates.${key}`));
      expect(action.disabled).toBe(true);
      action.click();
    }
    expect(dispatch).not.toHaveBeenCalled();
    button("b").click();
    expect(dispatch).toHaveBeenCalledOnce();
  });
});
