import { i18n } from "@/locales";
import type {
  AttributeValue,
  AttributeValues,
  EmbodiedEpisode,
  QualityIssue,
  WorkbenchAttribute,
  WorkbenchLabel,
  WorkbenchTemplate,
} from "./types";

/**
 * 提取标签已配置的默认答案，返回以属性 ID 为键的独立集合。
 * 枚举取选项默认标记，不自动选择首项；未配置默认值的属性不进入集合。
 * false 与零都是有效默认值，不得通过真值判断丢弃。
 */
export function getAttributeDefaults(label: WorkbenchLabel): AttributeValues {
  const values: AttributeValues = {};
  for (const attribute of label.attributes) {
    if (attribute.type === "enum") {
      const defaults = attribute.children
        .filter((option) => option.isDefault)
        .map((option) => option.value);
      if (defaults.length)
        values[attribute.id] = attribute.optionsMultiple
          ? defaults
          : defaults[0];
    } else if (attribute.defaultValue !== undefined) {
      values[attribute.id] = attribute.defaultValue;
    }
  }
  return values;
}

/**
 * 未填写涵盖 null、undefined、空白文本和空选择集合。
 * false 或零表示已填写，不能与未作答混淆。
 */
function isEmpty(value: AttributeValue): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * 递归检查存储属性的 JSON 结构，undefined 仅表示尚未填写。
 * 拒绝非有限数字、函数和非普通对象，避免恢复后值与界面输入不同。
 * 该检查也供快照边界使用，不要求属性已配置在当前模板中。
 */
export function isAttributeValue(value: unknown): value is AttributeValue {
  if (
    value === undefined ||
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  )
    return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isAttributeValue);
  return (
    typeof value === "object" &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.values(value).every(isAttributeValue)
  );
}

/** 日期采用编辑器的日期文本，拒绝浏览器会自动滚入下月的非法日期。 */
function isDate(value: string): boolean {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : null;
  return (
    !!date &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

/**
 * 检查已填写答案的类型与约束，数字范围包含上下界。
 * 枚举校验实际 value，不使用选项标题或导出名替代。
 * required 的空值判断由调用方负责，只读不跳过提交校验。
 */
function matchesAttribute(
  attribute: WorkbenchAttribute,
  value: AttributeValue,
): boolean {
  switch (attribute.type) {
    case "number":
      return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        (attribute.min === undefined || value >= attribute.min) &&
        (attribute.max === undefined || value <= attribute.max)
      );
    case "boolean":
      return typeof value === "boolean";
    case "text":
      return typeof value === "string";
    case "date":
      return typeof value === "string" && isDate(value);
    case "enum": {
      const allowed = new Set(attribute.children.map((option) => option.value));
      return attribute.optionsMultiple
        ? Array.isArray(value) &&
            value.every((item) => typeof item === "string" && allowed.has(item))
        : typeof value === "string" && allowed.has(value);
    }
    case "json":
      return isAttributeValue(value);
  }
}

/**
 * 校验给定标签的答案，返回 attribute:<ID> 与本地化原因。
 * 可选属性留空不报错；已填写值必须符合类型、枚举和范围。
 * 不在校验时写入默认值，保留用户主动清空的状态。
 */
export function validateTemplateAttributes(
  label: WorkbenchLabel,
  values: AttributeValues,
): { field: string; message: string }[] {
  return label.attributes.flatMap((attribute) => {
    const value = values[attribute.id];
    const empty = isEmpty(value);
    const rule = empty
      ? attribute.required
        ? "required"
        : undefined
      : matchesAttribute(attribute, value)
        ? undefined
        : "invalidValue";
    return rule
      ? [
          {
            field: `attribute:${attribute.id}`,
            message: i18n.global.t(
              `embodiedWorkbench.nextUi.template.${rule}`,
              { name: attribute.displayName },
            ),
          },
        ]
      : [];
  });
}

/**
 * 校验对象身份、已关联对象的模板属性、片段引用及整段属性，返回可导航问题。
 * 纯动作无需创建目标；已删除标签的答案仍保留，由界面明确提示更换类别。
 * targetId 定位对象，全局属性用 global:<labelID>:attribute:<ID> 定位。
 */
export function validateEpisodeTemplate(
  episode: EmbodiedEpisode,
  template: WorkbenchTemplate,
): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const targetIds = new Set<string>();
  const actions = episode.actions.filter((item) => item.status !== "已跳过");
  const isOpenVocabulary =
    episode.embodiedMode === "open-vocabulary" ||
    template.embodiedMode === "open-vocabulary";
  // 开放词表模式不绑定闭合动作标签与段内模板属性，由开放语义规则校验动词与 Narration。
  if (template.editorKind === "embodied" && !isOpenVocabulary) {
    for (const action of actions) {
      const label = template.labels.find(
        (item) => item.scope === "segment" && item.id === action.labelId,
      );
      if (!label) {
        issues.push({
          id: `${action.id}-template-label`,
          actionId: action.id,
          type: "动作语义",
          level: "error",
          field: "labelId",
          resolved: false,
          message: i18n.global.t(
            "embodiedWorkbench.nextUi.template.unknownAction",
            { code: action.code },
          ),
        });
        continue;
      }
      for (const issue of validateTemplateAttributes(
        label,
        action.attributes ?? {},
      ))
        issues.push({
          ...issue,
          id: `${action.id}-${issue.field}`,
          actionId: action.id,
          type: "动作语义",
          level: "error",
          resolved: false,
        });
    }
  }
  const linkedTargetIds = new Set(
    actions.flatMap((action) => action.targetIds),
  );
  for (const target of episode.targets) {
    if (targetIds.has(target.id)) {
      issues.push({
        id: `${target.id}-duplicate`,
        type: "目标框",
        level: "error",
        message: i18n.global.t(
          "embodiedWorkbench.nextUi.template.duplicateTarget",
          { name: target.name },
        ),
        targetId: target.id,
        field: "id",
        resolved: false,
      });
    }
    targetIds.add(target.id);
    // 解除关联只保留全局身份，不要求补齐当前结果未使用对象的类别或属性。
    if (!linkedTargetIds.has(target.id)) continue;
    const label =
      target.labelId === undefined
        ? template.labels.find((item) => item.displayName === target.category)
        : template.labels.find((item) => item.id === target.labelId);
    if (!label) {
      issues.push({
        id: `${target.id}-label`,
        type: "目标框",
        level: "error",
        message: i18n.global.t(
          "embodiedWorkbench.nextUi.template.unknownLabel",
          { name: target.name },
        ),
        targetId: target.id,
        field: "labelId",
        resolved: false,
      });
      continue;
    }
    for (const issue of validateTemplateAttributes(
      label,
      target.attributes ?? {},
    )) {
      issues.push({
        ...issue,
        id: `${target.id}-attribute-${issue.field}`,
        type: "目标框",
        level: "error",
        targetId: target.id,
        resolved: false,
      });
    }
  }
  // 只检查有效片段的引用；已跳过片段保留原始历史关联。
  for (const action of actions) {
    for (const id of action.targetIds) {
      if (!targetIds.has(id))
        issues.push({
          // 与常规校验共用问题 ID，父层合并结果时只保留一个缺失对象提示。
          id: `${action.id}-${id}-keyframe`,
          type: "目标框",
          level: "error",
          message: i18n.global.t(
            "embodiedWorkbench.nextUi.template.missingTarget",
            { code: action.code },
          ),
          actionId: action.id,
          targetId: id,
          field: "targetIds",
          resolved: false,
        });
    }
  }
  for (const label of template.globalLabels) {
    for (const issue of validateTemplateAttributes(
      label,
      episode.globalAttributes?.[label.id] ?? {},
    )) {
      issues.push({
        ...issue,
        id: `global-${label.id}-${issue.field}`,
        type: "动作语义",
        level: "error",
        field: `global:${label.id}:${issue.field}`,
        resolved: false,
      });
    }
  }
  return issues;
}
