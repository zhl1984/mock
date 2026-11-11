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
    showLabels: true,
    showMeasurement: false,
    medicalNavigation: false,
    wheelNavigation: false,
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
    pointer,
  };
}

describe("AnnotationCanvas", () => {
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
    expect(viewport.style.transform).toBe("translate(0px, 0px) scale(3)");
    pointer(stage, "pointermove", 90, 99999, 2);
    await nextTick();
    expect(viewport.style.transform).toBe("translate(0px, 0px) scale(0.5)");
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
      expect(viewport.style.transform).toBe("translate(0px, 0px) scale(0.5)");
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
