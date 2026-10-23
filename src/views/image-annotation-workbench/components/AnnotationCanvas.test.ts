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
  const create = vi.fn();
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
        onCreate: create,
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
  return {
    container,
    viewport,
    stage,
    state,
    transform,
    create,
    select,
    pointer,
  };
}

describe("AnnotationCanvas", () => {
  it.each([
    [20, 10, { x: 0, y: 0, width: 20, height: 20 }],
    [290, 170, { x: 20, y: 20, width: 80, height: 80 }],
    [20, 170, { x: 0, y: 20, width: 20, height: 80 }],
    [290, 10, { x: 20, y: 0, width: 80, height: 20 }],
  ])(
    "矩形拖出图像到 %s,%s 时预览及最终结果限制在边界",
    async (x, y, expected) => {
      const { container, stage, state, pointer, create } = mountEditable();
      state.tool = "rectangle";
      await nextTick();
      pointer(stage, "pointerdown", 90, 50);
      pointer(stage, "pointermove", x, y);
      await nextTick();
      const draft = container.querySelector<HTMLElement>(".ac-result--draft")!;
      expect(draft.style.left).toBe(`${expected.x}%`);
      expect(draft.style.top).toBe(`${expected.y}%`);
      expect(draft.style.width).toBe(`${expected.width}%`);
      expect(draft.style.height).toBe(`${expected.height}%`);
      pointer(stage, "pointerup", x, y);
      expect(create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining(expected),
      );
    },
  );

  it("矩形缩放后在图像外释放且没有最后一次移动事件时也约束最终坐标", async () => {
    const { viewport, stage, state, pointer, create } = mountEditable();
    state.tool = "rectangle";
    vi.mocked(viewport.getBoundingClientRect).mockReturnValue({
      left: -100,
      top: -50,
      right: 300,
      bottom: 150,
      width: 400,
      height: 200,
      x: -100,
      y: -50,
      toJSON: () => ({}),
    });
    await nextTick();
    pointer(stage, "pointerdown", 0, 0);
    pointer(stage, "pointerup", 500, 300);
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        x: 25,
        y: 25,
        width: 75,
        height: 75,
      }),
    );
  });

  it("多边形忽略图像外点击并约束临时连线，合法边界顶点可闭合", async () => {
    const { container, stage, state, pointer, create } = mountEditable();
    state.tool = "polygon";
    await nextTick();
    pointer(stage, "pointerdown", 30, 10);
    expect(
      container.querySelectorAll(".ac-polygon-vertex--draft"),
    ).toHaveLength(0);
    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointermove", 290, 170);
    await nextTick();
    expect(
      container.querySelector(".ac-polygon-draft")?.getAttribute("points"),
    ).toBe("10,10 100,100");
    pointer(stage, "pointerdown", 290, 170);
    pointer(stage, "pointerdown", 250, 130);
    pointer(stage, "pointerdown", 250, 30);
    container
      .querySelector("section")!
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        points: [
          { x: 10, y: 10 },
          { x: 100, y: 100 },
          { x: 100, y: 0 },
        ],
        x: 10,
        y: 0,
        width: 90,
        height: 100,
      }),
    );
  });

  it("AI框在右下边缘创建时保持整体在图像内", async () => {
    const { stage, state, pointer, create } = mountEditable();
    state.tool = "ai-rectangle";
    await nextTick();
    pointer(stage, "pointerdown", 250, 130);
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ x: 84, y: 88, width: 16, height: 12 }),
    );
  });

  it("立体框深度不得将背面推到图像外", async () => {
    const { stage, state, pointer, create } = mountEditable();
    state.tool = "cuboid";
    await nextTick();
    pointer(stage, "pointerdown", 190, 90);
    pointer(stage, "pointerup", 230, 110);
    pointer(stage, "pointerdown", 250, 130);
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ depthOffset: { x: 10, y: 20 } }),
    );
  });

  it.each(["Enter", " "])(
    "多边形逐点连边，至少三点后通过%s闭合且仅创建一次",
    async (key) => {
      const { container, stage, state, pointer, create } = mountEditable();
      state.tool = "polygon";
      await nextTick();
      pointer(stage, "pointerdown", 70, 40);
      pointer(stage, "pointerup", 70, 40);
      await nextTick();
      expect(
        container.querySelectorAll(".ac-polygon-vertex--draft"),
      ).toHaveLength(1);
      expect(document.activeElement).toBe(
        container.querySelector(".annotation-canvas"),
      );
      pointer(stage, "pointerdown", 110, 40);
      const canvas = container.querySelector("section")!;
      canvas.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
      expect(create).not.toHaveBeenCalled();
      // 已有图形不拦截多边形落点，仍向画布传递第三次点击。
      pointer(container.querySelector(".ac-result")!, "pointerdown", 90, 60);
      await nextTick();
      expect(container.querySelector(".ac-polygon-draft")?.tagName).toBe(
        "polyline",
      );
      expect(
        container.querySelector(".ac-polygon-draft")?.getAttribute("points"),
      ).toBe("10,10 30,10 20,30");
      canvas.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
      await nextTick();
      expect(create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          shape: "polygon",
          points: [
            { x: 10, y: 10 },
            { x: 30, y: 10 },
            { x: 20, y: 30 },
          ],
        }),
      );
      expect(container.querySelector(".ac-polygon-draft")).toBeNull();
      canvas.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
      expect(create).toHaveBeenCalledTimes(1);
    },
  );

  it("多边形表单按键不闭合，Esc、工具、帧和审核切换均清理草稿", async () => {
    const { container, stage, state, pointer, create } = mountEditable();
    state.tool = "polygon";
    await nextTick();
    const canvas = container.querySelector("section")!;
    const input = document.createElement("input");
    canvas.append(input);
    for (const cancel of ["Escape", "tool", "frame", "readonly"]) {
      state.tool = "polygon";
      state.readonly = false;
      await nextTick();
      pointer(stage, "pointerdown", 70, 40);
      pointer(stage, "pointerdown", 110, 40);
      pointer(stage, "pointerdown", 90, 60);
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
      expect(create).not.toHaveBeenCalled();
      if (cancel === "Escape")
        canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      else if (cancel === "tool") state.tool = "move";
      else if (cancel === "frame") state.frame++;
      else state.readonly = true;
      await nextTick();
      expect(container.querySelector(".ac-polygon-draft")).toBeNull();
    }
  });

  it("独立拖动多边形顶点时实时改变相邻边，其余点不动，释放仅提交一次", async () => {
    const { container, stage, state, pointer, transform } = mountEditable();
    const points = [
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 20, y: 30 },
    ];
    state.results = [{ ...state.results[0], shape: "polygon", points }];
    await nextTick();
    expect(container.querySelectorAll(".ac-polygon-vertex")).toHaveLength(3);
    pointer(
      container.querySelectorAll(".ac-polygon-vertex")[0],
      "pointerdown",
      70,
      40,
    );
    pointer(stage, "pointermove", 60, 35);
    await nextTick();
    expect(
      container.querySelector(".ac-geometry--polygon")?.getAttribute("points"),
    ).toBe("5,5 30,10 20,30");
    expect(state.results[0].points).toEqual(points);
    expect(transform).not.toHaveBeenCalled();
    pointer(stage, "pointerup", 60, 35);
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      "result-1",
      expect.objectContaining({
        x: 5,
        y: 5,
        width: 25,
        height: 25,
        points: [{ x: 5, y: 5 }, points[1], points[2]],
      }),
    );
  });

  it("顶点按缩放后坐标移动且限制图像边界，取消和审核模式不提交", async () => {
    const { container, viewport, stage, state, pointer, transform } =
      mountEditable();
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
    vi.mocked(viewport.getBoundingClientRect).mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 200,
    } as DOMRect);
    await nextTick();
    const vertex = container.querySelectorAll(".ac-polygon-vertex")[1];
    pointer(vertex, "pointerdown", 120, 20);
    pointer(stage, "pointerup", 140, 40);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({
        points: [
          { x: 10, y: 10 },
          { x: 35, y: 20 },
          { x: 20, y: 30 },
        ],
      }),
    );
    pointer(vertex, "pointerdown", 120, 20);
    pointer(stage, "pointermove", 999, -999);
    pointer(stage, "pointerup", 999, -999);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({
        points: [
          { x: 10, y: 10 },
          { x: 100, y: 0 },
          { x: 20, y: 30 },
        ],
      }),
    );
    transform.mockClear();
    pointer(vertex, "pointerdown");
    pointer(stage, "pointermove", 110, 60);
    pointer(stage, "pointercancel");
    pointer(stage, "pointerup", 110, 60);
    expect(transform).not.toHaveBeenCalled();
    state.readonly = true;
    await nextTick();
    expect(container.querySelectorAll(".ac-polygon-vertex")).toHaveLength(0);
  });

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

  it("画布对象使用所属标签颜色", () => {
    const { container } = mountEditable();
    expect(
      container
        .querySelector<HTMLElement>(".ac-result")
        ?.style.getPropertyValue("--ac-label-color"),
    ).toBe("#2f80ed");
  });
});
