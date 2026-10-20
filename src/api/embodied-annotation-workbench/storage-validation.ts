import {
  actorOptions,
  phaseOptions,
  resultOptions,
  visibilityOptions,
  targetStateOptions,
  eventTypeOptions,
} from "./options";
import type { EpisodeSnapshot } from "./types";

/** 缓存属于不可信输入，先收窄对象再访问嵌套字段。 */
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** 业务字符串允许为空，由提交校验判断必填；存储校验只保证可安全读取。 */
function strings(item: Record<string, unknown>, keys: string[]): boolean {
  return keys.every((key) => typeof item[key] === "string");
}
/** 所有时间、坐标和计数必须是有限数值，禁止 NaN 或 Infinity 恢复进入画布。 */
function numbers(item: Record<string, unknown>, keys: string[]): boolean {
  return keys.every(
    (key) => typeof item[key] === "number" && Number.isFinite(item[key]),
  );
}
/** 共享数组检查保留有效空集合，不在恢复时偷偷补回用户删除的动作。 */
function list(value: unknown, check: (item: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(check);
}
/** 限制枚举值到 UI 实际支持的范围。 */
function option(value: unknown, options: readonly string[]): boolean {
  return typeof value === "string" && options.includes(value);
}
/** 问题可以被用户标记处理，定位帧为可选非负数。 */
function issue(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, ["id", "type", "message"]) &&
    option(value.level, ["error", "warning"]) &&
    typeof value.resolved === "boolean" &&
    (value.frame === undefined ||
      (typeof value.frame === "number" &&
        Number.isFinite(value.frame) &&
        value.frame >= 0))
  );
}
/** 交互事件包含可观察帧位置，保留可选的目标关联和主体。 */
function event(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, ["id"]) &&
    option(value.type, eventTypeOptions) &&
    numbers(value, ["frame", "timeMs"]) &&
    (value.targetId === undefined || typeof value.targetId === "string") &&
    (value.actor === undefined || option(value.actor, actorOptions))
  );
}
/** 动作恢复前确保所有面板将读取的字段及嵌套集合完整。 */
function action(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, [
      "id",
      "code",
      "label",
      "description",
      "observableFact",
      "inference",
    ]) &&
    numbers(value, ["startMs", "endMs", "confidence"]) &&
    option(value.actor, actorOptions) &&
    option(value.phase, phaseOptions) &&
    option(value.result, resultOptions) &&
    option(value.visibility, visibilityOptions) &&
    option(value.status, [
      "待标注",
      "待完善",
      "编辑中",
      "已保存",
      "待复核",
      "已完成",
      "已退回",
      "已跳过",
    ]) &&
    list(value.targetIds, (id) => typeof id === "string") &&
    list(value.events, event) &&
    list(value.issues, issue)
  );
}
/** 目标关键帧的坐标以百分比保存，避免重开时目标框越过画面边界。 */
function keyframe(value: unknown): boolean {
  if (!record(value) || !record(value.box)) return false;
  const box = value.box;
  return (
    numbers(value, ["frame", "timeMs"]) &&
    typeof value.visible === "boolean" &&
    numbers(box, ["x", "y", "width", "height"]) &&
    Number(box.x) >= 0 &&
    Number(box.y) >= 0 &&
    Number(box.width) > 0 &&
    Number(box.height) > 0 &&
    Number(box.x) + Number(box.width) <= 100 &&
    Number(box.y) + Number(box.height) <= 100
  );
}
/** 目标空关键帧仍可存为草稿，但提交会阻止缺少有效关键帧的目标。 */
function target(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, ["id", "trackId", "category", "name"]) &&
    option(value.state, targetStateOptions) &&
    numbers(value, ["occlusion"]) &&
    typeof value.truncated === "boolean" &&
    list(value.keyframes, keyframe)
  );
}
/** 完整快照校验；损坏数据由加载错误页反馈，绝不静默覆盖旧快照。 */
export function isEpisodeSnapshot(value: unknown): value is EpisodeSnapshot {
  if (!record(value) || !record(value.episode)) return false;
  const episode = value.episode;
  return (
    (value.savedAt === null ||
      (typeof value.savedAt === "string" &&
        Number.isFinite(Date.parse(value.savedAt)))) &&
    strings(episode, [
      "id",
      "taskName",
      "taskDescription",
      "resolution",
      "annotator",
      "version",
    ]) &&
    numbers(episode, ["durationMs", "fps"]) &&
    Number(episode.durationMs) > 0 &&
    Number(episode.fps) > 0 &&
    episode.scene === "具身智能" &&
    episode.source === "第一视角 RGB 视频" &&
    option(episode.saveState, [
      "已保存",
      "正在保存",
      "保存失败",
      "本地离线编辑",
    ]) &&
    option(episode.qualityState, [
      "未提交",
      "待校验",
      "校验失败",
      "质检中",
      "已通过",
      "已退回",
    ]) &&
    list(episode.actions, action) &&
    list(episode.targets, target) &&
    list(
      episode.media,
      (media) =>
        record(media) &&
        strings(media, ["label"]) &&
        option(media.key, ["rgb", "depth", "trajectory", "joint-state"]) &&
        option(media.type, ["video", "heatmap", "plot", "status"]),
    )
  );
}
