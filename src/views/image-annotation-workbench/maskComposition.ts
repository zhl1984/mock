import { maskBounds, subtractMask } from "./mask";
import type { AnnotationSequence, ImageAnnotationResult } from "./types";

/**
 * 当前帧像素归最新操作对象所有；覆盖和主对象编辑必须在同一次轨迹提交中完成。
 * 被覆盖对象的其他帧及对象属性不变；隐藏对象也不能保留与新像素重叠的数据。
 */
export function overwriteSequenceMasks(
  sequence: AnnotationSequence,
  frame: number,
  winner: ImageAnnotationResult,
): AnnotationSequence {
  if (winner.shape !== "mask" || !winner.mask) return sequence;
  const cover = winner.mask;
  return {
    ...sequence,
    tracks: sequence.tracks.flatMap((track) => {
      const current = track.keyframes[frame] ?? track.interpolated[frame];
      if (
        !current?.mask ||
        current.shape !== "mask" ||
        current.id === winner.id
      )
        return [track];
      const mask = subtractMask(current.mask, cover);
      if (mask === current.mask) return [track];
      const box = maskBounds(mask);
      const keyframes = { ...track.keyframes };
      const interpolated = { ...track.interpolated };
      delete interpolated[frame];
      // 修改插值结果时提升为当前帧关键帧；完全覆盖只删当前帧。
      if (box) keyframes[frame] = { ...current, ...box, mask };
      else delete keyframes[frame];
      return Object.keys(keyframes).length || Object.keys(interpolated).length
        ? [{ ...track, keyframes, interpolated }]
        : [];
    }),
  };
}

/** 旧快照可能包含重叠区域；按创建顺序由后向前裁切，使已保存样本也满足互斥。 */
export function normalizeSequenceMasks(
  sequence: AnnotationSequence,
): AnnotationSequence {
  let next = sequence;
  const frames = new Set(
    sequence.tracks.flatMap((track) =>
      Object.keys({ ...track.interpolated, ...track.keyframes }).map(Number),
    ),
  );
  for (const frame of frames) {
    for (const source of [...sequence.tracks].reverse()) {
      const track = next.tracks.find((item) => item.id === source.id);
      const winner = track?.keyframes[frame] ?? track?.interpolated[frame];
      if (winner?.shape === "mask")
        next = overwriteSequenceMasks(next, frame, winner);
    }
  }
  return next;
}
