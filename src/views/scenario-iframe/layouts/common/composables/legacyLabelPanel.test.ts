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
      panel.handleObjectActiveChange("global");
      expect(emit).toHaveBeenCalledWith("property-open");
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
});
