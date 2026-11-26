import { createApp, h, nextTick, reactive } from "vue";
import { expect, it } from "vitest";
import { medicalWindowPresets, type MedicalWindowValues } from "../windowing";
import MedicalWindowDrag from "./MedicalWindowDrag.vue";

it("左键拖动同时调整窗宽窗位，释放或取消后停止，右键不调整", async () => {
  const [softTissue] = medicalWindowPresets;
  const state = reactive<{ values: MedicalWindowValues }>({
    values: softTissue,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(MedicalWindowDrag, {
        values: state.values,
        onChange: (values) => {
          state.values = values;
        },
      }),
  });
  app.mount(container);
  try {
    const surface = container.firstElementChild as HTMLElement;
    Object.defineProperty(surface, "setPointerCapture", { value: () => {} });
    function pointer(type: string, x: number, y: number, button = 0): void {
      const event = new MouseEvent(type, { clientX: x, clientY: y, button });
      Object.defineProperty(event, "pointerId", { value: 1 });
      surface.dispatchEvent(event);
    }
    pointer("pointerdown", 100, 100);
    pointer("pointermove", 130, 80);
    expect(state.values).toEqual({ width: 430, level: 20 });
    pointer("pointerup", 80, 115);
    expect(state.values).toEqual({ width: 380, level: 55 });
    await nextTick();
    pointer("pointermove", 130, 80);
    pointer("pointerdown", 100, 100, 2);
    pointer("pointermove", 130, 80);
    expect(state.values).toEqual({ width: 380, level: 55 });
    pointer("pointerdown", 500, 100);
    pointer("pointermove", 100, 100);
    pointer("pointercancel", 100, 100);
    pointer("pointermove", 500, 100);
    expect(state.values).toEqual({ width: 1, level: 55 });
  } finally {
    app.unmount();
    container.remove();
  }
});
