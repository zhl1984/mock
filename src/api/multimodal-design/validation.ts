import type { DesignState } from "./types";

/**
 * 普通JSON对象才能作为业务记录；不把空值或数组当作记录恢复。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
/**
 * 数值边界只接受有限数；业务正整数规则由配置准入进一步检查。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function number(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
/**
 * 必需集合显式存在，损坏项不能在加载时静默丢弃。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function list(value: unknown, validate: (item: unknown) => boolean): boolean {
  return Array.isArray(value) && value.every(validate);
}
/**
 * 字符串不自动从null、数值或其他对象强制转换。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function text(value: unknown): value is string {
  return typeof value === "string";
}
/**
 * 工具取值与本轮已确认的空间范围一致。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function tool(value: unknown): boolean {
  return ["rectangle", "polygon", "point", "skeleton"].includes(String(value));
}
/**
 * 三种输入模式独立，未知模式不能访问不存在的样例集合。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function mode(value: unknown): boolean {
  return ["image", "frames", "clips"].includes(String(value));
}
/**
 * 可选快照结构保持旧数据兼容，一旦提供就必须完整可读。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function optional(
  value: unknown,
  validate: (item: unknown) => boolean,
): boolean {
  return value === undefined || validate(value);
}

/**
 * 配置先验证可安全读取的结构，业务必填与兼容由准入报告。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function config(value: unknown): boolean {
  if (!record(value)) return false;
  return (
    [
      "projectName",
      "datasetId",
      "modelId",
      "prompt",
      "skeletonPoints",
      "skeletonEdges",
      "inheritSourceId",
      "referenceSourceId",
      "owner",
      "annotator",
    ].every((key) => text(value[key])) &&
    mode(value.inputMode) &&
    ["text", "structured"].includes(String(value.outputFormat)) &&
    ["batchSize", "frameInterval", "clipDuration", "reviewLevels"].every(
      (key) => number(value[key]),
    ) &&
    list(value.tools, tool) &&
    list(value.reviewers, text) &&
    list(
      value.fields,
      (item) =>
        record(item) &&
        text(item.id) &&
        text(item.name) &&
        ["text", "number", "enum"].includes(String(item.type)) &&
        typeof item.required === "boolean" &&
        text(item.options),
    ) &&
    list(
      value.categories,
      (item) =>
        record(item) &&
        text(item.id) &&
        text(item.name) &&
        text(item.attributes),
    ) &&
    list(
      value.mappings,
      (item) => record(item) && text(item.source) && text(item.target),
    )
  );
}

/**
 * 对象结果与原始几何快照共用结构检查；几何有效性由当前规范判断。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function objects(value: unknown): boolean {
  return list(
    value,
    (item) =>
      record(item) &&
      ["id", "trackId", "category", "attributes"].every((key) =>
        text(item[key]),
      ) &&
      tool(item.tool) &&
      typeof item.inherited === "boolean" &&
      list(
        item.points,
        (point) =>
          Array.isArray(point) && point.length === 2 && point.every(number),
      ),
  );
}

/**
 * 原始快照只包含语义和对象，避免递归或损坏快照绕过加载检查。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function original(value: unknown): boolean {
  return record(value) && text(value.semantic) && objects(value.objects);
}

/**
 * 素材、语义、几何和可选版本字段读取前校验，不补造丢失的原始事实。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function sample(value: unknown): boolean {
  if (!record(value)) return false;
  return (
    [
      "id",
      "name",
      "videoId",
      "clipId",
      "image",
      "error",
      "semantic",
      "originalSemantic",
    ].every((key) => text(value[key])) &&
    number(value.time) &&
    ["pending", "success", "failed"].includes(String(value.status)) &&
    objects(value.objects) &&
    optional(value.mediaVersion, text) &&
    optional(value.clipStart, number) &&
    optional(value.clipEnd, number) &&
    optional(value.original, original)
  );
}

/**
 * 编辑范围使用零基闭区间；实际片段归属由操作时的业务校验保证。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function range(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((item) => Number.isInteger(item) && item >= 0) &&
    value[0] <= value[1]
  );
}

/**
 * 修订历史可读取旧记录，但新增的原值、新值、范围和审核上下文必须完整。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function history(value: unknown): boolean {
  return list(
    value,
    (item) =>
      record(item) &&
      ["id", "at", "actor", "action", "batchId"].every((key) =>
        text(item[key]),
      ) &&
      optional(item.reviewLevel, number) &&
      optional(item.configVersion, number) &&
      optional(item.reason, text) &&
      optional(item.scope, (scope) =>
        ["frame", "range", "clip"].includes(String(scope)),
      ) &&
      optional(item.range, range) &&
      optional(item.changes, (changes) =>
        list(
          changes,
          (change) =>
            record(change) &&
            text(change.sampleId) &&
            sample(change.before) &&
            sample(change.after) &&
            record(change.before) &&
            record(change.after) &&
            change.sampleId === change.before.id &&
            change.sampleId === change.after.id,
        ),
      ),
  );
}

/**
 * 发布结果可携带冻结审核历史；旧结果缺少历史不在加载时伪造。
 * @param value 未经业务读取的JSON值。
 * @returns 仅报告结构是否可安全读取，不修改原值或吞掉损坏内容。
 */
function published(value: unknown): boolean {
  return (
    record(value) &&
    ["id", "batchId", "project", "publishedAt"].every((key) =>
      text(value[key]),
    ) &&
    number(value.configVersion) &&
    number(value.version) &&
    config(value.config) &&
    list(value.samples, sample) &&
    optional(value.history, history)
  );
}

/** 验证完整快照和新增可选结构，损坏时明确报错并保留已有文件。 */
export function isDesignState(value: unknown): value is DesignState {
  if (
    !record(value) ||
    value.schema !== 1 ||
    !Number.isInteger(value.revision) ||
    !Number.isInteger(value.configVersion) ||
    !config(value.config) ||
    !record(value.sampleSets)
  )
    return false;
  const trial = value.trial;
  if (
    trial !== null &&
    (!record(trial) ||
      !text(trial.fingerprint) ||
      typeof trial.confirmed !== "boolean" ||
      !list(trial.issues, text) ||
      !text(trial.semantic) ||
      !optional(trial.samples, (items) => list(items, sample)))
  )
    return false;
  const sets = value.sampleSets;
  return (
    ["image", "frames", "clips"].every((key) => list(sets[key], sample)) &&
    list(
      value.models,
      (item) =>
        record(item) &&
        text(item.id) &&
        text(item.name) &&
        list(item.modes, mode) &&
        list(item.tools, tool) &&
        typeof item.tracking === "boolean" &&
        number(item.maxFrames),
    ) &&
    list(
      value.sources,
      (item) =>
        record(item) &&
        ["id", "name", "project"].every((key) => text(item[key])) &&
        number(item.version) &&
        ["published", "pending"].includes(String(item.status)) &&
        ["traditional", "multimodal"].includes(String(item.kind)) &&
        typeof item.aligned === "boolean" &&
        list(item.fields, text) &&
        optional(item.samples, (items) => list(items, sample)) &&
        optional(item.inputMode, mode),
    ) &&
    list(
      value.batches,
      (item) =>
        record(item) &&
        text(item.id) &&
        text(item.name) &&
        number(item.configVersion) &&
        config(item.config) &&
        [
          "ready",
          "running",
          "stopped",
          "generated",
          "review",
          "rework",
          "published",
        ].includes(String(item.status)) &&
        number(item.reviewLevel) &&
        text(item.rejection) &&
        list(item.samples, sample),
    ) &&
    list(value.published, published) &&
    history(value.history)
  );
}
