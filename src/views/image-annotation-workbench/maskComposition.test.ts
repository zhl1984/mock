import { ref } from "vue";
import { describe, expect, it } from "vitest";
import { encodeMask, maskBounds, maskContains, subtractMask } from "./mask";
import { normalizeSequenceMasks } from "./maskComposition";
import { useAnnotationSequence } from "./useAnnotationSequence";
import type { ImageAnnotationResult } from "./types";

/** 规则像素块便于检查裁切后的真实像素，而非只比较包围框。 */
function block(
  id: string,
  left: number,
  right: number,
  label = "小轿车",
): ImageAnnotationResult {
  const pixels = new Uint8Array(100);
  for (let y = 2; y < 5; y++)
    for (let x = left; x < right; x++) pixels[y * 10 + x] = 1;
  const mask = encodeMask(pixels, 10, 10);
  return {
    id,
    label,
    order: 1,
    ...maskBounds(mask)!,
    mask,
    shape: "mask",
    visible: true,
    isAiSuggestion: false,
  };
}

describe("Mask 像素互斥", () => {
  it("不同工作栅格也移除交叠面积，不修改原始像素", () => {
    const base = { width: 2, height: 2, runs: [0, 4] };
    expect(
      subtractMask(base, { width: 4, height: 4, runs: [5, 1] }).runs,
    ).toEqual([1, 3]);
    expect(base.runs).toEqual([0, 4]);
  });

  it("新建覆盖不同标签及隐藏对象，只修改当前帧，一次撤回恢复双方", () => {
    const state = useAnnotationSequence(ref("overlap"), ref(1));
    const old = { ...block("old", 1, 6), visible: false };
    const rectangle = {
      ...block("rectangle", 1, 6),
      shape: "rectangle" as const,
      mask: undefined,
    };
    state.restore({
      globals: [],
      tracks: [
        { id: old.id, keyframes: { 1: old, 2: old }, interpolated: {} },
        { id: rectangle.id, keyframes: { 1: rectangle }, interpolated: {} },
      ],
    });
    const before = state.sequence.value;
    const created = state.createResult(block("new", 4, 9, "行人"))!;
    const remaining = state.results.value.find(
      (result) => result.id === old.id,
    )!;
    expect(maskContains(remaining.mask!, { x: 45, y: 25 })).toBe(false);
    expect(maskContains(remaining.mask!, { x: 15, y: 25 })).toBe(true);
    expect(remaining.visible).toBe(false);
    expect(
      state.sequence.value.tracks.find((track) => track.id === old.id)
        ?.keyframes[2],
    ).toEqual(old);
    expect(
      state.results.value.find((result) => result.id === rectangle.id),
    ).toEqual(rectangle);
    expect(state.history.value).toHaveLength(1);
    const after = state.sequence.value;
    state.undo();
    expect(state.sequence.value).toEqual(before);
    state.redo();
    expect(state.sequence.value).toEqual(after);
    expect(
      state.results.value.find((result) => result.id === created.id)?.mask,
    ).toEqual(created.mask);
  });

  it("补绘旧对象也作为最新操作，完全覆盖只移除对方当前帧，擦除不会复活旧区域", () => {
    const state = useAnnotationSequence(ref("overwrite-old"), ref(1));
    const first = state.createResult(block("first", 1, 3))!;
    state.selectedResultId.value = undefined;
    const second = state.createResult(block("second", 6, 9, "行人"))!;
    const secondTrack = state.sequence.value.tracks.find(
      (track) => track.id === second.id,
    )!;
    state.restore({
      ...state.sequence.value,
      tracks: state.sequence.value.tracks.map((track) =>
        track.id === second.id
          ? {
              ...secondTrack,
              keyframes: { ...secondTrack.keyframes, 2: second },
            }
          : track,
      ),
    });
    const cover = block("cover", 1, 9);
    state.updateGeometry(first.id, {
      ...maskBounds(cover.mask!)!,
      mask: cover.mask,
    });
    expect(state.results.value.some((result) => result.id === second.id)).toBe(
      false,
    );
    expect(
      state.sequence.value.tracks.find((track) => track.id === second.id)
        ?.keyframes[2],
    ).toEqual(second);
    expect(state.history.value).toHaveLength(1);
    const erase = block("erase", 1, 3);
    state.updateGeometry(first.id, {
      ...maskBounds(erase.mask!)!,
      mask: erase.mask,
    });
    expect(state.results.value.some((result) => result.id === second.id)).toBe(
      false,
    );
    state.undo();
    state.undo();
    expect(
      state.results.value.find((result) => result.id === second.id),
    ).toEqual(second);
  });

  it("载入旧重叠快照时后创建对象优先，重复恢复不会继续改变数据", () => {
    const objects = [
      block("one", 1, 6),
      block("two", 4, 8),
      block("three", 7, 9),
    ];
    const saved = {
      globals: [],
      tracks: objects.map((result) => ({
        id: result.id,
        keyframes: { 1: result },
        interpolated: {},
      })),
    };
    const normalized = normalizeSequenceMasks(saved);
    const frames = normalized.tracks.map((track) => track.keyframes[1]);
    expect(frames[0].mask?.runs).toEqual(block("one", 1, 4).mask?.runs);
    expect(frames[1].mask?.runs).toEqual(block("two", 4, 7).mask?.runs);
    expect(frames[2].mask).toEqual(objects[2].mask);
    expect(normalizeSequenceMasks(normalized)).toEqual(normalized);
    expect(saved.tracks[0].keyframes[1].mask).toEqual(objects[0].mask);
  });
});
