import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import AnnotationAiCanvasInput, {
  type AiCanvasTask,
} from "./AnnotationAiCanvasInput.vue";

const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
});

/** 使用已缩放的图片边界，检查画布区域输入的百分比坐标与指针隔离。 */
function mountInput() {
  const canvas = document.createElement("div");
  const viewport = document.createElement("div");
  viewport.className = "ac-image-viewport";
  canvas.append(viewport);
  document.body.append(canvas);
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
    left: 100,
    top: 50,
    width: 400,
    height: 200,
    right: 500,
    bottom: 250,
    x: 100,
    y: 50,
    toJSON: () => ({}),
  });
  Object.assign(viewport, {
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => false,
  });
  const region = vi.fn();
  const prompt = vi.fn();
  const draw = vi.fn();
  viewport.addEventListener("pointerdown", draw);
  const state = reactive({ task: "region" as AiCanvasTask | undefined });
  const app = createApp({
    setup: () => () =>
      h(AnnotationAiCanvasInput, {
        canvasElement: canvas,
        task: state.task,
        onRegion: region,
        onPrompt: prompt,
      }),
  });
  const host = document.createElement("div");
  document.body.append(host);
  app.mount(host);
  cleanup.push(() => {
    app.unmount();
    host.remove();
    canvas.remove();
  });
  return { viewport, state, region, prompt, draw };
}
/** 真实冒泡路径使捕获监听可阻止底层工具，主指针ID保持一致。 */
function pointer(target: EventTarget, type: string, x: number, y: number) {
  const event = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    button: 0,
    bubbles: true,
  });
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    _vts: { value: Date.now() + 1 },
  });
  target.dispatchEvent(event);
}
describe("AI区域画布输入", () => {
  it("逆向框选从图片坐标换算，隔离底层绘图并裁切到图片边缘", async () => {
    const { viewport, region, draw } = mountInput();
    await nextTick();
    pointer(viewport, "pointerdown", 400, 200);
    pointer(window, "pointermove", 200, 100);
    pointer(window, "pointerup", 200, 100);
    expect(region).toHaveBeenLastCalledWith({
      x: 25,
      y: 25,
      width: 50,
      height: 50,
    });
    expect(draw).not.toHaveBeenCalled();
    pointer(viewport, "pointerdown", 200, 100);
    pointer(window, "pointerup", 900, 900);
    expect(region).toHaveBeenLastCalledWith({
      x: 25,
      y: 25,
      width: 75,
      height: 75,
    });
  });
  it("退化点击及取消不回填区域，退出输入后不拦截底层绘图", async () => {
    const { viewport, region, state, draw } = mountInput();
    await nextTick();
    pointer(viewport, "pointerdown", 200, 100);
    pointer(window, "pointerup", 200, 100);
    expect(region).not.toHaveBeenCalled();
    pointer(viewport, "pointerdown", 200, 100);
    pointer(window, "pointermove", 300, 150);
    pointer(window, "pointercancel", 300, 150);
    pointer(window, "pointerup", 300, 150);
    expect(region).not.toHaveBeenCalled();
    state.task = undefined;
    await nextTick();
    pointer(viewport, "pointerdown", 200, 100);
    expect(draw).toHaveBeenCalledOnce();
  });
});
