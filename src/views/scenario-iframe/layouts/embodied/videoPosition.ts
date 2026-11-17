/** 场景提供已归一帧率，平台不自行估算另一套帧率。 */
export interface VideoMetadata {
  duration: number;
  totalFrameCount: number;
  avgFps: number;
}
/** fps 是当前帧号；avgFps 才是帧率。 */
export interface VideoPosition {
  type: "time" | "fps";
  time: number;
  fps: number;
}
/** 元信息无效时维持未就绪，禁止除零和虚构帧号。 */
export function readVideoMetadata(value: unknown): VideoMetadata | null {
  if (!value || typeof value !== "object") return null;
  const item = value as VideoMetadata;
  return Number.isFinite(item.duration) &&
    item.duration > 0 &&
    Number.isSafeInteger(item.totalFrameCount) &&
    item.totalFrameCount > 0 &&
    Number.isFinite(item.avgFps) &&
    item.avgFps > 0
    ? {
        duration: item.duration,
        totalFrameCount: item.totalFrameCount,
        avgFps: item.avgFps,
      }
    : null;
}
/** 与场景逐帧步进口径一致，使用 round 并限制首尾帧。 */
export function timeToFrame(
  time: number | null,
  video: VideoMetadata | null,
): number | null {
  if (time === null || !Number.isFinite(time) || !video) return null;
  return Math.max(
    1,
    Math.min(video.totalFrameCount, Math.round(time * video.avgFps) + 1),
  );
}
/** 帧输入必须是有效的 1 基整数；保存保留原始秒数精度。 */
export function frameToTime(
  frame: number,
  video: VideoMetadata | null,
): number | null {
  if (
    !video ||
    !Number.isSafeInteger(frame) ||
    frame < 1 ||
    frame > video.totalFrameCount
  )
    return null;
  return Math.min(video.duration, (frame - 1) / video.avgFps);
}
/** 元信息存在时使用视频边界校验，允许精确的逐帧换算秒数。 */
export function validVideoRange(
  start: number | null,
  end: number | null,
  video: VideoMetadata | null,
  required = false,
): boolean {
  const valid = (value: number | null) =>
    value === null
      ? !required
      : Number.isFinite(value) &&
        value >= 0 &&
        (!video || value <= video.duration);
  return (
    valid(start) &&
    valid(end) &&
    (start === null || end === null || end > start)
  );
}
