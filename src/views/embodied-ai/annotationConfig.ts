export interface AnnotationOption {
  value: string;
  label: string;
}
export interface AnnotationConfig {
  actionNames: AnnotationOption[];
  targetClasses: AnnotationOption[];
  frequentActions: string[];
}
/** 验证本地或未来后端配置；完整通过后才可替换当前枚举。 */
export function parseAnnotationConfig(input: unknown): AnnotationConfig {
  if (!input || typeof input !== "object")
    throw new Error("配置必须是 JSON 对象");
  const data = input as Record<string, unknown>;
  /** 字符串可用于简单 POC，对象形式支持稳定枚举值和中文名称分离。 */
  function options(value: unknown, field: string): AnnotationOption[] {
    if (!Array.isArray(value) || !value.length)
      throw new Error(`${field} 必须是非空数组`);
    const result = value.map((item: unknown) => {
      const option =
        typeof item === "string" ? { value: item, label: item } : item;
      if (!option || typeof option !== "object")
        throw new Error(`${field} 的选项格式无效`);
      const row = option as Record<string, unknown>;
      if (
        typeof row.value !== "string" ||
        !row.value.trim() ||
        typeof row.label !== "string" ||
        !row.label.trim()
      )
        throw new Error(`${field} 的 value 和 label 必须为非空字符串`);
      return { value: row.value.trim(), label: row.label.trim() };
    });
    if (new Set(result.map((item) => item.value)).size !== result.length)
      throw new Error(`${field} 包含重复枚举值`);
    return result;
  }
  const actionNames = options(data.actionNames, "actionNames");
  const targetClasses = options(data.targetClasses, "targetClasses");
  const frequent =
    data.frequentActions ?? actionNames.slice(0, 6).map((item) => item.value);
  if (
    !Array.isArray(frequent) ||
    !frequent.every(
      (value: unknown) =>
        typeof value === "string" &&
        actionNames.some((item) => item.value === value),
    ) ||
    new Set(frequent).size !== frequent.length
  )
    throw new Error("frequentActions 必须引用有效且不重复的动作枚举值");
  return { actionNames, targetClasses, frequentActions: frequent };
}
