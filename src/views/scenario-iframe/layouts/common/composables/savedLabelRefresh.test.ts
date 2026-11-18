import { createApp, h, nextTick, reactive } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useLabelPanelState } from "./useLabelPanelState";
import type { LabelPanelProps } from "./useLabelPanelState";
import type { ScenarioRegisterMessageHandler } from "../../../type";
import {
  SCENARIO_MESSAGE_CHANNEL,
  SCENARIO_PROTOCOL_VERSION,
} from "../../../config";

describe("医疗保存后的标签刷新", () => {
  it.each([
    { global: true, filtered: true },
    { global: false, filtered: true },
    { global: true, filtered: false },
    { global: false, filtered: false },
  ])(
    "保存查询刷新外部对象后保留画布快照和选择（全局=$global，帧过滤=$filtered）",
    async ({ global, filtered }) => {
      let receive: Parameters<ScenarioRegisterMessageHandler>[0] | undefined;
      let panel!: ReturnType<typeof useLabelPanelState>;
      const emit = vi.fn();
      const globalObject = {
        id: "global-2",
        label: "全局属性",
        labelKey: 2,
        annotations: [],
        form: { note: "before" },
      };
      const props = reactive<LabelPanelProps>({
        labels: [
          { id: 1, label: "病灶" },
          { id: 2, label: "全局", pinned: true },
        ],
        objects: global ? [globalObject] : [],
        allowMultipleAnnotationsPerObject: true,
        registerMessageHandler(handler) {
          receive = handler;
          return () => undefined;
        },
      });
      const app = createApp({
        setup() {
          panel = useLabelPanelState(props, emit);
          return () => h("div");
        },
      });
      app.mount(document.createElement("div"));
      /** 通过真实消息入口模拟画布新增、选中及空快照。 */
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
      const annotations = [301, 302].map((frameId) => ({
        annotationId: `box-${frameId}`,
        annotationName: "矩形",
        annotation: {
          labelId: 1,
          trackId: `object-${frameId}`,
          frameId,
          labelAttributes: { note: "lesion" },
        },
      }));
      try {
        // 首次快照之前，外部对象仍能初始化和更新列表。
        props.objects = [{ ...globalObject, form: { note: "initial" } }];
        await nextTick();
        expect(panel.objectsByLabelId(2)[0]?.form).toEqual({ note: "initial" });
        props.objects = global ? [globalObject] : [];
        await nextTick();
        if (filtered) send("ACTIVE_FRAMEID_SYNC", { frameId: 301 });
        send("ANNOTATIONS_SYNC", { action: "sync", annotations });
        send("ANNOTATIONS_SYNC", {
          action: "active",
          annotation: annotations[0],
        });
        const before = panel.objectsByLabelId(1);
        expect(before).toHaveLength(filtered ? 1 : 2);
        emit.mockClear();

        // 保存后的查询只刷新全局条目，不依靠宿主再发快照恢复普通对象。
        props.objects = global
          ? [{ ...globalObject, backendId: 88, form: { note: "saved" } }]
          : [];
        await nextTick();
        expect(panel.objectsByLabelId(1)).toEqual(before);
        expect(panel.regularLabels.value[0]?.objectCount).toBe(
          filtered ? 1 : 2,
        );
        expect(panel.objectId.value).toBe("object-301");
        expect(panel.annotationId.value).toBe("box-301");
        expect(emit).not.toHaveBeenCalledWith("annotation-activate", {
          annotationId: null,
        });
        expect(emit).toHaveBeenCalledWith(
          "property-sync",
          expect.objectContaining({ objectId: "object-301" }),
        );
        if (global) {
          expect(panel.objectsByLabelId(2)[0]).toMatchObject({
            backendId: 88,
            form: { note: "saved" },
          });
        } else {
          expect(panel.objectsByLabelId(2)).toEqual([]);
        }

        // 显式空快照是删除的权威来源；再次刷新不得复活旧普通对象。
        send("ANNOTATIONS_SYNC", { action: "sync", annotations: [] });
        expect(panel.objectsByLabelId(1)).toEqual([]);
        expect(panel.objectId.value).toBeNull();
        expect(panel.annotationId.value).toBeNull();
        props.objects = [...(props.objects ?? [])];
        await nextTick();
        expect(panel.objectsByLabelId(1)).toEqual([]);
        expect(panel.objectsByLabelId(2)).toHaveLength(global ? 1 : 0);
      } finally {
        app.unmount();
      }
    },
  );
});
