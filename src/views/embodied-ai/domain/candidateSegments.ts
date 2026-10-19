import type { AnnotationEpisode } from "./model";

export interface CandidateSegment {
  startFrame: number;
  endFrameExclusive: number;
}
/** 只为尚未被真实动作覆盖的帧生成候选段，不将候选计入完成进度。 */
export function candidateSegments(
  episode?: AnnotationEpisode,
): CandidateSegment[] {
  if (!episode) return [];
  const length = episode.media.frameTable.frames.length;
  const cuts = [
    ...new Set([
      0,
      length,
      ...(episode.splitFrames ?? []),
      ...episode.clips.flatMap((clip) => [
        clip.startFrame,
        clip.endFrameExclusive,
      ]),
    ]),
  ]
    .filter(
      (frame) => Number.isSafeInteger(frame) && frame >= 0 && frame <= length,
    )
    .sort((a, b) => a - b);
  return cuts.slice(0, -1).flatMap((startFrame, index) => {
    const endFrameExclusive = cuts[index + 1]!;
    const covered = episode.clips.some(
      (clip) =>
        clip.startFrame < endFrameExclusive &&
        clip.endFrameExclusive > startFrame,
    );
    return covered ? [] : [{ startFrame, endFrameExclusive }];
  });
}
/** 边界不能重复切分；分隔帧属于后段，前段结束端不包含它。 */
export function canSplitCandidate(
  episode: AnnotationEpisode | undefined,
  frame: number,
): boolean {
  return (
    Number.isSafeInteger(frame) &&
    candidateSegments(episode).some(
      (segment) =>
        frame > segment.startFrame && frame < segment.endFrameExclusive,
    )
  );
}
