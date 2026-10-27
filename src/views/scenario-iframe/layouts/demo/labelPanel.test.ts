import { createApp, nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import LabelPanel from "./LabelPanel.vue";
import { createDemoLabels, createDemoObjects } from "./mock";
import {
  createFormDebugAnnotation,
  createFormDebugLabel,
  createFormDebugObject,
} from "./formDebugMock";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";
import type {
  ScenarioCollectHandler,
  ScenarioAnnotationsSyncPayload,
  ScenarioRegisterMessageHandler,
} from "../../type";

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { taskId: "demo-task", itemId: "demo-item" } }),
}));

// 本组只验证标签面板状态与消息协作，控件行为由属性面板测试覆盖。
vi.mock("./templates", () => {
  const EmptyTemplate = () => null;
  return {
    SCENARIO_TEMPLATE_COMPONENTS: {
      label: EmptyTemplate,
      object: EmptyTemplate,
    },
  };
});

/** 挂载真实标签面板，保存注册入口以模拟属性 iframe 和宿主收集请求。 */
function mountLabelPanel() {
  const collectors = new Map<string, ScenarioCollectHandler>();
  const unregisterCollectors = [vi.fn(), vi.fn()];
  const unregisterMessages = vi.fn();
  const synced = vi.fn();
  const ready = vi.fn();
  const activated = vi.fn();
  let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
  const registerCollector = vi.fn(
    (purpose: string, handler: ScenarioCollectHandler) => {
      collectors.set(purpose, handler);
      return unregisterCollectors[collectors.size - 1]!;
    },
  );
  const registerMessageHandler: ScenarioRegisterMessageHandler = (handler) => {
    receive = handler;
    return unregisterMessages;
  };
  const app = createApp(LabelPanel, {
    registerCollector,
    registerMessageHandler,
    onPropertySync: synced,
    onLabelReady: ready,
    onAnnotationActivate: activated,
  });
  app.mount(document.createElement("div"));

  /** 按真实属性通道投递消息，避免绕过组件注册的处理器修改内部状态。 */
  function send(type: string, payload?: unknown) {
    receive?.({
      channel: SCENARIO_MESSAGE_CHANNEL,
      protocolVersion: SCENARIO_PROTOCOL_VERSION,
      source: "property",
      target: "label",
      type,
      payload,
    });
  }

  /** 标注同步走新版布局消息入口，不通过已移除的 annotationInfo prop 注入。 */
  function syncAnnotations(payload: ScenarioAnnotationsSyncPayload) {
    receive?.({
      channel: SCENARIO_MESSAGE_CHANNEL,
      protocolVersion: SCENARIO_PROTOCOL_VERSION,
      source: "scenario",
      target: "label",
      type: "ANNOTATIONS_SYNC",
      payload,
    });
  }

  /** 使用实际注册的业务收集器，不模拟校验结果。 */
  async function collect(purpose: string) {
    const handler = collectors.get(purpose);
    if (!handler) throw new Error(`未注册收集用途：${purpose}`);
    return handler({ purpose });
  }

  return {
    app,
    collect,
    registerCollector,
    send,
    syncAnnotations,
    synced,
    ready,
    activated,
    unregisterCollectors,
    unregisterMessages,
  };
}

describe("Demo label property coordination", () => {
  it("业务就绪后同步五条标注，编辑不回流快照，切回全类型对象保留 schema 和值", async () => {
    const panel = mountLabelPanel();
    const object = createFormDebugObject();
    const label = createFormDebugLabel();
    const annotation = createFormDebugAnnotation();
    const annotations = [
      ...[1, 2, 3, 4].map((id) => ({
        annotationId: `demo-annotation-${id}`,
        annotationName: `示例标注${id}`,
        annotation: { frameId: id },
      })),
      annotation,
    ];
    try {
      await nextTick();
      expect(panel.ready).toHaveBeenCalledOnce();
      panel.activated.mockClear();
      panel.syncAnnotations({ action: "sync", annotations });
      panel.syncAnnotations({ action: "active", annotation });
      await nextTick();
      expect(panel.synced).toHaveBeenLastCalledWith({
        objectId: object.id,
        attributes: label.attributes,
        schema: label.schema,
        values: object.form,
        showErrors: false,
      });
      expect(panel.activated).not.toHaveBeenCalled();
      panel.synced.mockClear();
      const patch = { "104": "新版恢复后编辑", "102": ["front", "rear"] };
      panel.send("PROPERTY_VALUES_CHANGE", {
        objectId: object.id,
        values: patch,
      });
      panel.syncAnnotations({ action: "active", annotation });
      await nextTick();
      // 同对象编辑和激活不反向覆盖正在输入的表单。
      expect(panel.synced).not.toHaveBeenCalled();

      panel.syncAnnotations({ action: "active", annotation: annotations[0]! });
      await nextTick();
      panel.syncAnnotations({ action: "active", annotation });
      await nextTick();
      expect(panel.synced).toHaveBeenLastCalledWith({
        objectId: object.id,
        attributes: label.attributes,
        schema: label.schema,
        values: { ...object.form, ...patch },
        showErrors: false,
      });
      expect(await panel.collect("annotation-submit")).toMatchObject({
        status: true,
        data: {
          annotations,
          objects: [
            ...createDemoObjects().slice(0, 4),
            { ...object, form: { ...object.form, ...patch } },
          ],
        },
      });
    } finally {
      panel.app.unmount();
    }
  });

  it("就绪补发当前对象，保留原对象且仅注册标签侧收集，卸载注销全部入口", async () => {
    const panel = mountLabelPanel();
    try {
      await nextTick();
      panel.synced.mockClear();
      panel.send("PROPERTY_PANEL_READY");
      expect(panel.synced).toHaveBeenCalledOnce();
      expect(panel.synced).toHaveBeenLastCalledWith({
        objectId: "demo-object-1",
        attributes: createDemoLabels()[0]!.attributes,
        schema: undefined,
        values: createDemoObjects()[0]!.form,
        showErrors: false,
      });
      expect(await panel.collect("annotation-draft")).toMatchObject({
        status: true,
        data: {
          labelId: 1,
          objectId: "demo-object-1",
          objects: createDemoObjects(),
        },
      });

      // 属性 iframe 重建后的 ready 只恢复快照，不增加收集器或重复对象。
      panel.send("PROPERTY_PANEL_READY");
      expect(
        panel.registerCollector.mock.calls.map(([purpose]) => purpose),
      ).toEqual(["annotation-draft", "annotation-submit"]);
      expect(panel.synced).toHaveBeenCalledTimes(2);
    } finally {
      panel.app.unmount();
    }
    panel.unregisterCollectors.forEach((unregister) =>
      expect(unregister).toHaveBeenCalledOnce(),
    );
    expect(panel.unregisterMessages).toHaveBeenCalledOnce();
  });

  it.each([
    { name: "必填文本清空", patch: { "104": "" }, message: "该字段不能为空" },
    { name: "数字枚举失效", patch: { "103": 99 }, message: "枚举值已失效" },
  ])(
    "$name 时按消息对象回写，提交定位错误对象，修正后可提交",
    async ({ patch, message }) => {
      const panel = mountLabelPanel();
      const debugObject = createFormDebugObject();
      const debugLabel = createFormDebugLabel();
      const changedForm = { ...debugObject.form, ...patch };
      try {
        await nextTick();
        panel.send("PROPERTY_VALUES_CHANGE", {
          objectId: debugObject.id,
          values: patch,
        });
        await nextTick();
        const expectedObjects = [
          ...createDemoObjects().slice(0, 4),
          { ...debugObject, form: changedForm },
        ];

        // 当前仍选中旧对象，迟到的第五对象编辑不能覆盖当前对象的属性。
        expect(await panel.collect("annotation-draft")).toMatchObject({
          status: true,
          data: { objectId: "demo-object-1", objects: expectedObjects },
        });
        expect(await panel.collect("annotation-submit")).toMatchObject({
          status: false,
          message,
          data: {
            labelId: debugObject.labelKey,
            objectId: debugObject.id,
            objects: expectedObjects,
          },
        });
        expect(panel.synced).toHaveBeenLastCalledWith({
          objectId: debugObject.id,
          attributes: debugLabel.attributes,
          schema: debugLabel.schema,
          values: changedForm,
          showErrors: true,
        });

        // 恢复原值后仍保留数字 0、布尔 false 和多选数组，不能因真假值判断丢失。
        panel.send("PROPERTY_VALUES_CHANGE", {
          objectId: debugObject.id,
          values: debugObject.form,
        });
        await nextTick();
        expect(await panel.collect("annotation-submit")).toMatchObject({
          status: true,
          message: "",
          data: { objects: createDemoObjects() },
        });
        panel.send("PROPERTY_PANEL_READY");
        expect(panel.synced).toHaveBeenLastCalledWith({
          objectId: debugObject.id,
          attributes: debugLabel.attributes,
          schema: debugLabel.schema,
          values: debugObject.form,
          showErrors: false,
        });
        expect(panel.registerCollector).toHaveBeenCalledTimes(2);
      } finally {
        panel.app.unmount();
      }
    },
  );
});
