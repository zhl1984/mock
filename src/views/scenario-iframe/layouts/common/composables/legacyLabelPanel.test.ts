import { createApp, h } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useLabelPanelState } from "./useLabelPanelState";
import type { ScenarioRegisterMessageHandler } from "../../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../../config";

describe("2D 旧公共入口兼容性", () => {
  it("保留同步、固定对象、选中、显隐、属性补丁、质检和删除后保存顺序", () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    let panel!: ReturnType<typeof useLabelPanelState>;
    const emit = vi.fn((event: string, payload?: unknown) => {
      void event;
      void payload;
    });
    const unregister = vi.fn();
    const app = createApp({
      setup() {
        panel = useLabelPanelState(
          {
            labels: [
              { id: 1, label: "车辆" },
              { id: 2, label: "全局", pinned: true },
            ],
            objects: [
              {
                id: "global",
                label: "全局属性",
                labelKey: 2,
                annotations: [],
                form: { enabled: false },
              },
            ],
            schemasByLabel: { 1: [] },
            registerMessageHandler(handler) {
              receive = handler;
              return unregister;
            },
          },
          emit,
        );
        return () => h("div");
      },
    });
    app.mount(document.createElement("div"));
    /** 使用旧消息形状，不传 context、revision 或新增策略字段。 */
    function send(
      source: "scenario" | "property",
      type: string,
      payload: unknown,
    ) {
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source,
        target: "label",
        type,
        payload,
      });
    }
    try {
      send("scenario", "ANNOTATIONS_SYNC", {
        action: "sync",
        annotations: [
          {
            annotationId: "a",
            annotationName: "标注",
            annotation: {
              labelId: 1,
              labelAttributes: { count: 0 },
              sourceType: "HUMAN",
            },
          },
          { annotationId: "invalid", annotation: { labelId: 99 } },
        ],
      });
      expect(panel.objectsByLabelId(1)).toHaveLength(1);
      expect(panel.objectsByLabelId(2)[0]?.form).toEqual({ enabled: false });
      panel.handleObjectActiveChange("a");
      expect(emit).toHaveBeenCalledWith("annotation-activate", {
        annotationId: "a",
      });
      expect(emit).not.toHaveBeenCalledWith("property-open");
      expect(emit).toHaveBeenCalledWith(
        "property-sync",
        expect.objectContaining({ objectId: "a" }),
      );
      send("property", "PROPERTY_VALUES_CHANGE", {
        objectId: "a",
        values: { enabled: false },
      });
      expect(emit).toHaveBeenCalledWith("annotation-attributes-change", {
        objectId: "a",
        annotationIds: ["a"],
        labelAttributes: { count: 0, enabled: false },
      });
      panel.handleQualityComment({ objectId: "a" });
      expect(emit).toHaveBeenCalledWith(
        "quality-create",
        expect.objectContaining({ objectId: "a", annotationIds: ["a"] }),
      );
      panel.handleObjectVisibilityChange({ objectId: "a", visible: false });
      expect(panel.objectId.value).toBeNull();
      expect(emit).toHaveBeenCalledWith("annotation-visibility", {
        annotationIds: ["a"],
        visible: false,
      });
      emit.mockClear();
      panel.handleObjectActiveChange("global");
      expect(panel.objectId.value).toBe("global");
      expect(emit).not.toHaveBeenCalledWith("property-open");
      expect(emit).toHaveBeenCalledWith(
        "property-sync",
        expect.objectContaining({ objectId: "global" }),
      );
      emit.mockClear();
      panel.handlePropertyEdit("global");
      expect(emit).toHaveBeenCalledWith("property-open");
      expect(emit).toHaveBeenCalledWith(
        "property-sync",
        expect.objectContaining({ objectId: "global" }),
      );
      emit.mockClear();
      panel.handleObjectDelete({ id: "a" });
      expect(emit.mock.calls.map(([event]) => event)).toEqual([
        "annotation-remove",
        "annotations-save-request",
      ]);
      expect(panel.objectsByLabelId(1)).toHaveLength(0);
    } finally {
      app.unmount();
    }
    expect(unregister).toHaveBeenCalledOnce();
  });

  it("允许多标注时按 trackId 归入同一对象，并保留标注类型名称", () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    let panel!: ReturnType<typeof useLabelPanelState>;
    const app = createApp({
      setup() {
        panel = useLabelPanelState(
          {
            labels: [{ id: 1, label: "病灶" }],
            allowMultipleAnnotationsPerObject: true,
            registerMessageHandler(handler) {
              receive = handler;
              return () => undefined;
            },
          },
          () => undefined,
        );
        return () => h("div");
      },
    });
    app.mount(document.createElement("div"));
    receive?.({
      channel: SCENARIO_MESSAGE_CHANNEL,
      protocolVersion: SCENARIO_PROTOCOL_VERSION,
      source: "scenario",
      target: "label",
      type: "ANNOTATIONS_SYNC",
      payload: {
        action: "sync",
        annotations: [
          {
            annotationId: "box-1",
            annotationName: "矩形",
            annotation: { labelId: 1, trackId: "object-1", name: "病灶 1" },
          },
          {
            annotationId: "box-2",
            annotationName: "圆",
            annotation: { labelId: 1, trackId: "object-1", name: "病灶 1" },
          },
        ],
      },
    });
    expect(panel.objectsByLabelId(1)).toEqual([
      expect.objectContaining({
        id: "object-1",
        label: "病灶 1",
        annotations: ["box-1", "box-2"],
      }),
    ]);
    expect(panel.annotationNames.value).toEqual({
      "box-1": "矩形",
      "box-2": "圆",
    });
    app.unmount();
  });

  it("画布激活框时选中对象下的标注，并在标签未切换时仍请求展开分组", () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    let panel!: ReturnType<typeof useLabelPanelState>;
    const emit = vi.fn();
    const app = createApp({
      setup() {
        panel = useLabelPanelState(
          {
            labels: [
              { id: 1, label: "结节" },
              { id: 2, label: "钙化" },
            ],
            allowMultipleAnnotationsPerObject: true,
            registerMessageHandler(handler) {
              receive = handler;
              return () => undefined;
            },
          },
          emit,
        );
        return () => h("div");
      },
    });
    app.mount(document.createElement("div"));
    function send(payload: unknown) {
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "scenario",
        target: "label",
        type: "ANNOTATIONS_SYNC",
        payload,
      });
    }
    send({
      action: "sync",
      annotations: [
        {
          annotationId: "box-1",
          annotationName: "矩形",
          annotation: { labelId: 1, trackId: "object-1", name: "结节 1" },
        },
        {
          annotationId: "box-2",
          annotationName: "圆",
          annotation: { labelId: 1, trackId: "object-1", name: "结节 1" },
        },
      ],
    });
    emit.mockClear();
    send({
      action: "active",
      annotation: {
        annotationId: "box-2",
        annotationName: "圆",
        annotation: { labelId: 1, trackId: "object-1" },
      },
    });
    expect(panel.labelId.value).toBe(1);
    expect(panel.objectId.value).toBe("object-1");
    expect(panel.annotationId.value).toBe("box-2");
    expect(panel.labelExpandToken.value).toBe(1);
    expect(emit).not.toHaveBeenCalledWith(
      "annotation-activate",
      expect.anything(),
    );
    expect(emit).toHaveBeenCalledWith(
      "property-sync",
      expect.objectContaining({ objectId: "object-1" }),
    );
    expect(emit).not.toHaveBeenCalledWith("property-open");
    emit.mockClear();
    panel.handlePropertyEdit("object-1");
    expect(panel.annotationId.value).toBe("box-2");
    expect(emit).not.toHaveBeenCalledWith(
      "annotation-activate",
      expect.anything(),
    );
    expect(emit).toHaveBeenCalledWith(
      "property-sync",
      expect.objectContaining({ objectId: "object-1" }),
    );
    expect(emit).toHaveBeenCalledWith("property-open");
    send({
      action: "active",
      annotation: {
        annotationId: "box-1",
        annotationName: "矩形",
        annotation: { labelId: 1, trackId: "object-1" },
      },
    });
    expect(panel.annotationId.value).toBe("box-1");
    expect(panel.labelExpandToken.value).toBe(2);
    app.unmount();
  });

  it("按当前帧过滤普通对象，未收到帧号时仍展示全部", () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    let panel!: ReturnType<typeof useLabelPanelState>;
    const emit = vi.fn();
    const app = createApp({
      setup() {
        panel = useLabelPanelState(
          {
            labels: [
              { id: 1, label: "病灶" },
              { id: 2, label: "全局", pinned: true },
            ],
            objects: [
              {
                id: "global",
                label: "全局属性",
                labelKey: 2,
                annotations: [],
                form: { note: "keep" },
              },
            ],
            allowMultipleAnnotationsPerObject: true,
            registerMessageHandler(handler) {
              receive = handler;
              return () => undefined;
            },
          },
          emit,
        );
        return () => h("div");
      },
    });
    app.mount(document.createElement("div"));
    const annotations = [
      {
        annotationId: "a-1",
        annotationName: "矩形",
        annotation: {
          labelId: 1,
          frameId: 301,
          trackId: "object-a",
          name: "结节 1",
        },
      },
      {
        annotationId: "b-1",
        annotationName: "圆",
        annotation: {
          labelId: 1,
          frameId: "302",
          trackId: "object-b",
          name: "结节 2",
        },
      },
      {
        annotationId: "orphan",
        annotationName: "无帧",
        annotation: { labelId: 1, trackId: "object-c", name: "结节 3" },
      },
    ];
    function send(type: string, payload: unknown) {
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "scenario",
        target: "label",
        type,
        payload,
      });
    }
    send("ACTIVE_FRAMEID_SYNC", { frameId: 301 });
    send("ANNOTATIONS_SYNC", { action: "sync", annotations });
    expect(panel.objectsByLabelId(1).map((item) => item.id)).toEqual([
      "object-a",
    ]);
    expect(panel.objectsByLabelId(2)[0]?.form).toEqual({ note: "keep" });
    send("ANNOTATIONS_SYNC", {
      action: "active",
      annotation: annotations[0],
    });
    expect(panel.objectId.value).toBe("object-a");
    emit.mockClear();
    send("ACTIVE_FRAMEID_SYNC", { frameId: "302" });
    expect(panel.objectsByLabelId(1).map((item) => item.id)).toEqual([
      "object-b",
    ]);
    expect(panel.objectId.value).toBeNull();
    expect(emit).not.toHaveBeenCalledWith("annotation-activate", {
      annotationId: null,
    });
    send("ACTIVE_FRAMEID_SYNC", { frameId: null });
    expect(panel.objectsByLabelId(1).map((item) => item.id)).toEqual([
      "object-b",
    ]);
    send("ANNOTATIONS_SYNC", {
      action: "active",
      annotation: annotations[0],
    });
    expect(panel.objectId.value).toBeNull();
    app.unmount();

    let unfiltered!: ReturnType<typeof useLabelPanelState>;
    const plain = createApp({
      setup() {
        unfiltered = useLabelPanelState(
          {
            labels: [{ id: 1, label: "病灶" }],
            allowMultipleAnnotationsPerObject: true,
            registerMessageHandler(handler) {
              receive = handler;
              return () => undefined;
            },
          },
          () => undefined,
        );
        return () => h("div");
      },
    });
    plain.mount(document.createElement("div"));
    send("ANNOTATIONS_SYNC", { action: "sync", annotations });
    expect(unfiltered.objectsByLabelId(1).map((item) => item.id)).toEqual([
      "object-a",
      "object-b",
      "object-c",
    ]);
    plain.unmount();
  });
});
