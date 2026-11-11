import { computed, reactive, ref } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useMaskEditing } from "./useMaskEditing";
import { useAnnotationSequence } from "./useAnnotationSequence";
import { decodeMask, maskContains } from "./mask";
import { canInterpolateTrack } from "./sequence";
import type { ImageAnnotationResult, ImageAnnotationTool } from "./types";

/** 通过真实轨迹状态验证选择、逐笔提交和撤销，不依赖页面样式。 */
function setup() {
  const sample = ref("mask-test");
  const frame = ref(1);
  const sequence = useAnnotationSequence(sample, frame);
  const props = reactive({
    tool: "mask" as ImageAnnotationTool,
    selectedResultId: undefined as string | undefined,
    readonly: false,
    loading: false,
    loadFailed: false,
    imageWidth: 200,
    imageHeight: 100,
  });
  const element = document.createElement("div");
  element.className = "annotation-canvas";
  Object.defineProperties(element, {
    setPointerCapture: { value: vi.fn() },
    hasPointerCapture: { value: () => false },
  });
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 200,
    bottom: 100,
    width: 200,
    height: 100,
    toJSON: () => ({}),
  });
  const create = vi.fn(
    (result: Omit<ImageAnnotationResult, "id" | "order">) => {
      const created = sequence.createResult(result)!;
      props.selectedResultId = created.id;
    },
  );
  const update = vi.fn(sequence.updateGeometry);
  const remove = vi.fn(sequence.deleteResult);
  const select = vi.fn((id: string) => {
    props.selectedResultId = id;
  });
  const error = vi.fn();
  const label = ref("小轿车");
  const mask = useMaskEditing(
    props,
    ref(element),
    computed(() => sequence.results.value),
    label,
    { create, update, remove, select, error },
  );
  /** 构造确定的屏幕范围，测试一笔的开始和结束。 */
  function pointer(x: number, y: number) {
    return {
      button: 0,
      isPrimary: true,
      pointerId: 1,
      clientX: x,
      clientY: y,
      currentTarget: element,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as PointerEvent;
  }
  return {
    props,
    sequence,
    frame,
    sample,
    mask,
    pointer,
    create,
    update,
    remove,
    select,
    error,
    label,
  };
}

describe("Mask 对象编辑", () => {
  it("选择工具仅选择，拖动不产生草稿、不改变像素或撤销历史", () => {
    const { mask, pointer, sequence, props, update } = setup();
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    const original = sequence.results.value.find(
      (result) => result.shape === "mask",
    )!;
    props.tool = "move";
    props.selectedResultId = undefined;
    mask.start(pointer(40, 40));
    mask.move(pointer(80, 60));
    expect(mask.draft.value).toBeUndefined();
    expect(
      sequence.results.value.find((result) => result.id === original.id)?.mask,
    ).toEqual(original.mask);
    mask.finish(pointer(80, 60));
    expect(props.selectedResultId).toBe(original.id);
    expect(update).not.toHaveBeenCalled();
    expect(sequence.history.value).toHaveLength(1);
    props.readonly = true;
    mask.start(pointer(80, 60));
    mask.move(pointer(140, 80));
    mask.finish(pointer(140, 80));
    expect(update).not.toHaveBeenCalled();
    expect(
      sequence.results.value.find((result) => result.id === original.id),
    ).toEqual(original);
  });

  it("默认画刷和橡皮擦12px，选中A点击同标签B继续编辑A并覆盖B，撤销恢复双方", () => {
    const { mask, pointer, sequence, props, select, update } = setup();
    expect(mask.brushSize.value).toBe(12);
    mask.subtool.value = "eraser";
    expect(mask.brushSize.value).toBe(12);
    mask.subtool.value = "brush";
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    const first = props.selectedResultId!;
    props.selectedResultId = undefined;
    mask.start(pointer(150, 40));
    mask.finish(pointer(150, 40));
    const second = props.selectedResultId!;
    props.selectedResultId = first;
    const before = sequence.sequence.value;
    mask.start(pointer(150, 40));
    mask.finish(pointer(150, 40));
    expect(props.selectedResultId).toBe(first);
    expect(select).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(1);
    expect(sequence.results.value.some((result) => result.id === second)).toBe(
      false,
    );
    expect(
      maskContains(
        sequence.results.value.find((result) => result.id === first)!.mask!,
        { x: 75, y: 40 },
      ),
    ).toBe(true);
    sequence.undo();
    expect(sequence.sequence.value).toEqual(before);
  });

  it("切换绘制标签不修改已选对象，空白处创建新类型；不同标签命中仍先选择", () => {
    const { mask, pointer, sequence, props, label, select, update } = setup();
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    const first = props.selectedResultId!;
    const original = sequence.results.value.find(
      (result) => result.id === first,
    )!;
    label.value = "行人";
    expect(
      sequence.results.value.find((result) => result.id === first),
    ).toEqual(original);
    mask.start(pointer(150, 40));
    mask.finish(pointer(150, 40));
    expect(
      sequence.results.value.find(
        (result) => result.id === props.selectedResultId,
      )?.label,
    ).toBe("行人");
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    expect(select).toHaveBeenLastCalledWith(first);
    expect(label.value).toBe("小轿车");
    expect(update).not.toHaveBeenCalled();
  });

  it("当前帧编辑保持其他帧像素不变，Mask 不做框坐标插值", () => {
    const { mask, pointer, props, sequence, frame } = setup();
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    const id = props.selectedResultId!;
    const original = sequence.results.value.find((result) => result.id === id)!;
    sequence.restore({
      globals: [],
      tracks: [
        {
          id,
          keyframes: { 1: original, 3: { ...original } },
          interpolated: {},
        },
      ],
    });
    props.selectedResultId = id;
    sequence.selectedResultId.value = id;
    mask.start(pointer(140, 40));
    mask.finish(pointer(140, 40));
    const track = sequence.sequence.value.tracks[0];
    expect(track.keyframes[3]).toEqual(original);
    expect(track.keyframes[1].mask).not.toEqual(original.mask);
    expect(canInterpolateTrack(track)).toBe(false);
    frame.value = 2;
    expect(sequence.results.value.some((result) => result.id === id)).toBe(
      false,
    );
    mask.start(pointer(140, 40));
    mask.finish(pointer(140, 40));
    expect(props.selectedResultId).toBe(id);
    expect(sequence.sequence.value.tracks).toHaveLength(1);
    expect(sequence.keyframes.value).toEqual([1, 2, 3]);
    expect(
      sequence.results.value.find((result) => result.id === id)?.mask,
    ).not.toEqual(original.mask);
    expect(
      sequence.sequence.value.tracks.find((item) => item.id === id)
        ?.keyframes[3],
    ).toEqual(original);
  });

  it("第一笔新建并选中，后续空白处补绘仍修改同一对象，支持撤回恢复", () => {
    const { mask, pointer, sequence, props, create, update } = setup();
    mask.start(pointer(40, 40));
    mask.move(pointer(70, 40));
    expect(create).not.toHaveBeenCalled();
    mask.finish(pointer(70, 40));
    const id = props.selectedResultId;
    expect(create).toHaveBeenCalledTimes(1);
    mask.start(pointer(140, 40));
    mask.finish(pointer(140, 40));
    expect(update).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    const edited = sequence.results.value.find((result) => result.id === id)!;
    expect(maskContains(edited.mask!, { x: 70, y: 40 })).toBe(true);
    sequence.undo();
    expect(
      maskContains(
        sequence.results.value.find((result) => result.id === id)!.mask!,
        { x: 70, y: 40 },
      ),
    ).toBe(false);
    sequence.redo();
    expect(sequence.results.value.find((result) => result.id === id)).toEqual(
      edited,
    );
  });

  it("取消选择后新建另一对象，首次点中已有对象整笔只选择，下一笔才擦除", () => {
    const { mask, pointer, props, sequence, create, select, update } = setup();
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    const first = props.selectedResultId;
    props.selectedResultId = undefined;
    mask.start(pointer(150, 40));
    mask.finish(pointer(150, 40));
    expect(create).toHaveBeenCalledTimes(2);
    // 无选中对象时，命中已有目标的第一笔仍仅选择。
    props.selectedResultId = undefined;
    mask.subtool.value = "eraser";
    mask.brushSize.value = 6;
    const before = sequence.results.value.find(
      (result) => result.id === first,
    )!.mask;
    mask.start(pointer(40, 40));
    mask.move(pointer(90, 40));
    mask.finish(pointer(90, 40));
    expect(select).toHaveBeenLastCalledWith(first);
    expect(update).not.toHaveBeenCalled();
    expect(
      sequence.results.value.find((result) => result.id === first)!.mask,
    ).toEqual(before);
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    expect(update).toHaveBeenCalledTimes(1);
    expect(
      maskContains(
        sequence.results.value.find((result) => result.id === first)!.mask!,
        { x: 20, y: 40 },
      ),
    ).toBe(false);
  });

  it("无对象橡皮擦无效，取消草稿不保存，擦空只删除当前帧", () => {
    const { mask, pointer, create, remove, sequence, props } = setup();
    mask.subtool.value = "eraser";
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    expect(create).not.toHaveBeenCalled();
    mask.subtool.value = "brush";
    mask.start(pointer(40, 40));
    mask.cancel();
    mask.finish(pointer(40, 40));
    expect(create).not.toHaveBeenCalled();
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    const id = props.selectedResultId;
    mask.subtool.value = "eraser";
    mask.brushSize.value = 100;
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    expect(remove).toHaveBeenCalledWith(id);
    expect(sequence.results.value.some((result) => result.id === id)).toBe(
      false,
    );
    sequence.undo();
    expect(
      sequence.results.value.find((result) => result.id === id)?.mask,
    ).toBeDefined();
  });

  it("隐藏像素不命中，审核只选择不修改，空洞可创建新对象，失败魔棒提示", () => {
    const { mask, pointer, props, sequence, select, update, error, create } =
      setup();
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    const first = props.selectedResultId!;
    props.readonly = true;
    mask.start(pointer(40, 40));
    mask.finish(pointer(40, 40));
    expect(select).toHaveBeenCalledWith(first);
    expect(update).not.toHaveBeenCalled();
    props.readonly = false;
    sequence.updateResult(first, { visible: false });
    // composable 接收画布的可见排序结果；测试同步隐藏过滤。
    props.selectedResultId = undefined;
    mask.subtool.value = "wand";
    mask.start(pointer(140, 40));
    expect(error).toHaveBeenCalledTimes(1);
    mask.finish(pointer(140, 40));
    expect(create).toHaveBeenCalledTimes(1);
    expect(mask.draft.value).toBeUndefined();
    expect(
      decodeMask(
        sequence.results.value.find((result) => result.id === first)!.mask!,
      ).some(Boolean),
    ).toBe(true);
  });
});
