import {
  createApp,
  h,
  nextTick,
  type App,
  type SetupContext,
  type Component,
} from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import Pc from "./Pc.vue";
import { useRoadPanel } from "./useRoadPanel";
import type { RoadSnapshot } from "./types";
import type {
  ScenarioCollectHandler,
  ScenarioLayoutMessageProps,
  ScenarioRegisterMessageHandler,
} from "../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";

const shared = await vi.hoisted(async () => {
  const { reactive } = await import("vue");
  return {
    route: reactive({
      params: { taskId: "task-1", itemId: "item-1" },
      query: { taskMode: "ANNOTATION", itemMode: "1", roadMock: "", panel: "" },
    }),
    objectAttrs: {} as Record<string, unknown>,
    propertyAttrs: {} as Record<string, unknown>,
    error: vi.fn(),
    success: vi.fn(),
  };
});
vi.mock("vue-router", () => ({ useRoute: () => shared.route }));
// 公共工具入口含业务跳转依赖，此处复用其中真实的纯数据工具。
vi.mock("@/utils", async () => {
  const { lodashUtils } = await import("@/utils/lodash");
  return { default: lodashUtils };
});
vi.mock("ant-design-vue", () => ({
  message: { error: shared.error, success: shared.success },
}));
// 本批受控属性入口不调用旧质检 API，隔离网络层及其路由初始化。
vi.mock("@/views/scenario-iframe/api", () => ({ scenarioIframeApi: {} }));
vi.mock("@/stores/theme", () => ({
  useThemeStore: () => ({ isDark: false }),
}));
// 模板仅提供事件出口，验证布局行为，不绑定公共模板内部 DOM。
vi.mock("../../templates/LabelForm.vue", () => ({
  __esModule: true,
  default: {
    inheritAttrs: false,
    setup(_props: unknown, { slots }: SetupContext) {
      return () => h("div", slots.default?.({ label: { id: 1 } }));
    },
  },
}));
vi.mock("../../templates/ObjectForm.vue", () => ({
  __esModule: true,
  default: {
    inheritAttrs: false,
    setup(_props: unknown, { attrs }: SetupContext) {
      return () => {
        shared.objectAttrs = { ...attrs };
        return null;
      };
    },
  },
}));
vi.mock("../../templates/PropertyForm.vue", () => ({
  __esModule: true,
  default: {
    inheritAttrs: false,
    setup(_props: unknown, { attrs }: SetupContext) {
      return () => {
        shared.propertyAttrs = { ...attrs };
        return null;
      };
    },
  },
}));

let app: App | undefined;

/** 统一保存应用实例，使失败断言也能释放 watch 和消息注册。 */
function mountHarness(component: Component) {
  app = createApp(component);
  app.use(i18n);
  app.component("AEmpty", { render: () => null });
  app.mount(document.createElement("div"));
}

/** 每个用例独立建立可识别对象，便于检查旧回调是否串写。 */
function snapshot(revision = 1): RoadSnapshot {
  return {
    context: {
      taskId: "task-1",
      itemId: "item-1",
      frameId: "frame-1",
      revision,
    },
    labels: [{ id: 1, label: "车辆", schema: [] }],
    objects: ["car-1", "car-2"].map((id) => ({
      id,
      label: id,
      labelKey: 1,
      annotations: [`${id}-annotation`],
      form: { note: id },
    })),
    labelId: 1,
    objectId: "car-1",
    annotationId: null,
    dirty: false,
    readOnly: false,
  };
}

/** 模拟已由消息管理器验证的入站消息与生命周期注册。 */
function registrations() {
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  const collectors = new Map<string, ScenarioCollectHandler>();
  const unregisterMessage = vi.fn();
  const unregisterCollector = vi.fn();
  const props: ScenarioLayoutMessageProps = {
    registerMessageHandler(handler) {
      receive = handler;
      return unregisterMessage;
    },
    registerCollector(purpose, handler) {
      collectors.set(purpose, handler);
      return unregisterCollector;
    },
  };
  return {
    props,
    collectors,
    unregisterMessage,
    unregisterCollector,
    send(payload: RoadSnapshot) {
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "scenario",
        target: "label",
        type: "ROAD_PANEL_SYNC",
        payload,
      });
    },
  };
}

/** 使用真实 composable，隔离与本次状态编排无关的显示控件。 */
function mountPanel() {
  const registration = registrations();
  const intent = vi.fn();
  const ready = vi.fn();
  let panel!: ReturnType<typeof useRoadPanel>;
  mountHarness({
    setup() {
      panel = useRoadPanel(registration.props, intent, ready);
      return () => null;
    },
  });
  return { panel, intent, ready, ...registration };
}

beforeEach(() => {
  shared.route.params = { taskId: "task-1", itemId: "item-1" };
  shared.route.query = {
    taskMode: "ANNOTATION",
    itemMode: "1",
    roadMock: "",
    panel: "",
  };
  shared.objectAttrs = {};
  shared.propertyAttrs = {};
  vi.clearAllMocks();
});
afterEach(() => {
  app?.unmount();
  app = undefined;
});

describe("road 面板会话与事件隔离", () => {
  it("全局标签直接打开属性，浏览权限和过期消息隔离均生效", async () => {
    shared.route.query.panel = "labels";
    shared.route.query.itemMode = "0";
    const registration = registrations();
    const intent = vi.fn();
    mountHarness({
      render: () => h(Pc, { ...registration.props, onRoadIntent: intent }),
    });
    const value = {
      ...snapshot(),
      globalLabels: [{ id: 8, label: "天气", color: "#1677ff" }],
      globalLabelId: 8,
    };
    registration.send(value);
    await nextTick();
    const root = app!._container as HTMLElement;
    const group = Array.from(root.querySelectorAll("section")).find(
      (element) => element.getAttribute("aria-label") === "全局标签",
    );
    expect(group).toBeDefined();
    const toggle = group!.querySelector("button")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(group!.textContent).not.toContain("天气");
    toggle.click();
    await nextTick();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    const buttons = group!.querySelectorAll("button");
    // 全局标签仅有一层可点击条目，不出现显隐、删除或质检按钮。
    expect(buttons).toHaveLength(2);
    expect(buttons[1]!.textContent).toBe("天气");
    expect(buttons[1]!.getAttribute("aria-pressed")).toBe("true");
    buttons[1]!.click();
    expect(intent).toHaveBeenCalledExactlyOnceWith({
      context: value.context,
      action: { type: "open-global-properties", labelId: 8 },
    });
    registration.send({ ...snapshot(2), globalLabels: [] });
    await nextTick();
    buttons[1]!.click();
    expect(intent).toHaveBeenCalledTimes(1);
  });

  it("拒绝结构错误的全局标签快照及不存在的标签打开意图", () => {
    const { panel, send, intent } = mountPanel();
    send({ ...snapshot(), globalLabels: [{ id: 8, label: "天气" }] });
    const invalid = {
      ...snapshot(2),
      globalLabels: [{ id: 8, label: "天气", color: 1 }],
    };
    send(invalid as unknown as RoadSnapshot);
    expect(panel.state.value?.context.revision).toBe(1);
    panel.dispatch(
      { type: "open-global-properties", labelId: 99 },
      snapshot().context,
    );
    expect(intent).not.toHaveBeenCalled();
  });

  it("保留宿主标签颜色并拒绝非字符串颜色的快照", () => {
    const { panel, send } = mountPanel();
    const initial = snapshot();
    initial.labels = [{ ...initial.labels[0]!, color: "#f5222d" }];
    send(initial);
    expect(panel.state.value?.labels[0]?.color).toBe("#f5222d");
    const invalid = snapshot(2);
    Object.assign(invalid.labels[0]!, { color: 123 });
    send(invalid);
    expect(panel.state.value?.context.revision).toBe(1);
    const empty = snapshot(3);
    empty.labels = [{ ...empty.labels[0]!, color: null }];
    send(empty);
    expect(panel.state.value?.labels[0]?.color).toBeNull();
  });

  it("统一多标注配置决定子层级，关闭时不拆分历史关系", () => {
    const { panel, send, intent } = mountPanel();
    const initial = snapshot();
    initial.objects[0]!.annotations.push("historical");
    send(initial);
    expect(panel.showAnnotationHierarchy.value).toBe(false);
    send({
      ...initial,
      context: { ...initial.context, revision: 2 },
      allowMultipleAnnotationsPerObject: true,
    });
    expect(panel.showAnnotationHierarchy.value).toBe(true);
    send({
      ...initial,
      context: { ...initial.context, revision: 3 },
      allowMultipleAnnotationsPerObject: false,
    });
    expect(panel.showAnnotationHierarchy.value).toBe(false);
    expect(panel.state.value?.objects[0]?.annotations).toEqual([
      "car-1-annotation",
      "historical",
    ]);
    expect(intent).not.toHaveBeenCalled();
  });

  it("右栏全局属性使用帧字段值，旧帧回调不串写且禁用时拒绝编辑", async () => {
    shared.route.query.panel = "labels";
    const registration = registrations();
    const intent = vi.fn();
    mountHarness({
      render: () => h(Pc, { ...registration.props, onRoadIntent: intent }),
    });
    const value = snapshot();
    value.hasClassifications = true;
    value.classificationDisabled = false;
    value.classifications = [
      {
        id: "weather",
        attrs: [{ id: "rain", name: "雨量", type: "NUMBER", value: 0 }],
      },
    ];
    registration.send(value);
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(shared.propertyAttrs.values).toEqual({ rain: 0 });
    const staleChange = shared.propertyAttrs.onChange as (
      values: Record<string, unknown>,
    ) => void;
    staleChange({ rain: 2 });
    expect(intent).toHaveBeenCalledExactlyOnceWith({
      context: value.context,
      action: {
        type: "update-classification",
        classificationId: "weather",
        fieldId: "rain",
        value: 2,
      },
    });
    intent.mockClear();
    const next = {
      ...value,
      context: { ...value.context, frameId: "frame-2", revision: 2 },
      classificationDisabled: true,
    };
    registration.send(next);
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    staleChange({ rain: 3 });
    const change = shared.propertyAttrs.onChange as typeof staleChange;
    change({ rain: 4 });
    expect(shared.propertyAttrs.disabled).toBe(true);
    expect(intent).not.toHaveBeenCalled();
  });

  it.each(["labels", "properties"])(
    "分区 %s 仅挂载对应表单且不加载 Mock",
    async (panel) => {
      shared.route.query.panel = panel;
      const registration = registrations();
      mountHarness({ render: () => h(Pc, registration.props) });
      registration.send(snapshot());
      await nextTick();
      await vi.dynamicImportSettled();
      await nextTick();
      expect(Object.keys(shared.objectAttrs).length > 0).toBe(
        panel === "labels",
      );
      expect(Object.keys(shared.propertyAttrs).length > 0).toBe(
        panel === "properties",
      );
    },
  );

  it("非 Mock 等待宿主，唯一 collector 为 UI 快照且卸载释放注册", async () => {
    const result = mountPanel();
    expect(result.panel.state.value).toBeNull();
    expect(result.panel.mock.value).toBeNull();
    expect(result.ready).toHaveBeenCalledOnce();
    expect([...result.collectors.keys()]).toEqual(["road-panel-state"]);
    const collect = result.collectors.get("road-panel-state")!;
    expect(await collect({ purpose: "road-panel-state" })).toEqual({
      valid: false,
      data: null,
    });
    result.send(snapshot());
    const response = await collect({ purpose: "road-panel-state" });
    expect(response.valid).toBe(true);
    expect(response.data).toEqual(snapshot());
    expect(response.data).not.toBe(result.panel.state.value);
    expect(result.intent).not.toHaveBeenCalled();
    app!.unmount();
    app = undefined;
    expect(result.unregisterMessage).toHaveBeenCalledOnce();
    expect(result.unregisterCollector).toHaveBeenCalledOnce();
  });

  it("拒绝旧 revision 和其他 task/item，路由变化清除旧会话", async () => {
    const { panel, send, ready } = mountPanel();
    send(snapshot(3));
    send(snapshot(2));
    const wrongTask = snapshot(4);
    wrongTask.context.taskId = "another-task";
    send(wrongTask);
    const wrongItem = snapshot(5);
    wrongItem.context.itemId = "another-item";
    send(wrongItem);
    expect(panel.state.value).toEqual(snapshot(3));
    shared.route.params.itemId = "item-2";
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(panel.state.value).toBeNull();
    expect(ready).toHaveBeenCalledTimes(2);
    send(snapshot(10));
    expect(panel.state.value).toBeNull();
  });

  it("只读拒绝改名删除及属性修改，但允许选择与显隐", () => {
    const { panel, send, intent } = mountPanel();
    const value = snapshot();
    value.readOnly = true;
    send(value);
    panel.dispatch(
      { type: "rename-object", objectId: "car-1", name: "改名" },
      value.context,
    );
    panel.dispatch({ type: "delete-object", objectId: "car-1" }, value.context);
    panel.dispatch(
      { type: "update-values", objectId: "car-1", values: { note: "修改" } },
      value.context,
    );
    expect(intent).not.toHaveBeenCalled();
    panel.dispatch({ type: "select-object", objectId: "car-2" }, value.context);
    panel.dispatch(
      { type: "object-visibility", objectId: "car-1", visible: false },
      value.context,
    );
    expect(intent).toHaveBeenCalledTimes(2);
    // 宿主确认前保持原快照，不能由发出的意图乐观替换。
    expect(panel.state.value).toEqual(value);
  });

  it("对象切换后旧属性回调无效，删除只发送一次意图", async () => {
    const registration = registrations();
    const intent = vi.fn();
    mountHarness({
      render: () => h(Pc, { ...registration.props, onRoadIntent: intent }),
    });
    registration.send(snapshot());
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    const staleChange = shared.propertyAttrs.onChange as (
      values: Record<string, unknown>,
    ) => void;
    const next = snapshot(2);
    next.objectId = "car-2";
    registration.send(next);
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    staleChange({ note: "过期编辑" });
    expect(intent).not.toHaveBeenCalled();
    const change = shared.propertyAttrs.onChange as typeof staleChange;
    change({ note: "当前编辑" });
    expect(intent).toHaveBeenCalledWith({
      context: next.context,
      action: {
        type: "update-values",
        objectId: "car-2",
        values: { note: "当前编辑" },
      },
    });
    intent.mockClear();
    const remove = shared.objectAttrs.onDelete as (
      object: RoadSnapshot["objects"][number],
    ) => void;
    remove(next.objects[0]!);
    expect(intent).toHaveBeenCalledExactlyOnceWith({
      context: next.context,
      action: { type: "delete-object", objectId: "car-1" },
    });
  });

  it("只读允许一次筛选意图，播放拒绝筛选且过期快照不能覆盖", async () => {
    const { panel, send, intent } = mountPanel();
    const value = snapshot();
    value.readOnly = true;
    value.resultFilterData = {
      sources: [],
      sourceFilters: ["all"],
      filterAll: "all",
      withoutTaskId: "-1",
      activeSourceData: "-1",
      qualityFilters: { confidence: "all", occlusion: "all", annotator: "all" },
      objects: [],
      disabled: false,
    };
    send(value);
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(intent).not.toHaveBeenCalled();
    panel.changeResultFilters({ sourceCategory: "ai" });
    expect(intent).toHaveBeenCalledTimes(1);
    expect(intent.mock.calls[0]![0].action.filters.sourceFilters).toEqual([]);
    const confirmed = {
      ...value,
      context: { ...value.context, revision: 2 },
      resultFilterData: { ...value.resultFilterData, sourceFilters: [] },
    };
    send(confirmed);
    await nextTick();
    await vi.dynamicImportSettled();
    await nextTick();
    expect(panel.resultFilters.value?.sourceCategory).toBe("ai");
    expect(intent).toHaveBeenCalledTimes(1);
    send({
      ...confirmed,
      context: { ...value.context, revision: 3 },
      resultFilterData: { ...confirmed.resultFilterData, disabled: true },
    });
    panel.changeResultFilters({ confidence: "high" });
    expect(intent).toHaveBeenCalledTimes(1);
  });

  it("Mock 保存失败保留草稿并允许重试成功后回读", async () => {
    shared.route.query.roadMock = "1";
    const { panel, intent } = mountPanel();
    await vi.waitFor(() => expect(panel.mock.value).not.toBeNull());
    const initial = panel.state.value!;
    panel.dispatch(
      { type: "select-object", objectId: "car-1" },
      initial.context,
    );
    panel.dispatch(
      { type: "update-values", objectId: "car-1", values: { note: "待保存" } },
      panel.state.value!.context,
    );
    expect(panel.state.value!.dirty).toBe(true);
    panel.failNextSave.value = true;
    await panel.save();
    expect(shared.error).toHaveBeenCalledOnce();
    expect(panel.state.value!.dirty).toBe(true);
    expect(panel.busy.value).toBe(false);
    await panel.save();
    expect(panel.state.value!.dirty).toBe(false);
    panel.reload();
    expect(
      panel.state.value!.objects.find((object) => object.id === "car-1")?.form
        .note,
    ).toBe("待保存");
    expect(intent).not.toHaveBeenCalled();
  });

  it("只读完整面板可关闭复制及独立质检，但不能修改追踪 ID", () => {
    const { panel, send, intent } = mountPanel();
    const value = snapshot();
    value.readOnly = true;
    value.propertyPanel = {
      title: "车辆1",
      source: "人工",
      annotator: "",
      createdAt: "",
      trackId: "track-1",
      showTrackId: true,
      showClose: true,
      canQualityComment: true,
    };
    send(value);
    panel.dispatch(
      { type: "close-properties", objectId: "car-1" },
      value.context,
    );
    panel.dispatch({ type: "copy-track-id", objectId: "car-1" }, value.context);
    panel.dispatch(
      { type: "open-quality-comment", objectId: "car-1" },
      value.context,
    );
    panel.dispatch(
      { type: "update-track-id", objectId: "car-1", trackId: "new" },
      value.context,
    );
    expect(intent).toHaveBeenCalledTimes(3);
    const next = {
      ...value,
      context: { ...value.context, revision: 2 },
      propertyPanel: { ...value.propertyPanel, canQualityComment: false },
    };
    send(next);
    panel.dispatch(
      { type: "open-quality-comment", objectId: "car-1" },
      next.context,
    );
    panel.dispatch(
      { type: "close-properties", objectId: "car-1" },
      value.context,
    );
    expect(intent).toHaveBeenCalledTimes(3);
  });
});
