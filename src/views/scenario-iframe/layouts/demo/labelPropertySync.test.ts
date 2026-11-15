import { createApp, h, nextTick } from "vue";
import { describe, expect, it, vi } from "vitest";
import LabelPanel from "./LabelPanel.vue";
import type {
  ScenarioAnnotationsSyncPayload,
  ScenarioRegisterMessageHandler,
} from "../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../config";

vi.mock("vue-router", () => ({
  useRoute: () => ({ params: { taskId: "1", itemId: "1" } }),
}));
// 此回归只验证布局的跨窗口行为，展示模板不参与消息编排。
vi.mock("./templates", () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    label: { inheritAttrs: false, render: () => null },
    object: { inheritAttrs: false, render: () => null },
  },
}));

describe("标签与属性快照同步", () => {
  it("属性编辑和同对象激活不回发快照，切换对象及就绪请求仍同步", async () => {
    let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
    /** 通过真实入站消息验证同步，避免依赖管理器的业务状态透传。 */
    const sendAnnotations = (payload: ScenarioAnnotationsSyncPayload) =>
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "scenario",
        target: "label",
        type: "ANNOTATIONS_SYNC",
        payload,
      });
    const sync = vi.fn();
    const ready = vi.fn();
    const app = createApp({
      render: () =>
        h(LabelPanel, {
          onPropertySync: sync,
          onLabelReady: ready,
          registerMessageHandler: (handler) => {
            receive = handler;
            return () => {
              receive = undefined;
            };
          },
        }),
    });
    app.mount(document.createElement("div"));
    try {
      await nextTick();
      expect(ready).toHaveBeenCalledOnce();
      expect(sync).toHaveBeenCalledWith(
        expect.objectContaining({ objectId: "demo-object-1" }),
      );
      sync.mockClear();
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "property",
        target: "label",
        type: "PROPERTY_VALUES_CHANGE",
        payload: { objectId: "demo-object-1", values: { "2": "编辑后的备注" } },
      });
      await nextTick();
      expect(sync).not.toHaveBeenCalled();

      const annotations = [1, 2].map((id) => ({
        annotationId: `demo-annotation-${id}`,
        annotationName: `标注${id}`,
        annotation: {},
      }));
      sendAnnotations({
        action: "active",
        annotation: annotations[0]!,
        annotations,
      });
      await nextTick();
      expect(sync).not.toHaveBeenCalled();
      sendAnnotations({
        action: "active",
        annotation: annotations[1]!,
        annotations,
      });
      await nextTick();
      expect(sync).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ objectId: "demo-object-2" }),
      );

      // 就绪请求是显式补发，不能因对象 ID 未变而被过滤。
      sync.mockClear();
      receive?.({
        channel: SCENARIO_MESSAGE_CHANNEL,
        protocolVersion: SCENARIO_PROTOCOL_VERSION,
        source: "property",
        target: "label",
        type: "PROPERTY_PANEL_READY",
      });
      expect(sync).toHaveBeenCalledOnce();
    } finally {
      app.unmount();
    }
  });
});
