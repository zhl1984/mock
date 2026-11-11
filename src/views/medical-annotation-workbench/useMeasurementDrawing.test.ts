import { createApp, h, nextTick, reactive, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMeasurementDrawing } from "./useMeasurementDrawing";
import type { MedicalMeasurementEntry, MedicalMeasurementTool } from "./types";
import { measurementLabels } from "./measurementLabels";

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

/** 用真实Vue生命周期驱动会话，固定屏幕映射并模拟浏览器指针捕获。 */
function mount(tool: MedicalMeasurementTool = "length") {
  const props = reactive({
    activeTool: tool as MedicalMeasurementTool | undefined,
    selectable: false,
    disabled: false,
    slice: 8,
    imageUrl: "slice-8.jpg",
  });
  const element = ref<SVGSVGElement>();
  const pixels = ref<ImageData>();
  const create = vi.fn(),
    update = vi.fn(),
    select = vi.fn(),
    edgeUnavailable = vi.fn();
  let session!: ReturnType<typeof useMeasurementDrawing>;
  const host = document.createElement("div");
  document.body.append(host);
  const app = createApp({
    setup() {
      session = useMeasurementDrawing(props, element, pixels, {
        create,
        update,
        select,
        edgeUnavailable,
      });
      return () => h("svg", { ref: element });
    },
  });
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  const captures = new Set<number>();
  Object.assign(element.value!, {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 500, height: 500 }),
    setPointerCapture: (id: number) => captures.add(id),
    hasPointerCapture: (id: number) => captures.has(id),
    releasePointerCapture: (id: number) => captures.delete(id),
  });
  /** 坐标参数使用图像百分比；显式区分右键，避免错误提交绘制。 */
  function event(x: number, y: number, button = 0): PointerEvent {
    const event = new MouseEvent("pointerdown", {
      clientX: x * 5,
      clientY: y * 5,
      button,
    });
    Object.defineProperty(event, "pointerId", { value: 1 });
    return event as PointerEvent;
  }
  /** 一笔拖动只在抬起时提交；额外抬起不能重复新增。 */
  function stroke(x: number, y: number, endX: number, endY: number): void {
    session.down(event(x, y));
    session.move(event(endX, endY));
    session.up(event(endX, endY));
  }
  return {
    session,
    props,
    create,
    update,
    select,
    edgeUnavailable,
    event,
    stroke,
    pixels,
  };
}

describe("医疗测量绘制与编辑会话", () => {
  it("参数文字整块独立拖动，只提交一次且不改变原几何", async () => {
    const { session, props, update, create, event } = mount();
    props.activeTool = undefined;
    props.selectable = true;
    await nextTick();
    const entry: MedicalMeasurementEntry = {
      id: "label-1",
      slice: 8,
      visible: true,
      measurement: {
        tool: "circle",
        points: [
          { x: 40, y: 40 },
          { x: 50, y: 40 },
        ],
      },
    };
    const origin = { x: 60, y: 45 },
      min = { x: 1, y: 3 },
      max = { x: 80, y: 80 };
    session.editLabel(event(62, 47), entry, origin, min, max);
    session.move(event(72, 62));
    expect(session.edited.value).toEqual({
      ...entry.measurement,
      labelPosition: { x: 70, y: 60 },
    });
    expect(update).not.toHaveBeenCalled();
    session.up(event(72, 62));
    session.up(event(72, 62));
    expect(update).toHaveBeenCalledExactlyOnceWith(entry.id, {
      ...entry.measurement,
      labelPosition: { x: 70, y: 60 },
    });
    expect(entry.measurement.labelPosition).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });

  it("文字拖动受边界限制，单击、取消、右键及非选择工具不提交", async () => {
    const { session, props, update, event } = mount();
    props.activeTool = undefined;
    props.selectable = true;
    await nextTick();
    const entry: MedicalMeasurementEntry = {
      id: "label-2",
      slice: 8,
      visible: true,
      measurement: {
        tool: "length",
        points: [
          { x: 20, y: 30 },
          { x: 30, y: 40 },
        ],
        labelPosition: { x: 40, y: 40 },
      },
    };
    const min = { x: 1, y: 3 },
      max = { x: 80, y: 75 };
    session.editLabel(
      event(40, 40),
      entry,
      entry.measurement.labelPosition!,
      min,
      max,
    );
    session.move(event(100, 100));
    expect(session.edited.value?.labelPosition).toEqual(max);
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
    );
    session.up(event(100, 100));
    expect(update).not.toHaveBeenCalled();
    for (const cancel of [
      () => session.lost(),
      () => {
        props.slice++;
      },
      () => {
        props.activeTool = "ellipse";
      },
    ]) {
      session.editLabel(
        event(40, 40),
        entry,
        entry.measurement.labelPosition!,
        min,
        max,
      );
      session.move(event(0, 0));
      expect(session.edited.value?.labelPosition).toEqual(min);
      cancel();
      await nextTick();
      session.up(event(0, 0));
    }
    session.editLabel(
      event(40, 40, 2),
      entry,
      entry.measurement.labelPosition!,
      min,
      max,
    );
    expect(session.drag.value).toBeUndefined();
    props.selectable = false;
    session.editLabel(
      event(40, 40),
      entry,
      entry.measurement.labelPosition!,
      min,
      max,
    );
    expect(session.drag.value).toBeUndefined();
    props.selectable = true;
    session.editLabel(
      event(40, 40),
      entry,
      entry.measurement.labelPosition!,
      min,
      max,
    );
    session.up(event(40, 40));
    expect(update).not.toHaveBeenCalled();
  });
  it.each(["length", "ellipse", "rectangle", "circle"] as const)(
    "%s拖动一次提交，右键和退化图形不提交",
    (tool) => {
      const { session, create, event, stroke } = mount(tool);
      session.down(event(10, 10, 2));
      expect(session.draft.value).toBeUndefined();
      stroke(30, 30, 40, 45);
      session.up(event(40, 45));
      expect(create).toHaveBeenCalledTimes(1);
      expect(create.mock.calls[0]![0]).toMatchObject({
        tool,
        points: [
          { x: 30, y: 30 },
          { x: 40, y: 45 },
        ],
      });
      stroke(30, 30, 30, 30);
      expect(create).toHaveBeenCalledTimes(1);
    },
  );

  it("双向测量一次拖动产生垂直双径，注释等待非空文字确认", async () => {
    const { session, props, create, stroke } = mount("bidirectional");
    stroke(20, 30, 50, 30);
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0]![0].points).toEqual([
      { x: 20, y: 30 },
      { x: 50, y: 30 },
      { x: 35, y: 20 },
      { x: 35, y: 40 },
    ]);
    props.activeTool = "annotation";
    await nextTick();
    stroke(20, 20, 25, 25);
    expect(session.pendingText.value).toBe(true);
    session.confirmText();
    expect(create).toHaveBeenCalledTimes(1);
    session.text.value = "  复查区域  ";
    session.confirmText();
    expect(create.mock.calls[1]![0].text).toBe("复查区域");
  });

  it.each(["ellipse", "rectangle", "circle"] as const)(
    "%s拖动期间更新全部参数且抬起前不提交",
    (tool) => {
      const { session, create, event } = mount(tool);
      session.down(event(40, 40));
      session.move(event(45, 45));
      const first = measurementLabels(session.draft.value!);
      session.move(event(50, 50));
      const next = measurementLabels(session.draft.value!);
      expect(next).not.toEqual(first);
      expect(next).toHaveLength(tool === "circle" ? 6 : 5);
      expect(next.join(" ")).toContain("mm²");
      expect(next.join(" ")).toContain("Std Dev:");
      expect(create).not.toHaveBeenCalled();
    },
  );

  it("手绘自动闭合，样条通过Enter完成且Esc取消", async () => {
    const { session, props, create, event } = mount("freehand");
    session.down(event(20, 20));
    session.move(event(40, 20));
    session.move(event(40, 40));
    session.up(event(20, 40));
    expect(create.mock.calls[0]![0].tool).toBe("freehand");
    props.activeTool = "spline";
    await nextTick();
    for (const [x, y] of [
      [20, 20],
      [40, 20],
      [30, 40],
    ])
      session.down(event(x!, y!));
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", cancelable: true }),
    );
    expect(create.mock.calls[1]![0].tool).toBe("spline");
    session.down(event(20, 20));
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
    );
    expect(session.draft.value).toBeUndefined();
  });

  it("切层、切工具、禁用和丢失捕获取消草稿，不产生对象", async () => {
    const { session, props, create, event } = mount();
    for (const change of [
      () => props.slice++,
      () => (props.activeTool = "ellipse"),
      () => (props.disabled = true),
    ]) {
      session.down(event(20, 20));
      session.move(event(40, 40));
      change();
      await nextTick();
      expect(session.draft.value).toBeUndefined();
    }
    props.disabled = false;
    await nextTick();
    session.down(event(20, 20));
    session.lost();
    session.up(event(40, 40));
    expect(create).not.toHaveBeenCalled();
  });

  it("控制点编辑及整体移动不修改输入对象，取消丢弃预览", () => {
    const { session, props, update, select, event } = mount();
    props.selectable = true;
    props.activeTool = undefined;
    const annotation = {
      id: "m1",
      measurement: {
        tool: "length",
        points: [
          { x: 10, y: 10 },
          { x: 20, y: 20 },
        ],
      },
    } as MedicalMeasurementEntry;
    session.edit(event(10, 10), annotation, 0);
    session.up(event(15, 15));
    expect(select).toHaveBeenCalledWith("m1");
    expect(update.mock.calls[0]![1].points[0]).toEqual({ x: 15, y: 15 });
    expect(annotation.measurement!.points[0]).toEqual({ x: 10, y: 10 });
    session.edit(event(10, 10), annotation);
    session.move(event(50, 50));
    session.cancel();
    expect(update).toHaveBeenCalledTimes(1);
    session.edit(event(10, 10), annotation);
    session.up(event(15, 20));
    expect(update.mock.calls[1]![1].points).toEqual([
      { x: 15, y: 20 },
      { x: 25, y: 30 },
    ]);
  });

  it("智能边缘在像素未加载时明确提示并不创建假轮廓", () => {
    const { session, create, edgeUnavailable, event } = mount("livewire");
    session.down(event(20, 20));
    expect(edgeUnavailable).toHaveBeenCalledOnce();
    expect(session.draft.value).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });
  it("注释文字在画布内修改原测量，不新增图形或标注对象", () => {
    const { session, props, create, update } = mount();
    props.activeTool = undefined;
    props.selectable = true;
    const entry: MedicalMeasurementEntry = {
      id: "note-1",
      slice: 8,
      visible: true,
      measurement: {
        tool: "annotation",
        points: [
          { x: 20, y: 20 },
          { x: 30, y: 30 },
        ],
        text: "原文",
        labelPosition: { x: 60, y: 50 },
      },
    };
    session.editText(entry);
    expect(session.pendingText.value).toBe(true);
    session.text.value = "修改后的注释";
    session.confirmText();
    expect(update).toHaveBeenCalledWith(entry.id, {
      ...entry.measurement,
      text: "修改后的注释",
    });
    expect(create).not.toHaveBeenCalled();
    expect(entry.measurement.text).toBe("原文");
  });
});
