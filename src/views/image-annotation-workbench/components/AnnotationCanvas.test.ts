import { createApp, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getImageAnnotationSkeletonLabels } from "@/api/image-annotation-skeleton";
vi.mock("@/api/image-annotation-skeleton", () => ({
  getImageAnnotationSkeletonLabels: vi.fn(async () => [
    { id: "body", label: "人体", color: "#662af5" },
  ]),
}));

import AnnotationCanvas from "./AnnotationCanvas.vue";
import { sampleGuideLine } from "../guideLine";
import { LANE_LINE_LABELS } from "@/views/lane-line-designer/labels";
import { provideAnnotationLabelColors } from "../useAnnotationLabelColors";
import { i18n } from "@/locales";
import {
  createAnnotationDisplaySettings,
  type AnnotationDisplaySettings,
} from "../displaySettings";
import type {
  AnnotationMotionPath,
  ImageAnnotationResult,
  ImageAnnotationTool,
} from "../types";

const mountedApps: Array<() => void> = [];
const skeletonTemplate = {
  id: "body",
  label: "人体",
  color: "#662af5",
  skeleton: {
    showNames: true,
    points: [
      { id: "head", name: "头", color: "#ff0000", x: 400, y: 40 },
      { id: "wrist", name: "腕", color: "#00ff00", x: 100, y: 360 },
      { id: "shoulder", name: "肩", color: "#0000ff", x: 700, y: 200 },
    ],
    edges: [
      { id: "edge0", startId: "head", endId: "wrist", color: "#aaff00" },
      { id: "edge1", startId: "head", endId: "shoulder", color: "#ffaa00" },
      { id: "edge2", startId: "wrist", endId: "shoulder", color: "#ff00aa" },
    ],
  },
};

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

it("引导线只标出四个点，两个中间点沿各自切线移动", async () => {
  const { container, state, pointer, transform, select } =
    mountEditable(LANE_LINE_LABELS);
  state.outlineSelection = true;
  const points = [
    { x: 10, y: 20 },
    { x: 40, y: 20 },
    { x: 60, y: 80 },
    { x: 90, y: 80 },
  ];
  state.results[0] = {
    ...state.results[0]!,
    shape: "line",
    label: "引导线",
    points,
    guideLineSource: { boundaryIds: ["a", "b"], imageAspectRatio: 2 },
  };
  state.selectedResultId = "";
  await nextTick();
  const hit = container.querySelector(".ac-outline-hit")!;
  const markers = () => [...container.querySelectorAll(".ac-guide-point")];
  expect(markers()).toHaveLength(0);
  const originalPath = hit.getAttribute("d");
  const samples = sampleGuideLine(points);
  const middle = samples[Math.floor(samples.length / 2)]!;
  const x = 50 + 2 * middle.x;
  const y = 30 + middle.y;
  pointer(hit, "pointerdown", x, y);
  expect(select).toHaveBeenCalledWith("result-1");
  pointer(hit, "pointermove", x + 10, y + 10);
  pointer(hit, "pointerup", x + 10, y + 10);
  await nextTick();
  pointer(hit, "dblclick", x, y);
  await nextTick();
  expect(container.querySelectorAll(".ac-polygon-vertex")).toHaveLength(0);
  expect(markers()).toHaveLength(4);
  expect(markers().every((marker) => !marker.textContent?.trim())).toBe(true);
  expect(
    markers().map((marker) => [
      marker.getAttribute("cx"),
      marker.getAttribute("cy"),
    ]),
  ).toEqual(points.map(({ x, y }) => [`${x}%`, `${y}%`]));
  expect(transform).not.toHaveBeenCalled();
  expect(hit.getAttribute("d")).toBe(originalPath);
  const first = markers()[1]!;
  pointer(first, "pointerdown", 130, 50);
  pointer(first, "pointermove", 150, 70);
  await nextTick();
  expect(first.getAttribute("cx")).toBe("50%");
  expect(first.getAttribute("cy")).toBe("20%");
  expect(transform).not.toHaveBeenCalled();
  pointer(first, "pointerup", 150, 70);
  expect(transform).toHaveBeenCalledExactlyOnceWith(
    "result-1",
    expect.objectContaining({
      points: [points[0], { x: 50, y: 20 }, points[2], points[3]],
    }),
  );
  await nextTick();
  const second = markers()[2]!;
  pointer(second, "pointerdown", 170, 110);
  pointer(second, "pointerup", 150, 90);
  expect(transform).toHaveBeenLastCalledWith(
    "result-1",
    expect.objectContaining({
      points: [points[0], points[1], { x: 50, y: 80 }, points[3]],
    }),
  );
  state.results[0]!.visible = false;
  await nextTick();
  expect(markers()).toHaveLength(0);
});

it.each(["Enter", " "])(
  "车道线矩形框选后添加关键点，用 %j 完成并旋转",
  async (key) => {
    const { container, stage, state, pointer, create, transform } =
      mountEditable(LANE_LINE_LABELS);
    state.outlineSelection = true;
    state.tool = "rectangle";
    await nextTick();
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      "拖出矩形",
    );
    expect(container.querySelector("#atp-method-label")).toBeNull();
    pointer(stage, "pointerdown", 90, 50);
    pointer(stage, "pointermove", 170, 90);
    pointer(stage, "pointerup", 170, 90);
    await nextTick();
    expect(create).not.toHaveBeenCalled();
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      "添加关键点",
    );
    pointer(stage, "pointerdown", 220, 80);
    pointer(stage, "pointerup", 220, 80);
    pointer(stage, "pointerdown", 110, 60);
    pointer(stage, "pointerup", 110, 60);
    await nextTick();
    expect(container.querySelectorAll(".ac-polygon-vertex")).toHaveLength(1);
    stage.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        shape: "rectangle",
        x: 20,
        y: 20,
        width: 40,
        height: 40,
        rectangleKeypoints: [{ x: 0.25, y: 0.25 }],
      }),
    );
    state.results[0] = { ...state.results[0]!, ...create.mock.calls[0]![0] };
    state.tool = "move";
    state.selectedResultId = "";
    await nextTick();
    expect(container.querySelector(".ac-rectangle-keypoint")).toBeNull();
    state.selectedResultId = "result-1";
    await nextTick();
    expect(container.querySelectorAll(".ac-rectangle-keypoint")).toHaveLength(
      1,
    );
    const rotation = container.querySelector(".ac-rotation-handle")!;
    pointer(rotation, "pointerdown", 130, 40);
    pointer(rotation, "pointermove", 160, 70);
    await nextTick();
    const vertex = container.querySelector(".ac-polygon-vertex")!;
    expect(Number.parseFloat(vertex.getAttribute("cx")!)).toBeCloseTo(45);
    expect(Number.parseFloat(vertex.getAttribute("cy")!)).toBeCloseTo(20);
    expect(transform).not.toHaveBeenCalled();
    pointer(rotation, "pointerup", 160, 70);
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      "result-1",
      expect.objectContaining({ rotation: 90 }),
    );
    state.results[0] = { ...state.results[0]!, rotation: 90 };
    await nextTick();
    const hitPath = container.querySelector(".ac-outline-hit")!;
    expect(
      container.querySelector(".ac-geometry--rectangle")?.getAttribute("d"),
    ).toBe(hitPath.getAttribute("d"));
    const corners = hitPath.getAttribute("d")!.slice(2, -2).split(" ");
    const handles = [
      ...container.querySelectorAll(".ac-rectangle-handle"),
    ].slice(0, 4);
    expect(
      handles.map((handle) => [
        parseFloat(handle.getAttribute("x")!),
        parseFloat(handle.getAttribute("y")!),
      ]),
    ).toEqual(corners.map((point) => point.split(",").map(Number)));
    transform.mockClear();
    pointer(hitPath, "pointerdown", 152.5, 55);
    pointer(hitPath, "pointerup", 162.5, 60);
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      "result-1",
      expect.objectContaining({ x: 25, y: 25, width: 40, height: 40 }),
    );
    transform.mockClear();
    const east = container.querySelector('[data-handle="e"]')!;
    pointer(east, "pointerdown", 130, 110);
    pointer(east, "pointerup", 130, 120);
    const resize = transform.mock.calls[0]![1];
    expect(resize.width).toBeCloseTo(45);
    expect(resize.height).toBeCloseTo(40);
    transform.mockClear();
    const keypoint = container.querySelector(".ac-rectangle-keypoint")!;
    pointer(keypoint, "pointerdown", 220, 55);
    pointer(keypoint, "pointermove", 200, 155);
    await nextTick();
    expect(transform).not.toHaveBeenCalled();
    pointer(keypoint, "pointerup", 200, 155);
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      "result-1",
      expect.objectContaining({
        x: 20,
        y: 20,
        width: 40,
        height: 40,
        rotation: 90,
        rectangleKeypoints: [{ x: 1, y: expect.closeTo(0.75, 10) }],
      }),
    );
  },
);

it("放大后可拖出宽高不足底图 1% 的车道线矩形", async () => {
  const { container, stage, state, pointer, viewport, create } =
    mountEditable(LANE_LINE_LABELS);
  state.outlineSelection = true;
  state.tool = "rectangle";
  await nextTick();
  vi.mocked(viewport.getBoundingClientRect).mockReturnValue(
    new DOMRect(-1000, -500, 2000, 1000),
  );
  pointer(stage, "pointerdown", 90, 50);
  pointer(stage, "pointerup", 91, 51);
  await nextTick();
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    "拖出矩形",
  );
  pointer(stage, "pointerdown", 90, 50);
  pointer(stage, "pointerup", 98, 55);
  await nextTick();
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    "添加关键点",
  );
  expect(create).not.toHaveBeenCalled();
  stage.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }),
  );
  const result = create.mock.calls[0]![0];
  expect(result.width).toBeCloseTo(0.4);
  expect(result.height).toBeCloseTo(0.5);
});

/** 使用真实受控画布和确定的图像屏幕范围验证坐标，不依赖CSS字符串。 */
function mountEditable(toolLabels?: typeof LANE_LINE_LABELS) {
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
    showLabels: true,
    showViewControls: false,
    showMeasurement: false,
    displaySettings: undefined as AnnotationDisplaySettings | undefined,
    medicalNavigation: false,
    wheelNavigation: false,
    wheelZoomAtPointer: false,
    outlineSelection: false,
    placingReviewComment: false,
  });
  const transform = vi.fn();
  const create = vi.fn();
  const sliceStep = vi.fn();
  const reviewCommentPoint = vi.fn();
  const select = vi.fn((id: string) => {
    state.selectedResultId = id;
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    setup() {
      if (toolLabels) {
        provideAnnotationLabelColors(
          Object.values(toolLabels)
            .flat()
            .map((option) => ({ ...option, id: option.label })),
        );
      }
      return () =>
        h(AnnotationCanvas, {
          ...state,
          toolLabels,
          onTransform: transform,
          onCreate: create,
          onSelect: select,
          onSliceStep: sliceStep,
          onReviewCommentPoint: reviewCommentPoint,
          onShowLabelsChange: (value: boolean) => {
            state.showLabels = value;
          },
          onOnlySelectedChange: (value: boolean) => {
            state.displaySettings = {
              ...(state.displaySettings ?? createAnnotationDisplaySettings()),
              onlySelected: value,
            };
          },
          onShowAnnotationsChange: (value: boolean) => {
            state.displaySettings = {
              ...(state.displaySettings ?? createAnnotationDisplaySettings()),
              showAnnotations: value,
            };
          },
        });
    },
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
      // 同步模拟挂载后即刻触发；避免 Vue 将同毫秒捕获/冒泡事件误判为旧事件。
      _vts: { value: Date.now() + 1 },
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
    sliceStep,
    reviewCommentPoint,
    pointer,
  };
}

describe("AnnotationCanvas", () => {
  it("审核点位可落在对象和底图外留白，且不选中对象", async () => {
    const { container, stage, state, pointer, select, reviewCommentPoint } =
      mountEditable(LANE_LINE_LABELS);
    state.outlineSelection = true;
    state.readonly = true;
    state.placingReviewComment = true;
    await nextTick();
    const object = container.querySelector(".ac-outline-target")!;
    pointer(object, "pointerdown", 90, 50);
    pointer(object, "click", 90, 50);
    pointer(stage, "click", 30, 60);
    expect(select).not.toHaveBeenCalled();
    expect(reviewCommentPoint.mock.calls).toEqual([
      [{ x: 20, y: 20 }],
      [{ x: -10, y: 30 }],
    ]);

    state.placingReviewComment = false;
    await nextTick();
    pointer(stage, "click", 30, 60);
    expect(reviewCommentPoint).toHaveBeenCalledTimes(2);
  });

  it("车道线工具按图元筛选标签和色板，所选标签用于创建对象", async () => {
    const { container, state, stage, pointer, create } =
      mountEditable(LANE_LINE_LABELS);
    for (const tool of ["line", "polygon", "rectangle"] as const) {
      state.tool = tool;
      await nextTick();
      const panel = container.querySelector('[role="dialog"]')!;
      expect(
        panel.querySelector(".ant-select-selection-item")?.textContent,
      ).toBe(LANE_LINE_LABELS[tool][0].label);
      panel
        .querySelector(".ant-select-selector")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      await nextTick();
      const options = [...panel.querySelectorAll(".ant-select-item-option")];
      expect(options.map((option) => option.textContent?.trim())).toEqual(
        LANE_LINE_LABELS[tool].map(({ label }) => label),
      );
      const lastOption = LANE_LINE_LABELS[tool].at(-1)!;
      const lastItem = options.at(-1)!;
      const swatch = lastItem.querySelector<HTMLElement>(".atp-dot")!;
      const expectedSwatch = document.createElement("span");
      expectedSwatch.style.backgroundColor = lastOption.color;
      expect(swatch.style.backgroundColor).toBe(
        expectedSwatch.style.backgroundColor,
      );
      (lastItem as HTMLElement).click();
      await nextTick();
      pointer(stage, "pointerdown", 70, 40);
      if (tool === "rectangle") {
        pointer(stage, "pointermove", 110, 70);
        pointer(stage, "pointerup", 110, 70);
      } else {
        pointer(stage, "pointerdown", 110, 40);
        if (tool === "polygon") pointer(stage, "pointerdown", 90, 60);
        container
          .querySelector("section")!
          .dispatchEvent(
            new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
          );
      }
      expect(create).toHaveBeenLastCalledWith(
        expect.objectContaining({ label: lastOption.label, shape: tool }),
      );
    }
    expect(create).toHaveBeenCalledTimes(3);
  });

  it("医疗画布显示相同的六个按钮，按钮缩放与滚轮切层可独立使用", async () => {
    const { container, state, viewport, stage, sliceStep } = mountEditable();
    state.showViewControls = true;
    state.medicalNavigation = true;
    state.wheelNavigation = true;
    await nextTick();

    const buttons = container.querySelectorAll<HTMLButtonElement>(
      ".ac-view-controls button",
    );
    expect(buttons).toHaveLength(6);
    buttons[0]!.click();
    await nextTick();
    expect(viewport.style.transform).toContain("scale(1.1)");
    stage.dispatchEvent(
      new WheelEvent("wheel", { deltaY: 120, bubbles: true }),
    );
    await nextTick();
    expect(sliceStep).toHaveBeenCalledWith(1);
    expect(viewport.style.transform).toContain("scale(1.1)");

    buttons[2]!.click();
    buttons[5]!.click();
    await nextTick();
    expect(viewport.style.transform).toContain("scale(1)");
    expect(state.displaySettings?.showAnnotations).toBe(false);
    expect(container.querySelector(".ac-result")).toBeNull();
    expect(state.results[0]!.visible).toBe(true);
  });

  it("按钮和滚轮的缩放步进随当前倍率增大，反向操作恢复原倍率", async () => {
    const { container, state, viewport, stage } = mountEditable();
    state.showViewControls = true;
    await nextTick();
    const [zoomIn, zoomOut] = container.querySelectorAll<HTMLButtonElement>(
      ".ac-view-controls button",
    );
    const getZoom = () =>
      Number(viewport.style.transform.match(/scale\(([^)]+)\)/)?.[1]);
    zoomIn!.click();
    await nextTick();
    expect(getZoom()).toBeCloseTo(1.1);
    stage.dispatchEvent(new WheelEvent("wheel", { deltaY: -100 }));
    await nextTick();
    expect(getZoom()).toBeCloseTo(1.21);
    stage.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    await nextTick();
    expect(getZoom()).toBeCloseTo(1.1);
    zoomOut!.click();
    await nextTick();
    expect(getZoom()).toBeCloseTo(1);
  });

  it("平移后滚轮仍锚定指针下的图像点，到达缩放边界后不再移动", async () => {
    const { state, viewport, stage, pointer } = mountEditable();
    state.wheelZoomAtPointer = true;
    await nextTick();
    pointer(stage, "pointerdown", 90, 50, 2);
    pointer(stage, "pointermove", 110, 60, 2);
    pointer(stage, "pointerup", 110, 60, 2);
    await nextTick();

    const clientX = 220;
    const clientY = 65;
    const getView = () => {
      const [x, y, zoom] = viewport.style.transform
        .match(/-?[\d.]+/g)!
        .map(Number);
      return { x: x!, y: y!, zoom: zoom! };
    };
    vi.mocked(viewport.getBoundingClientRect).mockImplementation(() => {
      const { x, y, zoom } = getView();
      return new DOMRect(
        150 + x - 100 * zoom,
        80 + y - 50 * zoom,
        200 * zoom,
        100 * zoom,
      );
    });
    const wheel = async (deltaY: number) => {
      stage.dispatchEvent(
        new WheelEvent("wheel", { clientX, clientY, deltaY }),
      );
      await nextTick();
    };
    const getPoint = () => {
      const rect = viewport.getBoundingClientRect();
      return [
        (clientX - rect.left) / rect.width,
        (clientY - rect.top) / rect.height,
      ];
    };
    const [expectedX, expectedY] = getPoint();
    for (const [deltaY, expectedZoom] of [
      [-100, 1.1],
      [100, 1],
      [-10000, 40],
      [-100, 40],
      [10000, 0.1],
      [100, 0.1],
    ]) {
      await wheel(deltaY!);
      expect(getView().zoom).toBeCloseTo(expectedZoom!);
      const [x, y] = getPoint();
      expect(x).toBeCloseTo(expectedX!);
      expect(y).toBeCloseTo(expectedY!);
    }
  });

  it("视图按钮缩放有边界，自适应复位，且不会创建或选择对象", async () => {
    const { container, state, viewport, create, select, stage, pointer } =
      mountEditable();
    state.showViewControls = true;
    await nextTick();
    const buttons = container.querySelectorAll<HTMLButtonElement>(
      ".ac-view-controls button",
    );
    const [zoomIn, zoomOut, fit] = buttons;
    for (let i = 0; i < 100; i++) {
      zoomIn.click();
      await nextTick();
    }
    expect(viewport.style.transform).toContain("scale(40)");
    expect(zoomIn.disabled).toBe(true);
    for (let i = 0; i < 100; i++) {
      zoomOut.click();
      await nextTick();
    }
    expect(viewport.style.transform).toContain("scale(0.1)");
    expect(zoomOut.disabled).toBe(true);
    pointer(stage, "pointerdown", 90, 50, 2);
    pointer(stage, "pointermove", 110, 70, 2);
    pointer(stage, "pointerup", 110, 70, 2);
    await nextTick();
    fit.click();
    await nextTick();
    expect(viewport.style.transform).toBe("translate(0px, 0px) scale(1)");
    expect(create).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
    state.loading = true;
    await nextTick();
    expect([...buttons].slice(0, 3).every((button) => button.disabled)).toBe(
      true,
    );
  });

  it("显示按钮复用受控状态，审核可用，默认不影响共享画布", async () => {
    const { container, state, create, select } = mountEditable();
    expect(container.querySelector(".ac-view-controls")).toBeNull();
    state.showViewControls = true;
    state.readonly = true;
    state.displaySettings = createAnnotationDisplaySettings();
    await nextTick();
    const buttons = container.querySelectorAll<HTMLButtonElement>(
      ".ac-view-controls button",
    );
    const labels = buttons[3];
    const onlySelected = buttons[4];
    expect(buttons[0].hasAttribute("aria-pressed")).toBe(false);
    expect(labels.getAttribute("aria-pressed")).toBe("true");
    labels.click();
    onlySelected.click();
    await nextTick();
    expect(state.showLabels).toBe(false);
    expect(state.displaySettings.onlySelected).toBe(true);
    expect(onlySelected.getAttribute("aria-pressed")).toBe("true");
    // 模拟设置面板或快捷键从外部更新，按钮立即回显同一状态。
    state.showLabels = true;
    state.displaySettings.onlySelected = false;
    await nextTick();
    expect(labels.getAttribute("aria-pressed")).toBe("true");
    expect(onlySelected.getAttribute("aria-pressed")).toBe("false");
    expect(create).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
  });
  it.each([false, true])(
    "仅显示选中隔离全部图元，取消和重选恢复且不改显隐数据，审核=%s",
    async (readonly) => {
      const context = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
      context.mockReturnValue({
        createImageData: (width: number, height: number) => ({
          data: new Uint8ClampedArray(width * height * 4),
        }),
        putImageData: vi.fn(),
      } as unknown as CanvasRenderingContext2D);
      try {
        const { container, state, stage, pointer, select } = mountEditable();
        const base = state.results[0];
        const points = [
          { x: 50, y: 50 },
          { x: 80, y: 50 },
          { x: 65, y: 80 },
        ];
        const results: ImageAnnotationResult[] = [
          { ...base, shape: "rectangle" },
          { ...base, id: "polygon", shape: "polygon", points },
          { ...base, id: "line", shape: "line", points },
          { ...base, id: "point", shape: "point", points: [points[0]] },
          {
            ...base,
            id: "cuboid",
            shape: "cuboid",
            depthOffset: { x: 5, y: 5 },
          },
          {
            ...base,
            id: "skeleton",
            shape: "skeleton",
            points,
            skeleton: {
              labelId: "body",
              color: skeletonTemplate.color,
              points: skeletonTemplate.skeleton.points,
              edges: skeletonTemplate.skeleton.edges,
            },
          },
          {
            ...base,
            id: "mask",
            shape: "mask",
            mask: { width: 2, height: 2, runs: [0, 4] },
          },
          { ...base, id: "hidden", visible: false },
          { ...base, id: "global", isGlobalTag: true },
        ];
        state.results = results.map((result, index) => ({
          ...result,
          order: index + 1,
          labelName: result.id,
        }));
        const original = JSON.stringify(state.results);
        state.readonly = readonly;
        state.displaySettings = createAnnotationDisplaySettings();
        state.ghostResults = state.results
          .slice(0, 2)
          .map((result) => ({ ...result }));
        state.motionPaths = state.results.slice(0, 2).map((result) => ({
          id: result.id,
          points: [
            { frame: 1, x: 10, y: 10 },
            { frame: 2, x: 20, y: 20 },
          ],
        }));
        await nextTick();
        expect(container.querySelectorAll(".ac-result")).toHaveLength(7);
        state.displaySettings.onlySelected = true;
        for (const result of state.results.slice(0, 7)) {
          state.selectedResultId = result.id;
          await nextTick();
          expect(container.querySelectorAll(".ac-result")).toHaveLength(1);
          expect(container.querySelector(".ac-result-label")?.textContent).toBe(
            result.id,
          );
          expect(container.querySelectorAll(".asl-point")).toHaveLength(
            result.shape === "skeleton" ? 3 : 0,
          );
          expect(
            container.querySelectorAll(".annotation-mask-layer"),
          ).toHaveLength(result.shape === "mask" ? 1 : 0);
          expect(container.querySelectorAll(".ac-geometry-ghost")).toHaveLength(
            result.id === base.id || result.id === "polygon" ? 1 : 0,
          );
          expect(container.querySelectorAll(".ac-motion-path")).toHaveLength(
            result.id === base.id || result.id === "polygon" ? 1 : 0,
          );
        }
        state.selectedResultId = base.id;
        await nextTick();
        // 隐藏的Mask像素不能从捕获阶段选中，覆盖计算仍保留完整数据。
        select.mockClear();
        pointer(stage, "pointerdown", 180, 100);
        pointer(stage, "pointerup", 180, 100);
        expect(select).not.toHaveBeenCalled();
        for (const id of ["", "global", "missing-track"]) {
          state.selectedResultId = id;
          await nextTick();
          expect(container.querySelectorAll(".ac-result")).toHaveLength(7);
          expect(container.querySelectorAll(".asl-point")).toHaveLength(3);
          expect(
            container.querySelectorAll(".annotation-mask-layer"),
          ).toHaveLength(1);
        }
        state.selectedResultId = "skeleton";
        await nextTick();
        expect(container.querySelectorAll(".ac-result")).toHaveLength(1);
        state.displaySettings.onlySelected = false;
        await nextTick();
        expect(container.querySelectorAll(".ac-result")).toHaveLength(7);
        expect(JSON.stringify(state.results)).toBe(original);
        // 总开关优先于对象显隐及选中隔离，隐藏后控制点和跨帧信息不能残留。
        state.showViewControls = true;
        state.displaySettings.onlySelected = true;
        await nextTick();
        const toggle = container.querySelectorAll<HTMLButtonElement>(
          ".ac-view-controls button",
        )[5];
        expect(toggle.getAttribute("aria-pressed")).toBe("true");
        toggle.click();
        await nextTick();
        expect(toggle.getAttribute("aria-pressed")).toBe("false");
        for (const id of [base.id, "skeleton", "polygon", "cuboid", "mask"]) {
          state.selectedResultId = id;
          await nextTick();
          expect(
            container.querySelectorAll(
              ".ac-result, .asl-point, .annotation-mask-layer, .ac-geometry-ghost, .ac-motion-path, .ac-motion-marker, .ac-polygon-vertex, .ac-selection-box",
            ),
          ).toHaveLength(0);
        }
        state.results[7].visible = true;
        await nextTick();
        expect(container.querySelectorAll(".ac-result")).toHaveLength(0);
        state.results[7].visible = false;
        state.displaySettings.onlySelected = false;
        toggle.click();
        await nextTick();
        expect(container.querySelectorAll(".ac-result")).toHaveLength(7);
        expect(
          container.querySelectorAll(".annotation-mask-layer"),
        ).toHaveLength(1);
        expect(JSON.stringify(state.results)).toBe(original);
      } finally {
        context.mockRestore();
      }
    },
  );

  it("直线专用标签在第二个不同落点后自动提交两个顶点", async () => {
    const { container, state, stage, pointer, create } =
      mountEditable(LANE_LINE_LABELS);
    state.tool = "straight-line";
    await nextTick();
    const panel = container.querySelector('[aria-label="创建直线"]')!;
    panel
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const options = [...document.querySelectorAll(".ant-select-item-option")];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "Wall(墙)",
      "Stop line(停止线)",
    ]);
    (options[1] as HTMLElement).click();
    await nextTick();

    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointermove", 110, 40);
    await nextTick();
    expect(create).not.toHaveBeenCalled();
    expect(
      container.querySelector(".ac-polygon-draft")?.getAttribute("points"),
    ).toBe("10,10 30,10");

    pointer(stage, "pointerdown", 110, 40);
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        label: "Stop line(停止线)",
        shape: "line",
        points: [
          { x: 10, y: 10 },
          { x: 30, y: 10 },
        ],
      }),
    );
    await nextTick();
    expect(container.querySelector(".ac-polygon-draft")).toBeNull();

    pointer(stage, "pointerdown", 90, 60);
    expect(create).toHaveBeenCalledTimes(1);
    pointer(stage, "pointerdown", 130, 60);
    expect(create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        points: [
          { x: 20, y: 30 },
          { x: 40, y: 30 },
        ],
      }),
    );
    const polylineLabels = LANE_LINE_LABELS.line.map(({ label }) => label);
    expect(polylineLabels).not.toContain("Wall(墙)");
    expect(polylineLabels).not.toContain("Stop line(停止线)");
  });

  it.each(["Enter", " "])("线段逐点绘制，%s完成后保持开放折线", async (key) => {
    const { container, state, stage, pointer, create } = mountEditable();
    state.tool = "line";
    await nextTick();
    const panel = container.querySelector('[role="dialog"]')!;
    expect(panel.getAttribute("aria-label")).toBe("创建线段");
    expect(panel.textContent).toContain("选择标签");
    expect(panel.textContent).not.toContain("绘制方式");
    panel
      .querySelector<HTMLElement>(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const options = [
      ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "小轿车",
      "公交车",
      "卡车",
      "行人",
      "摩托车",
    ]);
    options.find((option) => option.textContent?.includes("行人"))!.click();
    await nextTick();
    const canvas = container.querySelector("section")!;
    const finish = () =>
      canvas.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      );
    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointerup", 70, 40);
    finish();
    expect(create).not.toHaveBeenCalled();
    pointer(stage, "pointermove", 110, 40);
    await nextTick();
    expect(
      container.querySelector(".ac-polygon-draft")?.getAttribute("points"),
    ).toBe("10,10 30,10");
    pointer(stage, "pointerdown", 110, 40);
    pointer(stage, "pointerup", 110, 40);
    expect(create).not.toHaveBeenCalled();
    finish();
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        label: "行人",
        shape: "line",
        points: [
          { x: 10, y: 10 },
          { x: 30, y: 10 },
        ],
      }),
    );
    const line = create.mock.calls[0][0];
    state.results.push({ ...line, id: "line-1", order: 2 });
    state.selectedResultId = "line-1";
    await nextTick();
    expect(container.querySelector(".ac-geometry--line")?.tagName).toBe(
      "polyline",
    );
    expect(
      container.querySelector(".ac-geometry--line")?.getAttribute("points"),
    ).toBe("10,10 30,10");
    expect(container.querySelector(".ac-result-label")?.textContent).toContain(
      "车辆",
    );
    expect(
      [...container.querySelectorAll(".ac-result-label")].some((label) =>
        label.textContent?.includes("行人"),
      ),
    ).toBe(true);
    // 在已有对象上仍追加折线点，不抢走当前绘制工具。
    pointer(stage, "pointerdown", 70, 40);
    pointer(container.querySelector(".ac-result")!, "pointerdown", 110, 40);
    pointer(stage, "pointerdown", 90, 60);
    finish();
    finish();
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[1][0]).toMatchObject({
      shape: "line",
      points: [
        { x: 10, y: 10 },
        { x: 30, y: 10 },
        { x: 20, y: 30 },
      ],
    });
    await nextTick();
    expect(container.querySelector(".ac-polygon-draft")).toBeNull();
  });

  it("线段忽略图像外点击，Esc及切帧清空草稿，表单按键不提交", async () => {
    const { container, state, stage, pointer, create } = mountEditable();
    state.tool = "line";
    await nextTick();
    pointer(stage, "pointerdown", 30, 10);
    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointermove", 290, 170);
    await nextTick();
    expect(
      container.querySelector(".ac-polygon-draft")?.getAttribute("points"),
    ).toBe("10,10 100,100");
    pointer(stage, "pointerdown", 290, 170);
    const canvas = container.querySelector("section")!;
    canvas.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(create).not.toHaveBeenCalled();
    pointer(stage, "pointerdown", 110, 40);
    const input = document.createElement("input");
    canvas.append(input);
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(create).not.toHaveBeenCalled();
    canvas.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(container.querySelector(".ac-polygon-draft")).toBeNull();
    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointerdown", 110, 40);
    state.frame++;
    await nextTick();
    expect(container.querySelector(".ac-polygon-draft")).toBeNull();
    canvas.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(create).not.toHaveBeenCalled();
  });

  it("选择工具可以拖动线段的独立顶点，开放连线随之变化", async () => {
    const { container, state, stage, pointer, transform } = mountEditable();
    state.results = [
      {
        ...state.results[0],
        shape: "line",
        points: [
          { x: 10, y: 10 },
          { x: 30, y: 10 },
          { x: 20, y: 30 },
        ],
      },
    ];
    await nextTick();
    const vertices = container.querySelectorAll(".ac-polygon-vertex");
    expect(vertices).toHaveLength(3);
    pointer(vertices[0], "pointerdown", 70, 40);
    pointer(stage, "pointermove", 60, 35);
    await nextTick();
    expect(
      container.querySelector(".ac-geometry--line")?.getAttribute("points"),
    ).toBe("5,5 30,10 20,30");
    pointer(stage, "pointerup", 60, 35);
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      "result-1",
      expect.objectContaining({
        points: [
          { x: 5, y: 5 },
          { x: 30, y: 10 },
          { x: 20, y: 30 },
        ],
      }),
    );
  });

  it("点工具只有与矩形相同的标签选择，每次单击创建独立的当前标签点", async () => {
    const { container, state, stage, pointer, create } = mountEditable();
    state.tool = "point";
    await nextTick();
    const panel = container.querySelector('[role="dialog"]')!;
    expect(panel.getAttribute("aria-label")).toBe("创建点");
    expect(panel.textContent).toContain("选择标签");
    expect(panel.textContent).not.toContain("绘制方式");
    expect(panel.querySelectorAll(".ant-radio-group")).toHaveLength(0);
    expect(
      panel.querySelector(".ant-select-selection-item")?.textContent,
    ).toContain("小轿车");
    // 使用真实选择控件换标签，选项集合直接复用矩形工具。
    panel
      .querySelector<HTMLElement>(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const options = [
      ...document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ];
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      "小轿车",
      "公交车",
      "卡车",
      "行人",
      "摩托车",
    ]);
    options.find((option) => option.textContent?.includes("行人"))!.click();
    await nextTick();
    pointer(stage, "pointerdown", 90, 50);
    pointer(stage, "pointerup", 90, 50);
    pointer(stage, "pointerdown", 130, 80);
    pointer(stage, "pointerup", 130, 80);
    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0][0]).toMatchObject({
      label: "行人",
      shape: "point",
      points: [{ x: 20, y: 20 }],
    });
    expect(create.mock.calls[1][0]).toMatchObject({
      label: "行人",
      shape: "point",
      points: [{ x: 40, y: 50 }],
    });
    // 落点不被已有对象拦截，留白区、右键及审核模式不创建对象。
    pointer(container.querySelector(".ac-result")!, "pointerdown", 110, 70);
    expect(create).toHaveBeenCalledTimes(3);
    pointer(stage, "pointerdown", 20, 20);
    pointer(stage, "pointerdown", 90, 50, 2);
    pointer(stage, "pointerup", 90, 50, 2);
    state.readonly = true;
    await nextTick();
    pointer(stage, "pointerdown", 90, 50);
    expect(create).toHaveBeenCalledTimes(3);
  });
  it("骨骼点预测显示白斜线，遮挡显示白色叉，可见及旧数据无标记", async () => {
    const { container, state } = mountEditable();
    state.results = [
      {
        ...state.results[0]!,
        shape: "skeleton",
        points: [
          { x: 20, y: 20 },
          { x: 30, y: 60 },
          { x: 50, y: 40 },
        ],
        skeleton: {
          labelId: "body",
          color: skeletonTemplate.color,
          points: skeletonTemplate.skeleton.points,
          edges: skeletonTemplate.skeleton.edges,
        },
        skeletonPointStates: { head: "predicted", wrist: "occluded" },
      },
    ];
    await nextTick();
    const markers = () => [...container.querySelectorAll(".asl-point")];
    expect(
      markers().map((node) => node.querySelectorAll("line").length),
    ).toEqual([1, 2, 0]);
    expect(
      container.querySelectorAll('.asl-point-state[stroke="#fff"]'),
    ).toHaveLength(2);
    // 取消选择及只读查看仍展示状态；恢复可见后移除旧标记。
    state.selectedResultId = "";
    state.readonly = true;
    await nextTick();
    expect(
      markers().map((node) => node.querySelectorAll("line").length),
    ).toEqual([1, 2, 0]);
    state.results[0]!.skeletonPointStates = {
      head: "visible",
      wrist: "predicted",
      shoulder: "occluded",
    };
    await nextTick();
    expect(
      markers().map((node) => node.querySelectorAll("line").length),
    ).toEqual([0, 1, 2]);
    state.results[0]!.skeletonPointStates = undefined;
    await nextTick();
    expect(container.querySelectorAll(".asl-point-state")).toHaveLength(0);
  });

  it("未选中骨骼可直接移动整体，选中后才可单点调整", async () => {
    const { container, state, stage, pointer, transform, select } =
      mountEditable();
    state.results = [
      {
        ...state.results[0],
        label: "人体",
        shape: "skeleton",
        x: 20,
        y: 20,
        width: 30,
        height: 40,
        points: [
          { x: 20, y: 20 },
          { x: 30, y: 60 },
          { x: 50, y: 40 },
        ],
        skeleton: {
          labelId: "body",
          color: "#662af5",
          points: skeletonTemplate.skeleton.points,
          edges: skeletonTemplate.skeleton.edges,
        },
      },
    ];
    state.selectedResultId = "";
    await nextTick();
    expect(container.querySelectorAll(".asl-point--editable")).toHaveLength(0);
    const target = container.querySelector(".ac-result")!;
    pointer(target, "pointerdown", 110, 70);
    pointer(stage, "pointermove", 130, 80);
    pointer(stage, "pointerup", 130, 80);
    await nextTick();
    expect(select).toHaveBeenCalledWith("result-1");
    expect(transform).toHaveBeenCalledTimes(1);
    expect(transform.mock.calls[0][1].points).toEqual([
      { x: 30, y: 30 },
      { x: 40, y: 70 },
      { x: 60, y: 50 },
    ]);
    transform.mockClear();
    expect(container.querySelectorAll(".asl-point--editable")).toHaveLength(3);
    expect(container.querySelectorAll(".ac-transform-handle")).toHaveLength(8);
    pointer(target, "pointerdown", 110, 70);
    pointer(stage, "pointermove", 130, 80);
    pointer(stage, "pointerup", 130, 80);
    expect(transform).toHaveBeenCalledTimes(1);
    expect(transform.mock.calls[0][1].points).toEqual([
      { x: 30, y: 30 },
      { x: 40, y: 70 },
      { x: 60, y: 50 },
    ]);
    const node = container.querySelector(".asl-point--editable")!;
    pointer(node, "pointerdown", 90, 50);
    pointer(stage, "pointermove", 100, 60);
    pointer(stage, "pointerup", 100, 60);
    expect(transform).toHaveBeenCalledTimes(2);
    expect(transform.mock.calls[1][1].points).toEqual([
      { x: 25, y: 30 },
      { x: 30, y: 60 },
      { x: 50, y: 40 },
    ]);
    state.readonly = true;
    await nextTick();
    expect(container.querySelectorAll(".asl-point--editable")).toHaveLength(0);
    expect(
      container.querySelector(".ac-transform-bounds--skeleton"),
    ).toBeNull();
  });

  it("骨骼拖边仅改变对应轴，节点拖出边界会夹紧，Esc取消当前编辑", async () => {
    const { container, state, stage, pointer, transform } = mountEditable();
    state.results = [
      {
        ...state.results[0],
        label: "人体",
        shape: "skeleton",
        x: 20,
        y: 20,
        width: 30,
        height: 40,
        points: [
          { x: 20, y: 20 },
          { x: 30, y: 60 },
          { x: 50, y: 40 },
        ],
        skeleton: {
          labelId: "body",
          color: "#662af5",
          points: skeletonTemplate.skeleton.points,
          edges: skeletonTemplate.skeleton.edges,
        },
      },
    ];
    await nextTick();
    const east = container.querySelector(
      ".ac-transform-handle--e.ac-transform-handle",
    )!;
    pointer(east, "pointerdown", 150, 70);
    pointer(stage, "pointermove", 180, 70);
    await nextTick();
    expect(transform).not.toHaveBeenCalled();
    pointer(stage, "pointerup", 180, 70);
    expect(transform).toHaveBeenCalledTimes(1);
    expect(transform.mock.calls[0][1]).toMatchObject({
      x: 20,
      y: 20,
      width: 45,
      height: 40,
    });
    pointer(
      container.querySelector(".asl-point--editable")!,
      "pointerdown",
      90,
      50,
    );
    pointer(stage, "pointerup", -300, 500);
    expect(transform.mock.calls[1][1].points[0]).toEqual({ x: 0, y: 100 });
    pointer(east, "pointerdown", 150, 70);
    pointer(stage, "pointermove", 180, 70);
    container
      .querySelector(".annotation-canvas")!
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    pointer(stage, "pointerup", 180, 70);
    expect(transform).toHaveBeenCalledTimes(2);
    state.selectedResultId = "";
    await nextTick();
    expect(container.querySelectorAll(".asl-point--editable")).toHaveLength(0);
  });

  it("逐点显示模板点名，只连接已确认端点，末点完成才创建一个对象", async () => {
    vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([
      skeletonTemplate,
    ]);
    const { container, state, stage, pointer, create } = mountEditable();
    state.tool = "skeleton-point";
    await nextTick();
    await vi.waitFor(() =>
      expect(
        container.querySelector(".ant-select-selection-item")?.textContent,
      ).toContain("人体"),
    );
    pointer(stage, "pointermove", 90, 50);
    await nextTick();
    expect(
      container.querySelector(".ac-skeleton-cursor")?.textContent,
    ).toContain("头");
    pointer(stage, "pointerdown", 90, 50);
    await nextTick();
    expect(
      container.querySelector(".ac-skeleton-cursor")?.textContent,
    ).toContain("腕");
    expect(container.querySelectorAll(".asl-point")).toHaveLength(1);
    expect(container.querySelectorAll(".asl-lines line")).toHaveLength(0);
    pointer(stage, "pointerdown", 110, 90);
    await nextTick();
    expect(
      container.querySelector(".ac-skeleton-cursor")?.textContent,
    ).toContain("肩");
    expect(container.querySelectorAll(".asl-lines line")).toHaveLength(1);
    expect(create).not.toHaveBeenCalled();
    pointer(stage, "pointerdown", 150, 70);
    await nextTick();
    expect(create).toHaveBeenCalledTimes(1);
    const created = create.mock.calls[0][0];
    expect(created).toMatchObject({
      label: "人体",
      shape: "skeleton",
      points: [
        { x: 20, y: 20 },
        { x: 30, y: 60 },
        { x: 50, y: 40 },
      ],
      skeleton: { labelId: "body", edges: skeletonTemplate.skeleton.edges },
    });
    expect(
      container.querySelector(".ac-skeleton-cursor")?.textContent,
    ).toContain("头");
    state.results = [{ ...created, id: "skeleton-1", order: 1 }];
    await nextTick();
    expect(container.querySelectorAll(".asl-point")).toHaveLength(3);
    expect(
      [...container.querySelectorAll(".asl-lines line")].map((line) =>
        line.getAttribute("stroke"),
      ),
    ).toEqual(["#aaff00", "#ffaa00", "#ff00aa"]);
  });

  it("整体拖框映射模板布局，绘制限制在图像内，切帧和Esc取消草稿", async () => {
    vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([
      skeletonTemplate,
    ]);
    const { container, state, stage, pointer, create } = mountEditable();
    state.tool = "skeleton-point";
    await nextTick();
    await vi.waitFor(() =>
      expect(
        container.querySelector(".ant-select-selection-item")?.textContent,
      ).toContain("人体"),
    );
    const whole = container.querySelector<HTMLInputElement>(
      'input[value="whole"]',
    )!;
    whole.click();
    await nextTick();
    pointer(stage, "pointerdown", 90, 50);
    pointer(stage, "pointermove", 450, 250);
    await nextTick();
    expect(container.querySelectorAll(".asl-point")).toHaveLength(3);
    expect(container.querySelectorAll(".asl-lines line")).toHaveLength(3);
    expect(create).not.toHaveBeenCalled();
    pointer(stage, "pointerup", 450, 250);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].points).toEqual([
      { x: 60, y: 20 },
      { x: 20, y: 100 },
      { x: 100, y: 60 },
    ]);
    // 重新打开面板再切回逐点模式。
    vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([
      skeletonTemplate,
    ]);
    state.tool = "rectangle";
    await nextTick();
    state.tool = "skeleton-point";
    await nextTick();
    await vi.waitFor(() =>
      expect(
        container.querySelector(".ant-select-selection-item")?.textContent,
      ).toContain("人体"),
    );
    container
      .querySelector<HTMLInputElement>('input[value="point-by-point"]')!
      .click();
    await nextTick();
    pointer(stage, "pointerdown", 90, 50);
    await nextTick();
    expect(container.querySelectorAll(".asl-point")).toHaveLength(1);
    state.frame = 2;
    await nextTick();
    expect(container.querySelectorAll(".asl-point")).toHaveLength(0);
    pointer(stage, "pointerdown", 90, 50);
    await nextTick();
    container
      .querySelector(".annotation-canvas")!
      .dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    await nextTick();
    expect(container.querySelectorAll(".asl-point")).toHaveLength(0);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each(["rectangle", "cuboid"] as const)(
    "整体骨骼完成后切换%s，拖框不出现额外骨骼，切回后仍可绘制",
    async (tool) => {
      vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([
        skeletonTemplate,
      ]);
      const { container, state, stage, pointer, create } = mountEditable();
      state.tool = "skeleton-point";
      await nextTick();
      await vi.waitFor(() =>
        expect(container.querySelector('input[value="whole"]')).not.toBeNull(),
      );
      container
        .querySelector<HTMLInputElement>('input[value="whole"]')!
        .click();
      await nextTick();
      pointer(stage, "pointerdown", 90, 50);
      pointer(stage, "pointerup", 150, 100);
      expect(create).toHaveBeenCalledTimes(1);
      state.results = [
        { ...create.mock.calls[0][0], id: "skeleton-1", order: 1 },
      ];
      state.tool = tool;
      await nextTick();
      // 已完成的骨骼继续展示；新矩形草稿不得额外生成模板节点和连边。
      const expectOnlyCompletedSkeleton = () => {
        expect(container.querySelectorAll(".asl-point")).toHaveLength(3);
        expect(container.querySelectorAll(".asl-lines line")).toHaveLength(3);
      };
      pointer(stage, "pointerdown", 70, 40);
      pointer(stage, "pointermove", 110, 70);
      await nextTick();
      expectOnlyCompletedSkeleton();
      pointer(stage, "pointerup", 110, 70);
      if (tool === "cuboid") {
        // 立体框第二面仍复用矩形拖拽，但不应复用骨骼的整体预览。
        pointer(stage, "pointerdown", 150, 50);
        pointer(stage, "pointermove", 210, 110);
        await nextTick();
        expectOnlyCompletedSkeleton();
        pointer(stage, "pointerup", 210, 110);
      }
      await nextTick();
      expect(create).toHaveBeenCalledTimes(2);
      const created = create.mock.calls[1][0];
      expect(created.skeleton).toBeUndefined();
      if (tool === "cuboid") expect(created.shape).toBe("cuboid");
      else expect(created.shape ?? "rectangle").toBe("rectangle");
      // 工具配置保留，切回后整体骨骼预览和提交应继续生效。
      vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([
        skeletonTemplate,
      ]);
      state.tool = "skeleton-point";
      await nextTick();
      await vi.waitFor(() =>
        expect(
          container.querySelector(".ant-select-selection-item")?.textContent,
        ).toContain("人体"),
      );
      pointer(stage, "pointerdown", 90, 50);
      pointer(stage, "pointermove", 150, 100);
      await nextTick();
      expect(container.querySelectorAll(".asl-point")).toHaveLength(6);
      pointer(stage, "pointerup", 150, 100);
      expect(create).toHaveBeenCalledTimes(3);
      expect(create.mock.calls[2][0].shape).toBe("skeleton");
    },
  );

  it("骨骼点复用工具面板并显示模板色和绘制方式，空模板不可绘制", async () => {
    vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([
      { id: "body", label: "人体", color: "#662af5" },
    ]);
    const { container, state, stage, pointer, create } = mountEditable();
    state.tool = "skeleton-point";
    await nextTick();
    await vi.waitFor(() =>
      expect(
        container.querySelector(".ant-select-selection-item")?.textContent,
      ).toContain("人体"),
    );
    const panel = container.querySelector('[aria-label="创建骨骼点"]')!;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain("逐点绘制");
    expect(panel.textContent).toContain("整体绘制");
    expect(
      panel.querySelector<HTMLElement>(".atp-dot")?.style.backgroundColor,
    ).toBe("rgb(102, 42, 245)");
    pointer(stage, "pointerdown", 90, 50);
    pointer(stage, "pointerup", 130, 80);
    expect(create).not.toHaveBeenCalled();
    await nextTick();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([
      { id: "face", label: "面部", color: "#1677ff" },
    ]);
    state.tool = "rectangle";
    await nextTick();
    state.tool = "skeleton-point";
    await nextTick();
    await vi.waitFor(() =>
      expect(
        container.querySelector(".ant-select-selection-item")?.textContent,
      ).toContain("面部"),
    );
    state.readonly = true;
    await nextTick();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it("骨骼模板空态及失败不回退默认车辆标签", async () => {
    vi.mocked(getImageAnnotationSkeletonLabels).mockResolvedValueOnce([]);
    const { container, state } = mountEditable();
    state.tool = "skeleton-point";
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelector('[role="status"]')?.textContent).toContain(
        "暂无骨骼点标签",
      ),
    );
    expect(container.querySelector(".ant-select-disabled")).not.toBeNull();
    vi.mocked(getImageAnnotationSkeletonLabels).mockRejectedValueOnce(
      new Error("模板读取失败"),
    );
    state.tool = "rectangle";
    await nextTick();
    state.tool = "skeleton-point";
    await nextTick();
    await vi.waitFor(() =>
      expect(container.querySelector('[role="status"]')?.textContent).toContain(
        "模板读取失败",
      ),
    );
    expect(
      container
        .querySelector(".ant-select-selection-item")
        ?.textContent?.trim() ?? "",
    ).toBe("");
  });

  it("医疗选择工具左键平移，右键上拖放大下拖缩小且不修改对象", async () => {
    const {
      container,
      stage,
      viewport,
      state,
      pointer,
      transform,
      create,
      select,
    } = mountEditable();
    state.medicalNavigation = true;
    state.wheelNavigation = true;
    await nextTick();
    pointer(stage, "pointerdown", 90, 50);
    pointer(stage, "pointermove", 110, 60);
    pointer(stage, "pointerup", 110, 60);
    await nextTick();
    expect(viewport.style.transform).toBe("translate(20px, 10px) scale(1)");
    // 右键从对象上开始必须捕获为视图手势，不触发选择和对象拖动。
    pointer(container.querySelector(".ac-result")!, "pointerdown", 90, 100, 2);
    pointer(stage, "pointermove", 140, 0, 2);
    await nextTick();
    const enlarged = viewport.style.transform;
    expect(enlarged).toContain("translate(20px, 10px)");
    expect(Number(enlarged.match(/scale\(([^)]+)\)/)?.[1])).toBeGreaterThan(1);
    pointer(stage, "pointerup", 140, 0, 2);
    pointer(stage, "pointermove", 150, 150);
    await nextTick();
    expect(viewport.style.transform).toBe(enlarged);
    pointer(stage, "pointerdown", 90, 0, 2);
    pointer(stage, "pointermove", 140, 100, 2);
    pointer(stage, "pointerup", 140, 100, 2);
    await nextTick();
    expect(viewport.style.transform).toBe("translate(20px, 10px) scale(1)");
    expect(transform).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
  });

  it("医疗右键缩放限制范围，水平不缩放，取消和切工具后结束手势", async () => {
    const { stage, viewport, state, pointer } = mountEditable();
    state.medicalNavigation = true;
    await nextTick();
    pointer(stage, "pointerdown", 90, 50, 2);
    pointer(stage, "pointermove", 190, 50, 2);
    await nextTick();
    expect(viewport.style.transform).toBe("translate(0px, 0px) scale(1)");
    pointer(stage, "pointermove", 90, -99999, 2);
    await nextTick();
    expect(viewport.style.transform).toBe("translate(0px, 0px) scale(40)");
    pointer(stage, "pointermove", 90, 99999, 2);
    await nextTick();
    expect(viewport.style.transform).toBe("translate(0px, 0px) scale(0.1)");
    for (const end of [
      "pointercancel",
      "lostpointercapture",
      "tool",
      "frame",
    ]) {
      pointer(stage, "pointerdown", 90, 50, 2);
      if (end === "tool") state.tool = "rectangle";
      else if (end === "frame") state.frame++;
      else pointer(stage, end);
      await nextTick();
      pointer(stage, "pointermove", 90, -100, 2);
      await nextTick();
      expect(viewport.style.transform).toBe("translate(0px, 0px) scale(0.1)");
      state.tool = "move";
      await nextTick();
    }
  });

  it.each([false, true])(
    "审核只读=%s 时辅助线跟随鼠标，开关和移出不修改对象",
    async (readonly) => {
      const { container, stage, state, pointer, create, transform, select } =
        mountEditable();
      state.readonly = readonly;
      vi.spyOn(stage, "getBoundingClientRect").mockReturnValue({
        left: 50,
        top: 30,
      } as DOMRect);
      Object.defineProperties(stage, {
        clientWidth: { value: 200 },
        clientHeight: { value: 100 },
      });
      const initial = state.results.map((result) => ({ ...result }));
      pointer(stage, "pointermove", 90, 50);
      await nextTick();
      expect(container.querySelector(".ac-measurement")).toBeNull();
      state.showMeasurement = true;
      await nextTick();
      const crosshair = () =>
        container.querySelector<HTMLElement>(".ac-measurement");
      expect(crosshair()?.style.getPropertyValue("--ac-measurement-x")).toBe(
        "40px",
      );
      expect(crosshair()?.style.getPropertyValue("--ac-measurement-y")).toBe(
        "20px",
      );
      pointer(stage, "pointermove", 160, 100);
      await nextTick();
      expect(crosshair()?.style.getPropertyValue("--ac-measurement-x")).toBe(
        "110px",
      );
      expect(crosshair()?.style.getPropertyValue("--ac-measurement-y")).toBe(
        "70px",
      );
      pointer(stage, "pointerleave", 280, 140);
      await nextTick();
      expect(crosshair()).toBeNull();
      pointer(stage, "pointerenter", 90, 50);
      await nextTick();
      expect(crosshair()).not.toBeNull();
      state.showMeasurement = false;
      await nextTick();
      expect(crosshair()).toBeNull();
      state.showMeasurement = true;
      for (const flag of ["loading", "loadFailed"] as const) {
        state[flag] = true;
        await nextTick();
        pointer(stage, "pointermove", 90, 50);
        await nextTick();
        expect(crosshair()).toBeNull();
        state[flag] = false;
        await nextTick();
      }
      pointer(stage, "pointermove", 280, 140);
      await nextTick();
      expect(crosshair()).toBeNull();
      expect(state.results).toEqual(initial);
      expect(create).not.toHaveBeenCalled();
      expect(transform).not.toHaveBeenCalled();
      expect(select).not.toHaveBeenCalled();
    },
  );

  it("Mask 画刷及橡皮擦光标与笔刷像素同步，缩放不放大，魔棒和审核不显示", async () => {
    const { container, stage, viewport, state, pointer, create, transform } =
      mountEditable();
    state.tool = "mask";
    await nextTick();
    const cursor = () =>
      container.querySelector<HTMLElement>(".ac-mask-cursor");
    pointer(stage, "pointermove", 90, 50);
    await nextTick();
    expect(cursor()?.style.width).toBe("12px");
    expect(cursor()?.style.height).toBe("12px");
    expect(cursor()?.style.left).toBe("90px");
    expect(cursor()?.style.top).toBe("50px");

    container.querySelector<HTMLInputElement>('input[value="eraser"]')!.click();
    await nextTick();
    expect(cursor()?.style.width).toBe("12px");
    // 通过真实滑块键盘交互修改配置，光标无需移动即可更新直径。
    container.querySelector('[role="slider"]')!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowRight",
        keyCode: 39,
        bubbles: true,
      }),
    );
    await nextTick();
    expect(cursor()?.style.width).toBe("13px");
    expect(cursor()?.style.height).toBe("13px");
    stage.dispatchEvent(new WheelEvent("wheel", { deltaY: -100 }));
    await nextTick();
    expect(viewport.style.transform).toContain("scale(1.1)");
    expect(cursor()?.style.width).toBe("13px");

    container.querySelector<HTMLInputElement>('input[value="wand"]')!.click();
    await nextTick();
    expect(cursor()).toBeNull();
    container.querySelector<HTMLInputElement>('input[value="brush"]')!.click();
    await nextTick();
    expect(cursor()?.style.width).toBe("13px");
    state.readonly = true;
    await nextTick();
    expect(cursor()).toBeNull();
    expect(create).not.toHaveBeenCalled();
    expect(transform).not.toHaveBeenCalled();
  });

  it("Mask 圆形光标离开图像、平移、切帧和加载时隐藏", async () => {
    const { container, stage, viewport, state, pointer } = mountEditable();
    state.tool = "mask";
    await nextTick();
    const cursor = () => container.querySelector(".ac-mask-cursor");
    pointer(stage, "pointerenter", 90, 50);
    await nextTick();
    expect(cursor()).not.toBeNull();
    pointer(stage, "pointermove", 260, 50);
    await nextTick();
    expect(cursor()).toBeNull();
    pointer(stage, "pointermove", 90, 50);
    await nextTick();
    pointer(stage, "pointerdown", 90, 50, 2);
    await nextTick();
    expect(cursor()).toBeNull();
    pointer(stage, "pointerup", 90, 50, 2);
    await nextTick();
    expect(cursor()).not.toBeNull();
    pointer(stage, "pointerleave", 90, 50);
    await nextTick();
    expect(cursor()).toBeNull();
    pointer(stage, "pointerenter", 90, 50);
    await nextTick();
    state.frame = 2;
    await nextTick();
    expect(cursor()).toBeNull();
    pointer(stage, "pointermove", 90, 50);
    await nextTick();
    state.loading = true;
    await nextTick();
    expect(cursor()).toBeNull();
    state.loading = false;
    await nextTick();
    expect(cursor()).toBeNull();
    // 加载会重建底图元素，恢复新元素在浏览器中的实际布局范围。
    vi.spyOn(
      container.querySelector<HTMLElement>(".ac-image-viewport")!,
      "getBoundingClientRect",
    ).mockReturnValue(viewport.getBoundingClientRect());
    pointer(stage, "pointermove", 90, 50);
    await nextTick();
    expect(cursor()).not.toBeNull();
    state.tool = "move";
    await nextTick();
    expect(cursor()).toBeNull();
  });

  it.each(["rectangle", "polygon"] as const)(
    "%s 标签展示对象名称，重命名后同步更新，隐藏文字保留图形与选择",
    async (shape) => {
      const { container, state, pointer, select } = mountEditable();
      state.results[0] = {
        ...state.results[0]!,
        shape,
        points:
          shape === "polygon"
            ? [
                { x: 10, y: 10 },
                { x: 30, y: 10 },
                { x: 20, y: 30 },
              ]
            : undefined,
      };
      await nextTick();
      expect(container.querySelector(".ac-result-label")?.textContent).toBe(
        "车辆-车辆1",
      );
      state.results[0]!.labelName = "自定义对象";
      await nextTick();
      expect(container.querySelector(".ac-result-label")?.textContent).toBe(
        "车辆-自定义对象",
      );
      const geometry = container
        .querySelector(".ac-result")!
        .getAttribute("style");
      state.showLabels = false;
      await nextTick();
      expect(container.querySelector(".ac-result-label")).toBeNull();
      expect(container.querySelector(".ac-result")!.getAttribute("style")).toBe(
        geometry,
      );
      pointer(container.querySelector(".ac-result")!, "pointerdown");
      expect(select).toHaveBeenCalledWith("result-1");
      state.showLabels = true;
      await nextTick();
      expect(container.querySelector(".ac-result-label")?.textContent).toBe(
        "车辆-自定义对象",
      );
    },
  );

  it.each([false, true])(
    "双击画布保留缩放和平移，自适应按钮复位（审核=%s）",
    async (readonly) => {
      const {
        container,
        viewport,
        stage,
        state,
        pointer,
        create,
        transform,
        select,
      } = mountEditable();
      state.readonly = readonly;
      state.showViewControls = true;
      await nextTick();
      const initialResults = JSON.parse(JSON.stringify(state.results));
      for (const deltaY of [-700, 300]) {
        stage.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY }));
        pointer(stage, "pointerdown", 90, 50, 2);
        pointer(stage, "pointermove", 140, 80, 2);
        pointer(stage, "pointerup", 140, 80, 2);
        await nextTick();
        const adjustedTransform = viewport.style.transform;
        expect(adjustedTransform).not.toBe("translate(0px, 0px) scale(1)");
        for (const button of [0, 2]) {
          stage.dispatchEvent(
            new MouseEvent("dblclick", { bubbles: true, button }),
          );
          await nextTick();
          expect(viewport.style.transform).toBe(adjustedTransform);
        }
        container
          .querySelector<HTMLButtonElement>('button[aria-label="自适应画布"]')!
          .click();
        await nextTick();
        expect(viewport.style.transform).toBe("translate(0px, 0px) scale(1)");
        expect(state.selectedResultId).toBe("result-1");
        expect(state.results).toEqual(initialResults);
      }
      expect(create).not.toHaveBeenCalled();
      expect(transform).not.toHaveBeenCalled();
      expect(select).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    "双击边缘插点，双击控制点删除并保留最少点数（轮廓选择=%s）",
    async (outlineSelection) => {
      const { container, stage, state, viewport, transform, pointer } =
        mountEditable(outlineSelection ? LANE_LINE_LABELS : undefined);
      state.outlineSelection = outlineSelection;
      const points = [
        { x: 10, y: 10 },
        { x: 50, y: 10 },
        { x: 50, y: 50 },
      ];
      state.results[0] = { ...state.results[0]!, shape: "line", points };
      await nextTick();
      vi.mocked(viewport.getBoundingClientRect).mockReturnValue(
        new DOMRect(-50, -20, 400, 200),
      );

      pointer(stage, "dblclick", 70, 51);
      pointer(stage, "dblclick", 70, 41, 2);
      expect(transform).not.toHaveBeenCalled();
      pointer(stage, "dblclick", 70, 1);
      expect(transform).toHaveBeenCalledExactlyOnceWith(
        "result-1",
        expect.objectContaining({
          points: [points[0], { x: 30, y: 10 }, points[1], points[2]],
        }),
      );
      expect(state.results[0]!.points).toEqual(points);

      const vertex = (index: number) =>
        container.querySelectorAll(".ac-polygon-vertex")[index]!;
      pointer(vertex(1), "dblclick", 150, 0);
      const remaining = [points[0]!, points[2]!];
      expect(transform).toHaveBeenLastCalledWith(
        "result-1",
        expect.objectContaining({ points: remaining }),
      );
      state.results[0]!.points = remaining;
      await nextTick();
      pointer(vertex(0), "dblclick", -10, 0);
      expect(transform).toHaveBeenCalledTimes(2);

      state.results[0] = { ...state.results[0]!, shape: "polygon", points };
      await nextTick();
      pointer(stage, "dblclick", 70, 40);
      expect(transform).toHaveBeenLastCalledWith(
        "result-1",
        expect.objectContaining({ points: [...points, { x: 30, y: 30 }] }),
      );
      pointer(vertex(1), "dblclick", 150, 0);
      expect(transform).toHaveBeenCalledTimes(3);
      state.results[0]!.points = [...points, { x: 30, y: 30 }];
      await nextTick();
      pointer(vertex(3), "dblclick", 70, 40);
      expect(transform).toHaveBeenLastCalledWith(
        "result-1",
        expect.objectContaining({ points }),
      );

      state.readonly = true;
      await nextTick();
      pointer(stage, "dblclick", 70, 0);
      expect(transform).toHaveBeenCalledTimes(4);
    },
  );

  it("车道线折线沿路径分布方向箭头，转弯后沿下一段指向", async () => {
    const { container, state, viewport, stage } =
      mountEditable(LANE_LINE_LABELS);
    vi.mocked(viewport.getBoundingClientRect).mockReturnValue(
      new DOMRect(50, 30, 1400, 700),
    );
    state.outlineSelection = true;
    state.results[0] = {
      ...state.results[0]!,
      shape: "line",
      points: [
        { x: 10, y: 10 },
        { x: 50, y: 10 },
        { x: 50, y: 90 },
      ],
    };
    await nextTick();

    const arrowPoints = () =>
      [...container.querySelectorAll(".ac-polyline-arrow")].map((arrow) =>
        arrow
          .getAttribute("points")!
          .split(" ")
          .map((point) => point.split(",").map(Number)),
      );
    const arrows = arrowPoints();
    expect(arrows).toHaveLength(5);
    expect(arrows[0]![1]).toEqual([18, 10]);
    expect(arrows[0]![0]![0]).toBeLessThan(18);
    expect(arrows[4]![1]).toEqual([50, 74]);
    expect(arrows[4]![0]![1]).toBeLessThan(74);

    state.results[0]!.points = [
      { x: 10, y: 20 },
      { x: 70, y: 80 },
    ];
    stage.dispatchEvent(
      new WheelEvent("wheel", { bubbles: true, deltaY: -500 }),
    );
    await nextTick();
    const diagonalArrows = arrowPoints();
    expect(diagonalArrows.length).toBeGreaterThan(1);
    for (const [wing, tip] of diagonalArrows) {
      expect(tip![1]! - tip![0]!).toBeCloseTo(10);
      expect(wing![0]!).toBeLessThan(tip![0]!);
    }

    state.results[0]!.label = "Wall(墙)";
    await nextTick();
    expect(container.querySelector(".ac-polyline-arrow")).toBeNull();
  });

  it("Shift 左键反转车道线折线并保留位置，直线及只读对象不反转", async () => {
    const { container, state, transform, select } =
      mountEditable(LANE_LINE_LABELS);
    state.outlineSelection = true;
    state.selectedResultId = "";
    const points = [
      { x: 10, y: 10 },
      { x: 30, y: 15 },
      { x: 20, y: 30 },
    ];
    state.results[0] = { ...state.results[0]!, shape: "line", points };
    await nextTick();
    const shiftClick = () =>
      container
        .querySelector(".ac-outline-hit")!
        .dispatchEvent(
          new MouseEvent("pointerdown", { bubbles: true, shiftKey: true }),
        );
    shiftClick();
    expect(select).toHaveBeenCalledWith("result-1");
    expect(transform).toHaveBeenCalledExactlyOnceWith("result-1", {
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      points: [...points].reverse(),
    });
    expect(state.results[0]!.points).toEqual(points);

    state.readonly = true;
    await nextTick();
    shiftClick();
    state.readonly = false;
    state.results[0]!.label = "Wall(墙)";
    await nextTick();
    shiftClick();
    expect(transform).toHaveBeenCalledTimes(1);
  });

  it("Alt 左键分割折线，选中时显示红点，Alt 右键平移", async () => {
    const { container, state, stage, transform } =
      mountEditable(LANE_LINE_LABELS);
    state.outlineSelection = true;
    const result = {
      ...state.results[0]!,
      shape: "line" as const,
      points: [
        { x: 10, y: 10 },
        { x: 20, y: 15 },
        { x: 30, y: 30 },
      ],
      choiceAttributes: { color: "黄色" },
    };
    state.results[0] = result;
    await nextTick();
    const pressVertex = (index: number, button = 0) =>
      container.querySelector(`[data-vertex-index="${index}"]`)!.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          button,
          altKey: true,
        }),
      );
    pressVertex(0);
    pressVertex(2);
    pressVertex(1, 2);
    expect(stage.setPointerCapture).toHaveBeenCalledOnce();
    stage.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, button: 2 }),
    );
    expect(transform).not.toHaveBeenCalled();
    pressVertex(1);
    const subLines = [
      { endIndex: 1, choiceAttributes: { color: "黄色" } },
      { endIndex: 2, choiceAttributes: { color: "黄色" } },
    ];
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      result.id,
      expect.objectContaining({ subLines }),
    );
    state.results[0] = { ...result, subLines };
    await nextTick();
    expect(
      container.querySelector('[data-vertex-index="1"]')?.getAttribute("fill"),
    ).toBe("#ff4d4f");
    expect(
      container.querySelector('[data-vertex-index="0"]')?.getAttribute("fill"),
    ).toBe("#fff");
    state.selectedResultId = "";
    await nextTick();
    expect(container.querySelector(".ac-sub-line-marker")).toBeNull();
    expect(container.querySelector('[data-vertex-index="1"]')).toBeNull();
    state.readonly = true;
    state.selectedResultId = result.id;
    await nextTick();
    expect(
      container.querySelector(".ac-sub-line-marker")?.getAttribute("fill"),
    ).toBe("#ff4d4f");
  });

  it("双边完整创建根据两条不同的折线自动生成中心线", async () => {
    const { container, state, pointer, create, select } =
      mountEditable(LANE_LINE_LABELS);
    const first = {
      ...state.results[0]!,
      label: "Lane(车道线)",
      shape: "line" as const,
      points: [
        { x: 10, y: 20 },
        { x: 50, y: 20 },
      ],
    };
    state.results = [
      first,
      {
        ...first,
        id: "result-2",
        points: [
          { x: 50, y: 40 },
          { x: 20, y: 40 },
          { x: 10, y: 40 },
        ],
      },
      { ...first, id: "result-3", label: "Wall(墙)" },
    ];
    state.outlineSelection = true;
    state.tool = "derived-object";
    await nextTick();
    const status = container.querySelector(".ac-center-line-prompt")!;
    expect(status.textContent).toContain("请选择第一条边界线");
    const boundaries = container.querySelectorAll(".ac-outline-hit");
    expect(boundaries).toHaveLength(2);
    pointer(boundaries[0]!, "pointerdown");
    await nextTick();
    expect(status.textContent).toContain("请选择第二条边界线");
    pointer(boundaries[0]!, "pointerdown");
    expect(create).not.toHaveBeenCalled();
    pointer(boundaries[1]!, "pointerdown");
    expect(select).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        label: "中心线",
        shape: "line",
        points: [
          { x: 10, y: 30 },
          { x: 20, y: 30 },
          { x: 50, y: 30 },
        ],
      }),
    );
  });

  it("车道线直线双击后仍保留两个端点", async () => {
    const { stage, state, transform, pointer } =
      mountEditable(LANE_LINE_LABELS);
    state.results[0] = {
      ...state.results[0]!,
      shape: "line",
      label: "Wall(墙)",
      points: [
        { x: 10, y: 10 },
        { x: 50, y: 10 },
      ],
    };
    await nextTick();
    pointer(stage, "dblclick", 110, 40);
    expect(transform).not.toHaveBeenCalled();
  });

  it.each(["move", "rectangle", "polygon", null] as const)(
    "%s 工具下右键平移图片，释放后停止且不创建或编辑对象",
    async (tool) => {
      const { viewport, stage, state, pointer, create, transform, select } =
        mountEditable();
      state.tool = tool;
      await nextTick();
      pointer(stage, "pointerdown", 90, 50, 2);
      pointer(stage, "pointermove", 120, 70, 2);
      await nextTick();
      expect(viewport.style.transform).toBe("translate(30px, 20px) scale(1)");
      expect(stage.classList.contains("ac-stage--panning")).toBe(true);
      pointer(stage, "pointerup", 120, 70, 2);
      pointer(stage, "pointermove", 200, 100);
      await nextTick();
      expect(viewport.style.transform).toBe("translate(30px, 20px) scale(1)");
      expect(stage.classList.contains("ac-stage--panning")).toBe(false);
      expect(create).not.toHaveBeenCalled();
      expect(transform).not.toHaveBeenCalled();
      expect(select).not.toHaveBeenCalled();
    },
  );

  it("右键从对象、矩形控制点或多边形顶点开始也只平移，审核模式仍可用", async () => {
    const { container, viewport, stage, state, pointer, transform, select } =
      mountEditable();
    const targets = [
      ".ac-result",
      ".ac-transform-handle",
      ".ac-polygon-vertex",
    ];
    for (const [index, selector] of targets.entries()) {
      if (selector === ".ac-polygon-vertex") {
        state.results[0] = {
          ...state.results[0]!,
          shape: "polygon",
          points: [
            { x: 10, y: 10 },
            { x: 30, y: 10 },
            { x: 20, y: 30 },
          ],
        };
      }
      await nextTick();
      pointer(container.querySelector(selector)!, "pointerdown", 90, 50, 2);
      pointer(stage, "pointermove", 100, 60, 2);
      pointer(stage, "pointerup", 100, 60, 2);
      await nextTick();
      expect(viewport.style.transform).toBe(
        `translate(${(index + 1) * 10}px, ${(index + 1) * 10}px) scale(1)`,
      );
    }
    state.readonly = true;
    await nextTick();
    pointer(container.querySelector(".ac-result")!, "pointerdown", 90, 50, 2);
    pointer(stage, "pointermove", 100, 60, 2);
    pointer(stage, "pointerup", 100, 60, 2);
    await nextTick();
    expect(viewport.style.transform).toBe("translate(40px, 40px) scale(1)");
    expect(select).not.toHaveBeenCalled();
    expect(transform).not.toHaveBeenCalled();
  });

  it("右键平移和取消保留多边形顶点，捕获丢失或取消后不再跟随鼠标", async () => {
    const { container, viewport, stage, state, pointer, create } =
      mountEditable();
    state.tool = "polygon";
    await nextTick();
    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointerup", 70, 40);
    for (const cancel of ["pointerup", "pointercancel", "lostpointercapture"]) {
      pointer(stage, "pointerdown", 90, 50, 2);
      pointer(stage, "pointermove", 100, 60, 2);
      pointer(stage, cancel, 100, 60, 2);
      await nextTick();
      const offset = viewport.style.transform;
      pointer(stage, "pointermove", 200, 100);
      await nextTick();
      expect(viewport.style.transform).toBe(offset);
      expect(stage.classList.contains("ac-stage--panning")).toBe(false);
      expect(
        container.querySelectorAll(".ac-polygon-vertex--draft"),
      ).toHaveLength(1);
    }
    expect(create).not.toHaveBeenCalled();
  });

  it("画布阻止浏览器右键菜单，外部菜单及加载期间保持边界", async () => {
    const { container, stage, state, pointer, viewport } = mountEditable();
    const menu = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    container.querySelector(".ac-result")!.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    const outside = new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
    });
    container.dispatchEvent(outside);
    expect(outside.defaultPrevented).toBe(false);
    for (const mode of ["loading", "loadFailed"] as const) {
      state.loading = mode === "loading";
      state.loadFailed = mode === "loadFailed";
      await nextTick();
      pointer(stage, "pointerdown", 90, 50, 2);
      pointer(stage, "pointermove", 120, 70, 2);
      pointer(stage, "pointerup", 120, 70, 2);
      await nextTick();
      expect(viewport.style.transform).toBe("translate(0px, 0px) scale(1)");
    }
  });

  it("绘制工具显示中文配置，未开放方式禁用，开始绘制和切到移动后收起", async () => {
    const { container, stage, state, pointer, create } = mountEditable();
    state.tool = "rectangle";
    await nextTick();
    const panel = container.querySelector('[role="dialog"]')!;
    expect(panel.getAttribute("aria-label")).toBe("创建矩形");
    expect(panel.textContent).toContain("选择标签");
    expect(
      panel.querySelector<HTMLInputElement>('input[value="two-points"]')
        ?.checked,
    ).toBe(true);
    expect(
      panel.querySelector<HTMLInputElement>('input[value="four-points"]')
        ?.disabled,
    ).toBe(true);
    expect(
      panel.querySelector<HTMLInputElement>('input[value="auto-edge"]')
        ?.disabled,
    ).toBe(true);
    pointer(stage, "pointerdown", 90, 50);
    pointer(stage, "pointerup", 130, 80);
    await nextTick();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(create).toHaveBeenCalledOnce();
    state.tool = "polygon";
    await nextTick();
    expect(
      container.querySelector('[role="dialog"]')?.getAttribute("aria-label"),
    ).toBe("创建多边形");
    state.tool = "move";
    await nextTick();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it("Esc 关闭工具配置且不传播到对象快捷键，审核时不显示配置", async () => {
    const { container, state } = mountEditable();
    state.tool = "rectangle";
    await nextTick();
    const listener = vi.fn();
    document.addEventListener("keydown", listener);
    try {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
      await nextTick();
      expect(container.querySelector('[role="dialog"]')).toBeNull();
      expect(listener).not.toHaveBeenCalled();
      state.tool = "polygon";
      state.readonly = true;
      await nextTick();
      expect(container.querySelector('[role="dialog"]')).toBeNull();
    } finally {
      document.removeEventListener("keydown", listener);
    }
  });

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

  it("立体框分别拖出两个不同大小矩形，反向绘制后按对应四角连接且只创建一个对象", async () => {
    const { container, stage, state, pointer, create, transform } =
      mountEditable();
    state.tool = "cuboid";
    await nextTick();
    const panel = container.querySelector('[role="dialog"]')!;
    expect(panel.getAttribute("aria-label")).toBe("创建立体框");
    expect(panel.textContent).toContain("选择标签");
    expect(panel.textContent).not.toContain("绘制方式");
    pointer(stage, "pointerdown", 70, 40);
    pointer(stage, "pointerup", 110, 70);
    await nextTick();
    expect(create).not.toHaveBeenCalled();
    expect(container.querySelectorAll(".ac-geometry--draft rect")).toHaveLength(
      1,
    );
    // 第二面可反向拖拽，也可以从已有对象的范围开始绘制。
    pointer(container.querySelector(".ac-result")!, "pointerdown", 210, 110);
    pointer(stage, "pointermove", 150, 50);
    await nextTick();
    const draftEdges = container.querySelectorAll(".ac-geometry--draft line");
    expect(draftEdges).toHaveLength(4);
    expect(draftEdges[0].getAttribute("x2")).toBe("50");
    expect(draftEdges[2].getAttribute("y2")).toBe("80");
    expect(create).not.toHaveBeenCalled();
    pointer(stage, "pointerup", 150, 50);
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        shape: "cuboid",
        label: "小轿车",
        x: 10,
        y: 10,
        width: 70,
        height: 70,
        points: [
          { x: 10, y: 10 },
          { x: 30, y: 10 },
          { x: 30, y: 40 },
          { x: 10, y: 40 },
          { x: 50, y: 20 },
          { x: 80, y: 20 },
          { x: 80, y: 80 },
          { x: 50, y: 80 },
        ],
      }),
    );
    const created = create.mock.calls[0][0];
    state.results = [{ ...created, id: "cuboid-1", order: 1 }];
    state.tool = "move";
    await nextTick();
    const faces = container.querySelectorAll(".ac-geometry--cuboid polygon");
    expect(faces).toHaveLength(6);
    expect(faces[0].getAttribute("points")).toBe("10,10 30,10 30,40 10,40");
    expect(faces[1].getAttribute("points")).toBe("50,20 80,20 80,80 50,80");
    expect(
      container.querySelectorAll(".ac-geometry--cuboid line"),
    ).toHaveLength(4);
    expect(container.querySelector(".ac-result-label")?.textContent).toContain(
      "小轿车",
    );
    pointer(container.querySelector(".ac-result")!, "pointerdown", 90, 50);
    pointer(stage, "pointermove", 290, 170);
    pointer(stage, "pointerup", 290, 170);
    expect(transform).toHaveBeenCalledExactlyOnceWith(
      "cuboid-1",
      expect.objectContaining({
        x: 30,
        y: 30,
        width: 70,
        height: 70,
        points: created.points.map((point: { x: number; y: number }) => ({
          x: point.x + 20,
          y: point.y + 20,
        })),
      }),
    );
  });

  it.each(Array.from({ length: 8 }, (_, index) => index))(
    "选中立体框独立拖动顶点%s，面和连接线实时更新且其余七点不动",
    async (index) => {
      const { container, stage, state, pointer, transform } = mountEditable();
      const points = [
        { x: 10, y: 10 },
        { x: 40, y: 10 },
        { x: 40, y: 50 },
        { x: 10, y: 50 },
        { x: 25, y: 20 },
        { x: 60, y: 20 },
        { x: 60, y: 70 },
        { x: 25, y: 70 },
      ];
      state.results = [{ ...state.results[0], shape: "cuboid", points }];
      await nextTick();
      const vertices = container.querySelectorAll(".ac-polygon-vertex");
      expect(vertices).toHaveLength(8);
      pointer(vertices[index], "pointerdown", 90, 50);
      pointer(stage, "pointermove", 80, 45);
      await nextTick();
      const next = points.map((point, i) =>
        i === index ? { x: point.x - 5, y: point.y - 5 } : point,
      );
      const faces = container.querySelectorAll(".ac-geometry--cuboid polygon");
      expect(faces).toHaveLength(6);
      expect(faces[0].getAttribute("points")).toBe(
        next
          .slice(0, 4)
          .map((p) => `${p.x},${p.y}`)
          .join(" "),
      );
      expect(faces[1].getAttribute("points")).toBe(
        next
          .slice(4)
          .map((p) => `${p.x},${p.y}`)
          .join(" "),
      );
      const edge = container.querySelectorAll(".ac-geometry--cuboid line")[
        index % 4
      ];
      expect(edge.getAttribute(index < 4 ? "x1" : "x2")).toBe(
        String(next[index].x),
      );
      expect(edge.getAttribute(index < 4 ? "y1" : "y2")).toBe(
        String(next[index].y),
      );
      expect(state.results[0].points).toEqual(points);
      expect(transform).not.toHaveBeenCalled();
      pointer(stage, "pointerup", 80, 45);
      expect(transform).toHaveBeenCalledExactlyOnceWith(
        "result-1",
        expect.objectContaining({
          points: next,
          x: Math.min(...next.map((p) => p.x)),
          y: Math.min(...next.map((p) => p.y)),
          width:
            Math.max(...next.map((p) => p.x)) -
            Math.min(...next.map((p) => p.x)),
          height:
            Math.max(...next.map((p) => p.y)) -
            Math.min(...next.map((p) => p.y)),
        }),
      );
    },
  );

  it("历史立体框八点编辑按缩放坐标计算，越界限制、取消和只读保护生效", async () => {
    const { container, viewport, stage, state, pointer, transform } =
      mountEditable();
    const front = [
      { x: 10, y: 10 },
      { x: 30, y: 10 },
      { x: 30, y: 30 },
      { x: 10, y: 30 },
    ];
    state.results = [
      {
        ...state.results[0],
        shape: "cuboid",
        points: front,
        depthOffset: { x: 10, y: 10 },
      },
    ];
    await nextTick();
    const vertex = container.querySelectorAll(".ac-polygon-vertex")[6];
    // 点击不把历史四点数据转存为八点；取消仍恢复原始快照。
    pointer(vertex, "pointerdown");
    pointer(stage, "pointerup");
    expect(transform).not.toHaveBeenCalled();
    vi.mocked(viewport.getBoundingClientRect).mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 200,
    } as DOMRect);
    pointer(vertex, "pointerdown", 160, 80);
    pointer(stage, "pointerup", 180, 100);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({
        points: [
          ...front,
          { x: 20, y: 20 },
          { x: 40, y: 20 },
          { x: 45, y: 50 },
          { x: 20, y: 40 },
        ],
        depthOffset: undefined,
      }),
    );
    transform.mockClear();
    pointer(vertex, "pointerdown", 160, 80);
    pointer(stage, "pointerup", 999, -999);
    expect(transform).toHaveBeenLastCalledWith(
      "result-1",
      expect.objectContaining({
        points: [
          ...front,
          { x: 20, y: 20 },
          { x: 40, y: 20 },
          { x: 100, y: 0 },
          { x: 20, y: 40 },
        ],
      }),
    );
    transform.mockClear();
    pointer(vertex, "pointerdown");
    pointer(stage, "pointermove", 110, 60);
    pointer(stage, "pointercancel");
    pointer(stage, "pointerup", 110, 60);
    expect(transform).not.toHaveBeenCalled();
    expect(state.results[0].points).toEqual(front);
    for (const update of [
      () => {
        state.selectedResultId = "";
      },
      () => {
        state.selectedResultId = "result-1";
        state.readonly = true;
      },
      () => {
        state.readonly = false;
        state.tool = "rectangle";
      },
      () => {
        state.tool = "move";
        state.results[0].visible = false;
      },
    ]) {
      update();
      await nextTick();
      expect(container.querySelectorAll(".ac-polygon-vertex")).toHaveLength(0);
    }
  });

  it("立体框两面均限制在图片内，第二面单击不提交或丢弃第一面", async () => {
    const { stage, state, pointer, create } = mountEditable();
    state.tool = "cuboid";
    await nextTick();
    pointer(stage, "pointerdown", 190, 90);
    pointer(stage, "pointerup", 230, 110);
    pointer(stage, "pointerdown", 210, 100);
    pointer(stage, "pointerup", 210, 100);
    expect(create).not.toHaveBeenCalled();
    pointer(stage, "pointerdown", 210, 100);
    pointer(stage, "pointerup", 500, 300);
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        shape: "cuboid",
        x: 70,
        y: 60,
        width: 30,
        height: 40,
        points: [
          { x: 70, y: 60 },
          { x: 90, y: 60 },
          { x: 90, y: 80 },
          { x: 70, y: 80 },
          { x: 80, y: 70 },
          { x: 100, y: 70 },
          { x: 100, y: 100 },
          { x: 80, y: 100 },
        ],
      }),
    );
  });

  it.each(["Escape", "tool", "frame", "readonly", "loading"])(
    "立体框未完成时通过%s清理两面草稿，不创建半成品",
    async (cancel) => {
      const { container, stage, state, pointer, create } = mountEditable();
      state.tool = "cuboid";
      await nextTick();
      pointer(stage, "pointerdown", 70, 40);
      pointer(stage, "pointerup", 110, 70);
      pointer(stage, "pointerdown", 150, 50);
      pointer(stage, "pointermove", 210, 110);
      if (cancel === "Escape")
        container
          .querySelector("section")!
          .dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
          );
      else if (cancel === "tool") state.tool = "move";
      else if (cancel === "frame") state.frame++;
      else if (cancel === "readonly") state.readonly = true;
      else state.loading = true;
      await nextTick();
      expect(container.querySelector(".ac-geometry--draft")).toBeNull();
      pointer(stage, "pointerup", 210, 110);
      expect(create).not.toHaveBeenCalled();
      state.tool = "cuboid";
      state.readonly = false;
      state.loading = false;
      await nextTick();
      pointer(stage, "pointerdown", 70, 40);
      pointer(stage, "pointerup", 110, 70);
      expect(create).not.toHaveBeenCalled();
    },
  );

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
