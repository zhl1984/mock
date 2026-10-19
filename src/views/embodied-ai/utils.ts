import type { ActionClip, ActionTarget } from "./types";

export type BoxTuple = ActionTarget["bbox"];
export type BoxHandle = "move" | "nw" | "ne" | "sw" | "se";
export interface TimelineIssue {
  type: "overlap" | "gap" | "short";
  start: number;
  end: number;
}

/** 格式化时间轴时间，百分秒进位后再拆分，避免显示 60 秒。 */
export function formatTimestamp(seconds: number): string {
  const centiseconds = Math.max(0, Math.round(seconds * 100));
  return `${String(Math.floor(centiseconds / 6000)).padStart(2, "0")}:${String(Math.floor((centiseconds % 6000) / 100)).padStart(2, "0")}.${String(centiseconds % 100).padStart(2, "0")}`;
}
/** 只接受合法的分秒输入；秒值超过 59 时不静默转换。 */
export function parseTimestamp(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2}):([0-5]\d)(?:\.(\d{1,3}))?$/);
  return match
    ? Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] ?? "0"}`)
    : null;
}
/** 时间范围校验同时用于表单、拖拽和提交。 */
export function validRange(
  start: number,
  end: number,
  duration: number,
): boolean {
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= 0 &&
    end > start &&
    end <= duration
  );
}
/** 计算未覆盖区间、重叠和过短片段，嵌套重叠时保持最远覆盖边界。 */
export function timelineIssues(
  clips: ActionClip[],
  duration: number,
  fps: number,
): TimelineIssue[] {
  const issues: TimelineIssue[] = [];
  let covered = 0;
  const tolerance = 0.5 / fps;
  for (const clip of [...clips].sort((a, b) => a.start - b.start)) {
    if (clip.start > covered + tolerance)
      issues.push({ type: "gap", start: covered, end: clip.start });
    if (clip.start < covered - tolerance)
      issues.push({
        type: "overlap",
        start: clip.start,
        end: Math.min(covered, clip.end),
      });
    if (clip.end - clip.start < Math.max(0.25, 3 / fps))
      issues.push({ type: "short", start: clip.start, end: clip.end });
    covered = Math.max(covered, clip.end);
  }
  if (covered < duration - tolerance)
    issues.push({ type: "gap", start: covered, end: duration });
  return issues;
}
/** 目标框必须在归一化画面内且具备名称与类别。 */
export function validTarget(target?: ActionTarget): boolean {
  if (!target || !target.name.trim() || !target.className.trim()) return false;
  const [x, y, w, h] = target.bbox;
  return (
    target.bbox.every(Number.isFinite) &&
    x >= 0 &&
    y >= 0 &&
    w >= 0.025 &&
    h >= 0.025 &&
    x + w <= 1.000001 &&
    y + h <= 1.000001
  );
}
/** 所有业务必填内容均完整才可标记片段完成。 */
export function completeClip(clip: ActionClip): boolean {
  return Boolean(
    clip.label &&
      clip.reasoning.trim() &&
      validTarget(clip.target) &&
      clip.target &&
      clip.target.keyframe >= clip.start &&
      clip.target.keyframe <= clip.end,
  );
}
/** 拖动或缩放时限制目标框在画面内；最小尺寸防止拖拽翻转。 */
export function moveBox(
  box: BoxTuple,
  handle: BoxHandle,
  dx: number,
  dy: number,
): BoxTuple {
  const [x, y, w, h] = box;
  if (handle === "move")
    return [
      Math.max(0, Math.min(1 - w, x + dx)),
      Math.max(0, Math.min(1 - h, y + dy)),
      w,
      h,
    ];
  let left = x,
    top = y,
    right = x + w,
    bottom = y + h;
  if (handle.includes("w")) left = Math.max(0, Math.min(right - 0.025, x + dx));
  if (handle.includes("e"))
    right = Math.min(1, Math.max(left + 0.025, right + dx));
  if (handle.includes("n")) top = Math.max(0, Math.min(bottom - 0.025, y + dy));
  if (handle.includes("s"))
    bottom = Math.min(1, Math.max(top + 0.025, bottom + dy));
  return [left, top, right - left, bottom - top];
}
/** 归一化几何数据转为画布样式，保证视频与框同层缩放。 */
export function boxStyle(box: BoxTuple) {
  return {
    left: `${box[0] * 100}%`,
    top: `${box[1] * 100}%`,
    width: `${box[2] * 100}%`,
    height: `${box[3] * 100}%`,
  };
}
