import { boundaryTicks, validFrameRange } from "./frames";
import type { ClipAnnotation, FrameTable, TaskSnapshot } from "./model";
import { isClipComplete } from "./clips";

export interface CoverageIssue {
  type: "gap" | "overlap" | "short";
  startFrame: number;
  endFrameExclusive: number;
  clipIds: string[];
}

/** 稳定排序保留 ID 选择语义，同边界片段也有确定顺序。 */
export function orderedClips(clips: ClipAnnotation[]): ClipAnnotation[] {
  return [...clips].sort(
    (a, b) =>
      a.startFrame - b.startFrame ||
      a.endFrameExclusive - b.endFrameExclusive ||
      a.id.localeCompare(b.id),
  );
}

/**
 * 对整数源帧区间扫描并集；嵌套片段不能倒退已覆盖边界。
 * 原生帧区间直接比较整数，不将半帧容差用于吞掉一整帧缺口。
 * 空洞没有所属片段，使用空 ID 列表；重叠列出参与片段用于定位。
 * 非法区间属于数据错误而非质量警告，调用方应保留原编辑并反馈。
 */
export function coverageIssues(
  clips: ClipAnnotation[],
  table: FrameTable,
): CoverageIssue[] {
  const issues: CoverageIssue[] = [];
  const sorted = orderedClips(clips);
  let covered = 0;
  let active: ClipAnnotation[] = [];
  for (const clip of sorted) {
    const start = clip.startFrame;
    const end = clip.endFrameExclusive;
    if (!validFrameRange(table, start, end))
      throw new Error(`Invalid clip range: ${clip.id}`);
    active = active.filter((item) => item.endFrameExclusive > start);
    if (start > covered)
      issues.push({
        type: "gap",
        startFrame: covered,
        endFrameExclusive: start,
        clipIds: [],
      });
    if (start < covered)
      issues.push({
        type: "overlap",
        startFrame: start,
        endFrameExclusive: Math.min(covered, end),
        clipIds: [...active.map((item) => item.id), clip.id],
      });
    const ticks = boundaryTicks(table, end) - boundaryTicks(table, start);
    // 固定 250ms，不能使用平均帧率或三帧时长增大阈值。
    if (ticks / table.timescale < 0.25)
      issues.push({
        type: "short",
        startFrame: start,
        endFrameExclusive: end,
        clipIds: [clip.id],
      });
    covered = Math.max(covered, end);
    active.push(clip);
  }
  if (covered < table.frames.length)
    issues.push({
      type: "gap",
      startFrame: covered,
      endFrameExclusive: table.frames.length,
      clipIds: [],
    });
  return issues;
}

/**
 * 汇总片段数量后计算百分比，不平均各 Episode 百分比。
 * 同时验证任务归属与任务清单，排除演示/其他任务的数据。
 * 无片段视为 0%，多目标片段只贡献一次动作计数。
 */
export function taskProgress(snapshot: TaskSnapshot) {
  let total = 0;
  let completed = 0;
  for (const episode of snapshot.episodes) {
    if (
      episode.taskId !== snapshot.task.id ||
      !snapshot.task.episodeIds.includes(episode.id)
    )
      continue;
    total += episode.clips.length;
    completed += episode.clips.filter((clip) =>
      isClipComplete(clip, episode.media.frameTable, snapshot.task.config),
    ).length;
  }
  return {
    total,
    completed,
    incomplete: total - completed,
    percent: total ? (completed / total) * 100 : 0,
  };
}
