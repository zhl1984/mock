import { createApp, h, nextTick, ref, type SetupContext } from "vue";
import { describe, expect, it, vi } from "vitest";
import LabelPanel from "./LabelPanel.vue";
import type {
  ScenarioAnnotationState,
  ScenarioAnnotationsSyncPayload,
  ScenarioLabelPanelState,
} from "../../type";

vi.mock("vue-router", () => ({ useRoute: () => ({ params: {} }) }));
vi.mock("../../templates", () => ({
  SCENARIO_TEMPLATE_COMPONENTS: {
    label: {
      emits: ["active-change"],
      /** 通过真实事件模拟标签选择，保留默认 slot 中的对象面板。 */
      setup(_: unknown, { emit, slots }: SetupContext<["active-change"]>) {
        return () =>
          h("div", [
            h("button", {
              "data-label": "1",
              onClick: () => emit("active-change", 1),
            }),
            h("button", {
              "data-label": "2",
              onClick: () => emit("active-change", 2),
            }),
            slots.default?.(),
          ]);
      },
    },
    object: {
      emits: ["active-change"],
      /** 模拟对象面板取消选择，验证状态同步不会残留标注激活。 */
      setup(_: unknown, { emit }: SetupContext<["active-change"]>) {
        return () =>
          h("button", {
            "data-object-clear": "true",
            onClick: () => emit("active-change", null),
          });
      },
    },
    property: {
      emits: ["change"],
      /** 模拟属性编辑，验证全量同步不会重置用户输入。 */
      setup(_: unknown, { emit }: SetupContext<["change"]>) {
        return () =>
          h("button", {
            "data-property": "edit",
            onClick: () => emit("change", { note: "保留属性" }),
          });
      },
    },
  },
}));
vi.mock("../api", () => ({ getScenarioLabelListApi: vi.fn() }));

describe("LabelPanel state notification", () => {
  it("separates update, active and delete from object allocation", async () => {
    const a = { annotationId: "a", annotationName: "a", annotation: {} };
    const b = { annotationId: "b", annotationName: "b", annotation: {} };
    const info = ref<ScenarioAnnotationsSyncPayload | null>(null);
    const received: ScenarioAnnotationState<ScenarioLabelPanelState>[] = [];
    const container = document.createElement("div");
    const app = createApp(() =>
      h(LabelPanel, {
        annotationInfo: info.value,
        onStateChange: (state) => received.push(state),
      }),
    );
    app.mount(container);
    try {
      container.querySelector<HTMLButtonElement>('[data-label="1"]')!.click();
      info.value = { action: "add", annotation: a, annotations: [a] };
      await nextTick();
      const object = received.at(-1)!.data.objects[0]!;
      expect(received.at(-1)!.data.annotationId).toBe("a");
      container
        .querySelector<HTMLButtonElement>('[data-object-clear="true"]')!
        .click();
      await nextTick();
      expect(received.at(-1)!.data).toMatchObject({
        objectId: null,
        annotationId: null,
      });
      info.value = { action: "sync", annotations: [a, b] };
      await nextTick();
      info.value = { action: "update", annotation: b };
      await nextTick();
      expect(received.at(-1)!.data.objects).toEqual([object]);
      container.querySelector<HTMLButtonElement>('[data-label="2"]')!.click();
      info.value = { action: "active", annotation: a, annotations: [a, b] };
      await nextTick();
      expect(received.at(-1)!.data).toMatchObject({
        labelId: 1,
        objectId: object.id,
        annotationId: "a",
      });
      info.value = { action: "delete", annotation: a, annotations: [b] };
      await nextTick();
      expect(received.at(-1)!.data).toMatchObject({
        annotationId: null,
        objects: [{ ...object, annotations: [] }],
      });
      info.value = { action: "active", annotation: b, annotations: [b] };
      await nextTick();
      expect(received.at(-1)!.data).toMatchObject({
        annotationId: "b",
        objectId: null,
        objects: [{ ...object, annotations: [] }],
      });
      // 全量空快照移除旧标注和选中项，但保留对象及其属性。
      info.value = { action: "sync", annotations: [] };
      await nextTick();
      expect(received.at(-1)!.data).toMatchObject({
        annotations: [],
        annotationId: null,
        objectId: null,
        objects: [{ ...object, annotations: [] }],
      });
    } finally {
      app.unmount();
    }
  });
  it("retains empty objects and attaches only unlinked annotations to the active object", async () => {
    const received: ScenarioAnnotationState<ScenarioLabelPanelState>[] = [];
    const annotations = ref([
      { annotationId: "a", annotationName: "a", annotation: {} },
    ]);
    const container = document.createElement("div");
    /** 记录通信状态用于验证对象关联的真实组件行为。 */
    const onStateChange = (
      value: ScenarioAnnotationState<ScenarioLabelPanelState>,
    ) => received.push(value);
    const app = createApp(() =>
      h(LabelPanel, {
        annotationInfo: {
          ...(annotations.value.length
            ? {
                action: "add" as const,
                annotation: annotations.value[annotations.value.length - 1]!,
              }
            : { action: "sync" as const }),
          annotations: annotations.value,
        },
        onStateChange,
      }),
    );
    app.mount(container);
    try {
      annotations.value = [...annotations.value];
      await nextTick();
      expect(received.at(-1)?.data.objects).toEqual([]);
      container.querySelector<HTMLButtonElement>('[data-label="1"]')!.click();
      await nextTick();
      annotations.value = [...annotations.value];
      await nextTick();
      const initial = { ...received.at(-1)!.data.objects[0] };
      expect(initial).toMatchObject({ labelKey: 1, annotations: ["a"] });
      container
        .querySelector<HTMLButtonElement>('[data-property="edit"]')!
        .click();
      await nextTick();
      initial.form = { note: "保留属性" };
      annotations.value = [
        ...annotations.value,
        { annotationId: "b", annotationName: "b", annotation: {} },
        { annotationId: "b", annotationName: "b", annotation: {} },
      ];
      await nextTick();
      expect(received.at(-1)?.data.objects).toEqual([
        { ...initial, annotations: ["a", "b"] },
      ]);
      annotations.value = [...annotations.value];
      await nextTick();
      expect(received.at(-1)?.data.objects).toEqual([
        { ...initial, annotations: ["a", "b"] },
      ]);
      annotations.value = [];
      await nextTick();
      expect(received.at(-1)?.data.objects).toEqual([
        { ...initial, annotations: [] },
      ]);
      container.querySelector<HTMLButtonElement>('[data-label="2"]')!.click();
      await nextTick();
      annotations.value = [
        { annotationId: "c", annotationName: "c", annotation: {} },
      ];
      await nextTick();
      expect(received.at(-1)?.data.objects).toHaveLength(2);
      expect(received.at(-1)?.data.objects[1]).toMatchObject({
        labelKey: 2,
        annotations: ["c"],
      });
    } finally {
      app.unmount();
    }
  });
  it("wraps updated annotations in the unified state envelope", async () => {
    const received: ScenarioAnnotationState<ScenarioLabelPanelState>[] = [];
    /** 记录真实面板对外发送的完整状态。 */
    const onStateChange = (
      state: ScenarioAnnotationState<ScenarioLabelPanelState>,
    ) => received.push(state);
    const container = document.createElement("div");
    // 使用真实组件响应 annotations 更新，不依赖源码字符串断言。
    const annotations = ref([
      { annotationId: "a1", annotationName: "标注1", annotation: {} },
    ]);
    const root = createApp(() =>
      h(LabelPanel, {
        annotationInfo: {
          action: "sync",
          annotations: annotations.value,
        },
        onStateChange,
      }),
    );
    root.mount(container);
    try {
      annotations.value = [
        ...annotations.value,
        { annotationId: "a2", annotationName: "标注2", annotation: {} },
      ];
      await nextTick();
      expect(received.at(-1)).toEqual({
        status: true,
        errorMessage: "",
        data: expect.objectContaining({
          annotations: annotations.value,
          labels: expect.any(Array),
          objects: expect.any(Array),
        }),
      });
    } finally {
      root.unmount();
    }
  });
});
