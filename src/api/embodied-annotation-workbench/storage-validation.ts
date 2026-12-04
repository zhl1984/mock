import {
  actorOptions,
  phaseOptions,
  resultOptions,
  targetStateOptions,
  eventTypeOptions,
} from "./options";
import type { EpisodeSnapshot } from "./types";
import { isEmbodiedVideo } from "./task-media";
import { isAttributeValue } from "./template-values";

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
/** 属性是按 ID 存储的递归 JSON 映射，不接受数组冒充属性集合。 */
function attributes(value: unknown): boolean {
  return record(value) && Object.values(value).every(isAttributeValue);
}
/** 自定义扩展属性仅接受字符串键值对，防止非法类型写入草稿快照。 */
function customAttributes(value: unknown): boolean {
  return (
    record(value) &&
    Object.values(value).every((item) => typeof item === "string")
  );
}
/** 迁移新增的定位字段保持可选，但存在时必须是可用的字符串。 */
function optionalStrings(
  value: Record<string, unknown>,
  keys: string[],
): boolean {
  return keys.every(
    (key) => value[key] === undefined || typeof value[key] === "string",
  );
}
/**
 * 恢复人工问题及新增定位字段，定位帧仍为可选非负数。
 * 存储不删除旧多模态或事件问题，由当前界面的业务校验筛选。
 */
function issue(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, ["id", "type", "message"]) &&
    option(value.level, ["error", "warning"]) &&
    typeof value.resolved === "boolean" &&
    optionalStrings(value, ["actionId", "targetId", "field"]) &&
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
function cameraView(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, ["id", "label", "url"]) &&
    option(value.role, ["head", "left_wrist", "right_wrist", "third_person"]) &&
    (value.viewportCrop === undefined ||
      option(value.viewportCrop, ["full", "left_wrist", "right_wrist"]))
  );
}
function gripperPoint(value: unknown): boolean {
  return (
    record(value) &&
    numbers(value, ["timeMs", "left", "right"]) &&
    Number(value.timeMs) >= 0 &&
    Number(value.left) >= 0 &&
    Number(value.left) <= 1 &&
    Number(value.right) >= 0 &&
    Number(value.right) <= 1
  );
}
/** 动作恢复前确保所有面板将读取的字段及嵌套集合完整。 */
function action(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, ["id", "code", "label", "description", "observableFact"]) &&
    optionalStrings(value, ["labelId", "verb", "narration", "failReason"]) &&
    (value.qualityStatus === undefined ||
      option(value.qualityStatus, ["valid", "failed", "skip"])) &&
    (value.source === undefined || option(value.source, ["manual", "ai"])) &&
    (value.attributes === undefined || attributes(value.attributes)) &&
    (value.customAttributes === undefined ||
      customAttributes(value.customAttributes)) &&
    numbers(value, ["startMs", "endMs"]) &&
    option(value.actor, actorOptions) &&
    option(value.phase, phaseOptions) &&
    option(value.result, resultOptions) &&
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
    (value.targetFrameExclusions === undefined ||
      (record(value.targetFrameExclusions) &&
        Object.values(value.targetFrameExclusions).every((frames) =>
          list(
            frames,
            (frame) =>
              typeof frame === "number" &&
              Number.isInteger(frame) &&
              frame >= 0,
          ),
        ))) &&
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
    (value.associated === undefined || typeof value.associated === "boolean") &&
    numbers(box, ["x", "y", "width", "height"]) &&
    Number(box.x) >= 0 &&
    Number(box.y) >= 0 &&
    Number(box.width) > 0 &&
    Number(box.height) > 0 &&
    Number(box.x) + Number(box.width) <= 100 &&
    Number(box.y) + Number(box.height) <= 100
  );
}
/**
 * 目标空关键帧可存为草稿，由提交校验阻止不完整目标。
 * 新模板身份和属性保持可选，旧快照不需要预先迁移才能读取。
 */
function target(value: unknown): boolean {
  return (
    record(value) &&
    strings(value, ["id", "trackId", "category", "name"]) &&
    optionalStrings(value, ["labelId", "cameraId"]) &&
    (value.roleKind === undefined ||
      option(value.roleKind, ["effector", "object"])) &&
    (value.source === undefined || option(value.source, ["manual", "ai"])) &&
    (value.attributes === undefined || attributes(value.attributes)) &&
    (value.customAttributes === undefined ||
      customAttributes(value.customAttributes)) &&
    option(value.state, targetStateOptions) &&
    numbers(value, ["occlusion"]) &&
    typeof value.truncated === "boolean" &&
    list(value.keyframes, keyframe)
  );
}
/**
 * 完整快照边界检查，损坏数据由加载错误页反馈而非被种子覆盖。
 * 新任务语义与全局属性仅在存在时检查，旧快照继续有效。
 * 这里只检查可安全恢复的结构，不以业务必填规则阻止保存草稿。
 */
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
    (episode.video === undefined || isEmbodiedVideo(episode.video)) &&
    numbers(episode, ["durationMs", "fps"]) &&
    Number(episode.durationMs) > 0 &&
    Number(episode.fps) > 0 &&
    episode.scene === "具身智能" &&
    episode.source === "第一视角 RGB 视频" &&
    optionalStrings(episode, ["taskNote", "environment"]) &&
    (episode.embodiedMode === undefined ||
      option(episode.embodiedMode, ["sop", "open-vocabulary"])) &&
    (episode.episodeRating === undefined ||
      option(episode.episodeRating, ["A", "B", "C"])) &&
    (episode.cameras === undefined || list(episode.cameras, cameraView)) &&
    (episode.gripperSeries === undefined ||
      list(episode.gripperSeries, gripperPoint)) &&
    (episode.objectLexicon === undefined ||
      list(episode.objectLexicon, (word) => typeof word === "string")) &&
    (episode.taskOutcome === undefined ||
      option(episode.taskOutcome, ["已完成", "未完成", "无法判断"])) &&
    (episode.globalAttributes === undefined ||
      (record(episode.globalAttributes) &&
        Object.values(episode.globalAttributes).every(attributes))) &&
    (episode.customAttributes === undefined ||
      customAttributes(episode.customAttributes)) &&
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

/** 剔除未绑定模板的旧补充字段及其问题定位，其他标注和原保存时间保持。 */
export function removeUnboundSupplement(
  snapshot: EpisodeSnapshot,
): EpisodeSnapshot {
  const cleaned = structuredClone(snapshot);
  for (const item of cleaned.episode.actions) {
    // 旧客户端或已有文件可能仍携带已移除字段，不能继续传回存储。
    if (record(item)) {
      delete item.visibility;
      delete item.confidence;
      delete item.inference;
    }
    item.issues = item.issues.filter(
      (problem) =>
        !["visibility", "confidence", "inference"].includes(
          problem.field ?? "",
        ),
    );
  }
  return cleaned;
}
