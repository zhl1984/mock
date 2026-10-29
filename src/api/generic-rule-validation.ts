import type { LabelAttribute } from "./label";
import type { RuleInput, RuleConditionGroup, RuleValue } from "./rule";

/** 规则文件是外部输入，读取字段前先限制为普通对象。 */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * 校验通用属性定义；ID只在当前规则内有意义，不代表后端标签属性ID。
 * 名称按去除首尾空格后的值判重，枚举的显示名称和值分别判重。
 * 校验只返回是否合法，不删除损坏记录，也不替用户填入默认属性。
 */
export function validGenericProperties(
  value: unknown,
): value is LabelAttribute[] {
  if (!Array.isArray(value) || !value.length) return false;
  const ids = new Set<number>(),
    names = new Set<string>();
  return value.every((item: unknown) => {
    if (
      !record(item) ||
      !Number.isSafeInteger(item.id) ||
      Number(item.id) <= 0 ||
      typeof item.attributeName !== "string" ||
      !item.attributeName.trim() ||
      !record(item.config)
    )
      return false;
    const name = item.attributeName.trim();
    if (ids.has(Number(item.id)) || names.has(name)) return false;
    ids.add(Number(item.id));
    names.add(name);
    const config = item.config;
    if (
      !["NUMBER", "TEXT", "DATE", "BOOLEAN", "ENUM", "JSON"].includes(
        String(config.valueType),
      ) ||
      !record(config.constraint) ||
      typeof config.required !== "boolean" ||
      typeof config.readOnly !== "boolean" ||
      !Array.isArray(item.toolBindings) ||
      typeof item.sortOrder !== "number"
    )
      return false;
    if (config.valueType !== "ENUM")
      return validConfiguration(item as unknown as LabelAttribute);
    if (
      item.optionsMultiple !== undefined &&
      typeof item.optionsMultiple !== "boolean"
    )
      return false;
    const options = config.constraint.options;
    if (!Array.isArray(options) || !options.length) return false;
    const values = new Set<string>(),
      labels = new Set<string>();
    const validOptions = options.every((option: unknown) => {
      if (
        !record(option) ||
        typeof option.value !== "string" ||
        !option.value.trim() ||
        typeof option.label !== "string" ||
        !option.label.trim() ||
        values.has(option.value.trim()) ||
        labels.has(option.label.trim())
      )
        return false;
      values.add(option.value.trim());
      labels.add(option.label.trim());
      return true;
    });
    return (
      validOptions && validConfiguration(item as unknown as LabelAttribute)
    );
  });
}

/**
 * 检查单值及集合内每个成员的实际类型，保留0、false和文本false的区别。
 * 日期必须是真实日历日，JSON仍以原文保存，格式非法不能进入已保存结果。
 * 枚举按稳定value匹配，显示名称变更不影响原条件值。
 */
function validValue(
  value: unknown,
  property: LabelAttribute,
): value is RuleValue {
  if (Array.isArray(value))
    return (
      value.length > 0 &&
      value.every(
        (item: unknown) => !Array.isArray(item) && validValue(item, property),
      )
    );
  switch (property.config.valueType) {
    case "NUMBER":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        (property.config.constraint.min == null ||
          value >= property.config.constraint.min) &&
        (property.config.constraint.max == null ||
          value <= property.config.constraint.max)
      );
    case "BOOLEAN":
      return typeof value === "boolean";
    case "ENUM":
      return (
        property.config.constraint.options?.some(
          (item) => item.value === value,
        ) ?? false
      );
    case "DATE": {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
      const date = new Date(`${value}T00:00:00.000Z`);
      return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value &&
        (!property.config.constraint.minDate ||
          value >= property.config.constraint.minDate) &&
        (!property.config.constraint.maxDate ||
          value <= property.config.constraint.maxDate)
      );
    }
    case "JSON":
      if (typeof value !== "string") return false;
      try {
        JSON.parse(value);
        return true;
      } catch {
        return false;
      }
    default:
      return (
        typeof value === "string" &&
        !!value.trim() &&
        (property.config.constraint.maxLength == null ||
          value.length <= property.config.constraint.maxLength)
      );
  }
}

/**
 * 独立核对日历日期，同时用于范围边界和默认值。
 * 日期按UTC构造后回转字符串核对，拒绝自动滚动到下月的非法日。
 * 这里只处理日期，不把本机时区或夏令时带入规则比较。
 */
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/**
 * 默认值与范围须符合类型，不能因控件未显示错误而保存无效配置。
 * 无默认值是合法状态，0和false仍保留；必填不等于必须设置默认值。
 */
function validConfiguration(property: LabelAttribute): boolean {
  const { valueType, constraint, defaultValue } = property.config;
  if (valueType === "NUMBER") {
    if (
      [constraint.min, constraint.max].some(
        (value) =>
          value != null &&
          (typeof value !== "number" || !Number.isFinite(value)),
      )
    )
      return false;
    if (
      constraint.min != null &&
      constraint.max != null &&
      constraint.min > constraint.max
    )
      return false;
    if (constraint.unit != null && typeof constraint.unit !== "string")
      return false;
  }
  if (
    valueType === "TEXT" &&
    constraint.maxLength != null &&
    (!Number.isSafeInteger(constraint.maxLength) || constraint.maxLength < 0)
  )
    return false;
  if (valueType === "DATE") {
    if (
      [constraint.minDate, constraint.maxDate].some(
        (value) => value != null && value !== "" && !validDate(value),
      )
    )
      return false;
    if (
      constraint.minDate &&
      constraint.maxDate &&
      constraint.minDate > constraint.maxDate
    )
      return false;
  }
  if (defaultValue == null) return true;
  if (valueType === "ENUM") {
    if (!Array.isArray(constraint.options)) return false;
    if (Array.isArray(defaultValue) !== (property.optionsMultiple === true))
      return false;
    if (Array.isArray(defaultValue) && !defaultValue.length) return true;
  } else if (Array.isArray(defaultValue) && valueType !== "JSON") return false;
  // JSON界面保留原文，兼容旧接口已经解析为对象的默认值。
  if (valueType === "JSON") {
    try {
      return validValue(
        typeof defaultValue === "string"
          ? defaultValue
          : JSON.stringify(defaultValue),
        property,
      );
    } catch {
      return false;
    }
  }
  if (valueType === "TEXT" && defaultValue === "") return true;
  return validValue(defaultValue, property);
}

/**
 * 条件只允许引用本规则的属性，列表外ID不能绕过界面禁用状态。
 * 属于/不属于使用非空集合，其他运算符使用单值，与现有控件契约一致。
 * 不改写原始条件，调用方可保留用户草稿并提示修正。
 */
export function validGenericGroup(
  value: unknown,
  properties: LabelAttribute[],
): value is RuleConditionGroup {
  if (
    !record(value) ||
    !["AND", "OR"].includes(String(value.logic)) ||
    !Array.isArray(value.conditions) ||
    !value.conditions.length
  )
    return false;
  return value.conditions.every((item: unknown) => {
    if (
      !record(item) ||
      ![
        "EQUALS",
        "NOT_EQUALS",
        "IN",
        "NOT_IN",
        "GREATER_THAN",
        "LESS_THAN",
      ].includes(String(item.operator))
    )
      return false;
    const property = properties.find(
      (attribute) => attribute.id === item.labelAttributeId,
    );
    if (!property) return false;
    // 成员关系运算符必须使用非空数组，其余运算符只能使用单值。
    const multiple =
      item.operator === "IN" ||
      item.operator === "NOT_IN" ||
      (property.config.valueType === "ENUM" &&
        property.optionsMultiple === true);
    if (Array.isArray(item.value) !== multiple) return false;
    if (
      (item.operator === "GREATER_THAN" || item.operator === "LESS_THAN") &&
      !["NUMBER", "DATE"].includes(property.config.valueType)
    )
      return false;
    return validValue(item.value, property);
  });
}

/**
 * 文件读取和业务保存共用完整契约，防止损坏文件进入表单。
 * THEN规则只检查实际生效的then；WHILE_THEN还必须有完整while。
 * 标签关联由模版持有，这里不要求也不生成任何标签ID。
 */
export function validGenericRuleInput(
  value: unknown,
): value is RuleInput & { genericProperties: LabelAttribute[] } {
  if (
    !record(value) ||
    typeof value.ruleName !== "string" ||
    !value.ruleName.trim() ||
    !["WHILE_THEN", "THEN"].includes(String(value.ruleType)) ||
    !validGenericProperties(value.genericProperties) ||
    !record(value.ruleContent)
  )
    return false;
  return (
    (value.ruleDescription == null ||
      typeof value.ruleDescription === "string") &&
    validGenericGroup(value.ruleContent.then, value.genericProperties) &&
    (value.ruleType !== "WHILE_THEN" ||
      validGenericGroup(value.ruleContent.while, value.genericProperties))
  );
}
