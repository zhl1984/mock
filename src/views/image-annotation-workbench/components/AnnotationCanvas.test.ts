import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import AnnotationCanvas from "./AnnotationCanvas.vue";
import { i18n } from "@/locales";
import type {
  AnnotationMotionPath,
  ImageAnnotationResult,
  ImageAnnotationTool,
} from "../types";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

/** 使用真实受控画布和确定的图像屏幕范围验证坐标，不依赖CSS字符串。 */
function mountEditable() {
  const result: ImageAnnotationResult = {
    id: "result-1",
    label: "车辆",
    order: 1,
    x: 10,
    y: 10,
    width: 20,
    height: 20,
    visible: true,
    isAiSuggestion: false,
  };
  const state = reactive({
    tool: "move" as ImageAnnotationTool | null,
    results: [result],
    selectedResultId: result.id,
    readonly: false,
    frame: 1,
    loading: false,
    loadFailed: false,
    ghostResults: [] as ImageAnnotationResult[],
    nextGhostResults: [] as ImageAnnotationResult[],
    motionPaths: [] as AnnotationMotionPath[],
  });
  const transform = vi.fn();
  const select = vi.fn((id: string) => {
    state.selectedResultId = id;
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    setup: () => () =>
      h(AnnotationCanvas, {
        ...state,
        onTransform: transform,
        onSelect: select,
      }),
  });
  app.use(i18n).mount(container);
  mountedApps.push(() => app.unmount());
  const viewport = container.querySelector<HTMLElement>(".ac-image-viewport")!;
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({
    left: 50,
    top: 30,
    width: 200,
    height: 100,
    right: 250,
    bottom: 130,
    x: 50,
    y: 30,
    toJSON: () => ({}),
  });
  const stage = container.querySelector<HTMLElement>(".ac-stage")!;
  Object.defineProperty(stage, "setPointerCapture", { value: vi.fn() });
  /** 模拟同一主指针的真实屏幕位移，允许测试非主键及取消事件。 */
  function pointer(target: Element, type: string, x = 90, y = 50, button = 0) {
    const event = new MouseEvent(type, {
      bubbles: true,
      clientX: x,
      clientY: y,
      button,
    });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      isPrimary: { value: true },
    });
    target.dispatchEvent(event);
  }
  return { container, viewport, stage, state, transform, select, pointer };
}

describe("AnnotationCanvas", () => {
  it("前后帧同ID分别渲染拖影，轨迹和拖影不增加可选对象", async () => {
    const { container, state } = mountEditable();
    state.ghostResults = [{ ...state.results[0], x: 5 }];
    state.nextGhostResults = [{ ...state.results[0], x: 15 }];
    state.motionPaths = [
      {
        id: "result-1",
        points: [
          { frame: 1, x: 20, y: 20 },
          { frame: 2, x: 25, y: 20 },
          { frame: 16, x: 80, y: 50 },
        ],
      },
    ];
    await nextTick();
    const ghosts = [...container.querySelectorAll(".ac-geometry-ghost rect")];
    expect(ghosts.map((ghost) => ghost.getAttribute("x"))).toEqual(["5", "15"]);
    expect(container.querySelectorAll(".ac-result")).toHaveLength(1);
    expect(
      container.querySelector(".ac-motion-path")?.getAttribute("points"),
    ).toBe("20,20 25,20 80,50");
    expect(container.querySelectorAll(".ac-motion-marker")).toHaveLength(3);
    expect(
      container.querySelector<HTMLElement>(".ac-motion-marker--current")?.style
        .left,
    ).toBe("20%");
    state.readonly = true;
    await nextTick();
    expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(2);
    expect(container.querySelectorAll(".ac-motion-path")).toHaveLength(1);
    state.ghostResults = [{ ...state.results[0], visible: false }];
    state.nextGhostResults = [{ ...state.results[0], isGlobalTag: true }];
    state.motionPaths = [];
    await nextTick();
    expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(0);
    expect(container.querySelectorAll(".ac-motion-path")).toHaveLength(0);
    expect(container.querySelectorAll(".ac-motion-marker")).toHaveLength(0);
  });

  it("轨迹圆点随当前帧和拖拽预览更新，空帧不突出历史点", async () => {
    const { container, state, stage, pointer } = mountEditable();
    state.motionPaths = [
      {
        id: "result-1",
        points: [
          { frame: 1, x: 20, y: 20 },
          { frame: 2, x: 40, y: 30 },
        ],
      },
    ];
    await nextTick();
    pointer(container.querySelector(".ac-result")!, "pointerdown");
    pointer(stage, "pointermove", 110, 60);
    await nextTick();
    const marker = container.querySelector<HTMLElement>(
      ".ac-motion-marker--current",
    )!;
    expect(marker.style.left).toBe("30%");
    expect(marker.style.top).toBe("30%");
    expect(
      container.querySelector(".ac-motion-path")?.getAttribute("points"),
    ).toBe("30,30 40,30");
    pointer(stage, "pointercancel");
    state.frame = 2;
    state.results = [{ ...state.results[0], x: 30, y: 20 }];
    await nextTick();
    const markers =
      container.querySelectorAll<HTMLElement>(".ac-motion-marker");
    expect(markers[0]?.classList.contains("ac-motion-marker--current")).toBe(
      false,
    );
    expect(markers[1]?.classList.contains("ac-motion-marker--current")).toBe(
      true,
    );
    expect(markers[1]?.style.left).toBe("40%");
    state.results = [];
    await nextTick();
    expect(container.querySelectorAll(".ac-motion-marker")).toHaveLength(2);
    expect(container.querySelector(".ac-motion-marker--current")).toBeNull();
  });

  it("多点对象平移保留各顶点的相对位置，不提供矩形缩放", async () => {
    const { container, stage, state, pointer, transform } = mountEditable();
    state.results = [
      {
        ...state.results[0],
        shape: "polygon",
        points: [
          { x: 10, y: 10 },
          { x: 30, y: 10 },
          { x: 20, y: 30 },
        ],
      },
    ];
    await nextTick();
    expect(container.querySelector(".ac-transform-bounds")).toBeNull();
    pointer(container.querySelector(".ac-result")!, "pointerdown");
    pointer(stage, "pointerup", 110, 60);
    expect(transform).toHaveBeenCalledWith(
      "result-1",
      expect.objectContaining({
        x: 20,
        y: 20,
        points: [
          { x: 20, y: 20 },
          { x: 40, y: 20 },
          { x: 30, y: 40 },
        ],
      }),
    );
  });

  it.each([
    ["nw", { x: 15, y: 15, width: 15, height: 15 }],
    ["n", { x: 10, y: 15, width: 20, height: 15 }],
    ["ne", { x: 10, y: 15, width: 25, height: 15 }],
    ["e", { x: 10, y: 10, width: 25, height: 20 }],
    ["se", { x: 10, y: 10, width: 25, height: 25 }],
    ["s", { x: 10, y: 10, width: 20, height: 25 }],
    ["sw", { x: 15, y: 10, width: 15, height: 25 }],
    ["w", { x: 15, y: 10, width: 15, height: 20 }],
  ])("拖拽%s控制点只改变对应方向，释放一次提交", async (handle, expected) => {
    const { container, stage, pointer, transform } = mountEditable();
    const control = container.querySelector(
      `.ac-transform-handle.ac-transform-handle--${handle}`,
    )!;
    pointer(control, "pointerdown");
    pointer(stage, "pointermove", 100, 55);
    await nextTick();
    expect(transform).not.toHaveBeenCalled();
    pointer(stage, "pointerup", 100, 55);
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      "result-1",
      expect.objectContaining(expected),
    );
  });

  it("框内平移按变换后底图坐标计算，限制图像边界，不平移底图", async () => {
    const { container, viewport, stage, pointer, transform } = mountEditable();
    const result = container.querySelector(".ac-result")!;
    pointer(result, "pointerdown");
    pointer(stage, "pointermove", 110, 60);
    pointer(stage, "pointerup", 110, 60);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({ x: 20, y: 20, width: 20, height: 20 }),
    );
    // 放大后相同屏幕位移只产生一半图像位移。
    vi.mocked(viewport.getBoundingClientRect).mockReturnValue({
      left: 10,
      top: 0,
      width: 400,
      height: 200,
      right: 410,
      bottom: 200,
      x: 10,
      y: 0,
      toJSON: () => ({}),
    });
    pointer(result, "pointerdown");
    pointer(stage, "pointermove", 110, 60);
    pointer(stage, "pointerup", 110, 60);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({ x: 15, y: 15 }),
    );
    pointer(result, "pointerdown");
    pointer(stage, "pointerup", 2000, 2000);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({ x: 80, y: 80 }),
    );
    await nextTick();
  });

  it("整条边均可拖动，最小尺寸1%，不会翻转或超出图像", () => {
    const { container, stage, pointer, transform } = mountEditable();
    pointer(
      container.querySelector(".ac-transform-edge.ac-transform-handle--w")!,
      "pointerdown",
    );
    pointer(stage, "pointerup", 2000, 2000);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({ x: 29, width: 1, y: 10, height: 20 }),
    );
    pointer(
      container.querySelector(".ac-transform-handle.ac-transform-handle--se")!,
      "pointerdown",
    );
    pointer(stage, "pointerup", 2000, 2000);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({ x: 10, y: 10, width: 90, height: 90 }),
    );
  });

  it("单击、右键、Esc及指针取消不提交，切帧丢弃预览", async () => {
    const { container, stage, state, pointer, transform } = mountEditable();
    const result = container.querySelector(".ac-result")!;
    pointer(result, "pointerdown");
    pointer(stage, "pointerup");
    pointer(result, "pointerdown", 90, 50, 2);
    pointer(stage, "pointerup", 110, 60);
    for (const cancel of [
      "pointercancel",
      "lostpointercapture",
      "Escape",
      "frame",
    ]) {
      pointer(result, "pointerdown");
      pointer(stage, "pointermove", 110, 60);
      if (cancel === "Escape")
        container
          .querySelector("section")!
          .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      else if (cancel === "frame") {
        state.frame = 2;
        await nextTick();
      } else pointer(stage, cancel);
      pointer(stage, "pointerup", 110, 60);
    }
    expect(transform).not.toHaveBeenCalled();
  });

  it("质检、资源失败、未选移动工具时只选择不编辑", async () => {
    const { container, stage, state, pointer, transform, select } =
      mountEditable();
    for (const mode of ["readonly", "loadFailed", "tool"] as const) {
      state.readonly = mode === "readonly";
      state.loadFailed = mode === "loadFailed";
      state.tool = mode === "tool" ? "rectangle" : "move";
      await nextTick();
      const result = container.querySelector(".ac-result");
      expect(container.querySelector(".ac-transform-bounds")).toBeNull();
      if (result) pointer(result, "pointerdown");
      pointer(stage, "pointerup", 110, 60);
    }
    expect(select).toHaveBeenCalled();
    expect(transform).not.toHaveBeenCalled();
  });

  it("移动工具下点击已有对象仍触发选择", () => {
    const { container, pointer, select } = mountEditable();
    pointer(container.querySelector(".ac-result")!, "pointerdown");
    expect(select).toHaveBeenCalledWith("result-1");
  });
});
