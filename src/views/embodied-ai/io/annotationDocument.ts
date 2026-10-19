import { parseAnnotationConfig } from "../annotationConfig";
import { clipErrors, validBox } from "../domain/clips";
import { validateFrameTable, validFrameRange } from "../domain/frames";
import type {
  AnnotationEpisode,
  AnnotationTask,
  BoundingBox,
  ClipAnnotation,
  FrameTable,
  MediaDescriptor,
  TaskSnapshot,
} from "../domain/model";

export interface AnnotationDocument {
  documentType: "dei-episode-annotation";
  schemaVersion: 2;
  exportedAt: string;
  task: Omit<AnnotationTask, "episodeIds" | "revision">;
  episode: AnnotationEpisode;
  timeOrigin: "first-presented-frame";
  coordinates: "normalized-display-image";
  validation: { clipId: string; issues: string[] }[];
}
type RecordValue = Record<string, unknown>;

/**
 * 外部 JSON 始终从 unknown 校验，不通过类型断言直接信任导入内容。
 * 数组也属于 JS object，必须单独排除以避免属性检查误放行。
 */
function record(value: unknown, path: string): RecordValue {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`${path}: expected object`);
  return value as RecordValue;
}
/** 标识和文本分开约束，草稿允许业务文本为空但 ID 不可为空。 */
function text(value: unknown, path: string, nonempty = false): string {
  if (typeof value !== "string" || (nonempty && !value.trim()))
    throw new Error(`${path}: expected string`);
  return value;
}
/** 所有时间和 revision 均要求安全整数，避免回导后精度已丢失。 */
function integer(value: unknown, path: string, minimum = 0): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < minimum
  )
    throw new Error(`${path}: invalid integer`);
  return value;
}
/** 数组结构错误不能被默认空数组掩盖，合法空标注需显式声明。 */
function array(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${path}: expected array`);
  return value;
}
/** 稳定 ID 用于实体关联，重复 ID 必须在应用前拒绝。 */
function unique(ids: string[], path: string): void {
  if (new Set(ids).size !== ids.length)
    throw new Error(`${path}: duplicate ID`);
}
/** 帧索引保存真实呈现时间，连续关系和末帧持续时间都需校验。 */
function parseFrames(value: unknown): FrameTable {
  const input = record(value, "frameTable");
  const table = {
    timescale: integer(input.timescale, "timescale", 1),
    frames: array(input.frames, "frames").map((item, index) => {
      const frame = record(item, `frames[${index}]`);
      return {
        ptsTicks: integer(frame.ptsTicks, "ptsTicks"),
        durationTicks: integer(frame.durationTicks, "durationTicks", 1),
      };
    }),
  };
  validateFrameTable(table);
  return table;
}
/**
 * 媒体描述不接收对象 URL 或路径；完整指纹在关联真实文件后复核。
 * 仅选取契约字段，外部未知属性不会进入本地数据。
 * 指纹字符串合法不等于媒体身份已经验证，关联步骤仍须读取原文件。
 */
function parseMedia(value: unknown): MediaDescriptor {
  const input = record(value, "media");
  if (input.fingerprintAlgorithm !== "chunked-sha256-v1")
    throw new Error("Unsupported fingerprint algorithm");
  const fingerprint = text(input.fingerprint, "fingerprint");
  if (!/^[a-f0-9]{64}$/.test(fingerprint))
    throw new Error("Invalid fingerprint");
  const fileName = text(input.fileName, "fileName", true);
  if (/[\\/]/.test(fileName))
    throw new Error("Media filename must not contain a path");
  return {
    fileName,
    fingerprintAlgorithm: "chunked-sha256-v1",
    fingerprint,
    size: integer(input.size, "size", 1),
    lastModified: integer(input.lastModified, "lastModified"),
    width: integer(input.width, "width", 1),
    height: integer(input.height, "height", 1),
    codec: text(input.codec, "codec", true),
    frameTable: parseFrames(input.frameTable),
  };
}
/** 空框可作为草稿；非空框必须是规范化的有限几何数据。 */
function parseBox(value: unknown): BoundingBox | null {
  if (value === null) return null;
  const values = array(value, "bbox");
  if (
    values.length !== 4 ||
    !values.every((item) => typeof item === "number" && Number.isFinite(item))
  )
    throw new Error("Invalid bbox");
  const box = values as BoundingBox;
  if (!validBox(box)) throw new Error("Bbox outside image");
  return box;
}
/**
 * 缺少业务必填项允许草稿，结构错误、越界帧和错误 ticks 一律拒绝。
 * 没有关键帧时不允许保留有效框，避免框被错误关联到后续任意图像。
 * none/unspecified 不允许隐含目标，防止 UI 与导出解释相反。
 * 确认版本可以旧于编辑版本，此时保留为未确认草稿。
 */
function parseClip(value: unknown, table: FrameTable): ClipAnnotation {
  const input = record(value, "clip");
  const startFrame = integer(input.startFrame, "startFrame");
  const endFrameExclusive = integer(
    input.endFrameExclusive,
    "endFrameExclusive",
  );
  if (!validFrameRange(table, startFrame, endFrameExclusive))
    throw new Error("Invalid clip range");
  let keyframe: ClipAnnotation["keyframe"] = null;
  if (input.keyframe !== null) {
    const key = record(input.keyframe, "keyframe");
    keyframe = {
      index: integer(key.index, "keyframe.index"),
      ptsTicks: integer(key.ptsTicks, "keyframe.ptsTicks"),
    };
    if (
      keyframe.index < startFrame ||
      keyframe.index >= endFrameExclusive ||
      table.frames[keyframe.index]?.ptsTicks !== keyframe.ptsTicks
    )
      throw new Error("Keyframe reference does not match source frame");
  }
  const targetMode = input.targetMode;
  if (
    targetMode !== "objects" &&
    targetMode !== "none" &&
    targetMode !== "unspecified"
  )
    throw new Error("Invalid target mode");
  const targets = array(input.targets, "targets").map((item) => {
    const target = record(item, "target");
    return {
      id: text(target.id, "target.id", true),
      name: text(target.name, "target.name"),
      classValue: text(target.classValue, "target.classValue"),
      bbox: parseBox(target.bbox),
    };
  });
  if (targetMode !== "objects" && targets.length)
    throw new Error("Target mode conflicts with objects");
  if (!keyframe && targets.some((target) => target.bbox))
    throw new Error("Box requires a keyframe");
  unique(
    targets.map((target) => target.id),
    "targets",
  );
  const editRevision = integer(input.editRevision, "editRevision");
  const confirmedRevision =
    input.confirmedRevision === null
      ? null
      : integer(input.confirmedRevision, "confirmedRevision");
  if (confirmedRevision !== null && confirmedRevision > editRevision)
    throw new Error("Confirmation revision exceeds edit revision");
  return {
    id: text(input.id, "clip.id", true),
    startFrame,
    endFrameExclusive,
    keyframe,
    targetMode,
    targets,
    actionValue: text(input.actionValue, "actionValue"),
    reasoning: text(input.reasoning, "reasoning"),
    editRevision,
    confirmedRevision,
  };
}

/**
 * v2 回导入口；显式拒绝旧 30Hz 格式，不能把旧时间伪装成源帧。
 * 返回新对象，任何校验失败都不会修改原任务或待导入对象。
 * validation 为重算结果，不相信文件中提供的布尔完成标记。
 * 本层不执行覆盖操作；同 ID 和共享任务冲突交给 importPlan 预览。
 * 旧 v1 的显式兼容复核流程尚未接入，不能宣称已支持迁移。
 */
export function parseAnnotationDocument(value: unknown): AnnotationDocument {
  const input = record(value, "document");
  if (
    input.schemaVersion !== 2 ||
    input.documentType !== "dei-episode-annotation"
  )
    throw new Error(
      "Unsupported annotation version; legacy files require explicit review",
    );
  if (
    input.timeOrigin !== "first-presented-frame" ||
    input.coordinates !== "normalized-display-image"
  )
    throw new Error("Unsupported time or coordinate space");
  const taskInput = record(input.task, "task");
  const task: AnnotationDocument["task"] = {
    id: text(taskInput.id, "task.id", true),
    name: text(taskInput.name, "task.name"),
    description: text(taskInput.description, "task.description"),
    config: parseAnnotationConfig(taskInput.config),
    configRevision: integer(taskInput.configRevision, "configRevision"),
  };
  const episodeInput = record(input.episode, "episode");
  const media = parseMedia(episodeInput.media);
  const clips = array(episodeInput.clips, "clips").map((clip) =>
    parseClip(clip, media.frameTable),
  );
  unique(
    clips.map((clip) => clip.id),
    "clips",
  );
  unique(
    clips.flatMap((clip) => clip.targets.map((target) => target.id)),
    "episode targets",
  );
  const episode: AnnotationEpisode = {
    id: text(episodeInput.id, "episode.id", true),
    taskId: text(episodeInput.taskId, "episode.taskId", true),
    name: text(episodeInput.name, "episode.name"),
    media,
    clips,
  };
  // 可选边界向后兼容旧v2文档；只接收合法、唯一的内部真实帧。
  if (episodeInput.splitFrames !== undefined) {
    const cuts = array(episodeInput.splitFrames, "splitFrames").map((value) =>
      integer(value, "splitFrame", 1),
    );
    if (
      cuts.some((value) => value >= media.frameTable.frames.length) ||
      new Set(cuts).size !== cuts.length
    )
      throw new Error("Invalid split frame boundaries");
    episode.splitFrames = cuts.sort((a, b) => a - b);
  }
  if (episodeInput.source !== undefined) {
    const source = record(episodeInput.source, "episode.source");
    if (source.schemaVersion !== 1 && source.schemaVersion !== 2)
      throw new Error("Invalid source version");
    episode.source = {
      taskId: text(source.taskId, "source.taskId", true),
      episodeId: text(source.episodeId, "source.episodeId", true),
      schemaVersion: source.schemaVersion,
    };
  }
  if (episode.taskId !== task.id)
    throw new Error("Episode task reference mismatch");
  const validation = clips.map((clip) => ({
    clipId: clip.id,
    issues: clipErrors(clip, media.frameTable, task.config),
  }));
  for (const issue of validation) {
    // 外部完成标记必须重新校验；草稿和失效枚举仍保留原值。
    if (issue.issues.length)
      clips.find((clip) => clip.id === issue.clipId)!.confirmedRevision = null;
  }
  const exportedAt = text(input.exportedAt, "exportedAt", true);
  if (!Number.isFinite(Date.parse(exportedAt)))
    throw new Error("Invalid export timestamp");
  return {
    documentType: "dei-episode-annotation",
    schemaVersion: 2,
    exportedAt,
    task,
    episode,
    timeOrigin: "first-presented-frame",
    coordinates: "normalized-display-image",
    validation,
  };
}

/**
 * 导出当前草稿副本；不会确认片段，也不会更改持久化状态。
 * 仅携带当前 Episode 和解释它所需的任务配置，不导出其他成果。
 * 复用解析校验阻止 Infinity/NaN 被 JSON.stringify 静默变为 null。
 * 下载文件成功与否由浏览器交互层处理，生成对象不等于落盘成功。
 */
export function exportAnnotationDocument(
  snapshot: TaskSnapshot,
  episodeId: string,
  now = new Date(),
): AnnotationDocument {
  const episode = snapshot.episodes.find((item) => item.id === episodeId);
  if (
    !episode ||
    episode.taskId !== snapshot.task.id ||
    !snapshot.task.episodeIds.includes(episodeId)
  )
    throw new Error("Episode not in task");
  const { id, name, description, config, configRevision } = snapshot.task;
  return parseAnnotationDocument({
    documentType: "dei-episode-annotation",
    schemaVersion: 2,
    exportedAt: now.toISOString(),
    task: { id, name, description, config, configRevision },
    episode,
    timeOrigin: "first-presented-frame",
    coordinates: "normalized-display-image",
  });
}
