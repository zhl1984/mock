import type { PromptStructurePreview } from "./prompt-preview-types";

// 限制服务返回结构及示例的递归深度和总节点数，拒绝而非截断无效结果。
const MAX_DEPTH = 12;
const MAX_NODES = 5000;
type RecordValue = Record<string, unknown>;
interface Budget {
  remaining: number;
}

/** 只接受 JSON 记录，不把数组、类实例或空值当作字段配置。 */
function record(value: unknown): value is RecordValue {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

/** 可见文案必须包含非空白内容；不修改返回文本自身。 */
function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/** 可选字段缺省合法，出现时必须满足契约，null不能冒充未提供。 */
function optional(
  value: RecordValue,
  key: string,
  validate: (item: unknown) => boolean,
): boolean {
  return (
    !Object.prototype.hasOwnProperty.call(value, key) || validate(value[key])
  );
}

/** 计数在递归之前完成，共享预算同时约束宽结构及循环引用。 */
function enter(depth: number, budget: Budget): boolean {
  return depth <= MAX_DEPTH && --budget.remaining >= 0;
}

/** 枚举只允许 JSON 标量；示例允许 JSON 嵌套，null和空字符串完整保留。 */
function scalar(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

/** 示例只做安全 JSON 校验，不解释业务类别或坐标规则。 */
function json(value: unknown, depth: number, budget: Budget): boolean {
  if (!enter(depth, budget)) return false;
  if (scalar(value)) return true;
  if (Array.isArray(value))
    return value.every((item) => json(item, depth + 1, budget));
  return (
    record(value) &&
    Object.values(value).every((item) => json(item, depth + 1, budget))
  );
}

/** 字段类型是后端可见说明，保留联合类型、枚举和任意字段名称。 */
function field(value: unknown, depth: number, budget: Budget): boolean {
  return (
    enter(depth, budget) &&
    record(value) &&
    text(value.name) &&
    text(value.type) &&
    optional(value, "path", text) &&
    optional(value, "description", text) &&
    optional(value, "required", (item) => typeof item === "boolean") &&
    optional(
      value,
      "enumValues",
      (items) =>
        Array.isArray(items) &&
        items.every((item) => enter(depth + 1, budget) && scalar(item)),
    ) &&
    optional(value, "example", (item) => json(item, depth + 1, budget)) &&
    optional(
      value,
      "children",
      (items) =>
        Array.isArray(items) &&
        items.every((item) => field(item, depth + 1, budget)),
    )
  );
}

/** 分组只声明展示标题及字段列表，不限制任意输出应有哪些分组。 */
function section(value: unknown, budget: Budget): boolean {
  return (
    enter(0, budget) &&
    record(value) &&
    text(value.title) &&
    optional(value, "path", text) &&
    optional(value, "description", text) &&
    Array.isArray(value.fields) &&
    value.fields.every((item) => field(item, 1, budget))
  );
}

/** 保留模型给出的全部警告与错误，拒绝不明严重级别或不可显示消息。 */
function issue(value: unknown, budget: Budget): boolean {
  return (
    enter(0, budget) &&
    record(value) &&
    (value.severity === "warning" || value.severity === "error") &&
    text(value.message) &&
    optional(value, "path", text)
  );
}

/** 成功业务码仍须校验完整模型响应；任何错误均由调用方明确失败。 */
export function isPromptStructurePreview(
  value: unknown,
): value is PromptStructurePreview {
  const budget: Budget = { remaining: MAX_NODES };
  return (
    record(value) &&
    value.source === "model" &&
    typeof value.systemConfigVersion === "number" &&
    Number.isSafeInteger(value.systemConfigVersion) &&
    value.systemConfigVersion > 0 &&
    (value.outputType === "object" ||
      value.outputType === "array" ||
      value.outputType === "text" ||
      value.outputType === "unknown") &&
    Array.isArray(value.sections) &&
    value.sections.every((item) => section(item, budget)) &&
    Array.isArray(value.rules) &&
    value.rules.every((item) => enter(0, budget) && text(item)) &&
    Array.isArray(value.issues) &&
    value.issues.every((item) => issue(item, budget))
  );
}
