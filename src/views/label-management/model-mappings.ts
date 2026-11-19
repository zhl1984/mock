import {
  MODEL_OUTPUT_LABELS_MOCK,
  type ModelOutputAttribute,
} from "@/api/label-template-editor";
import type { LabelEditorItem, LabelModelMatch } from "./editor-model";

export type LabelEnumMatch = { optionId: string; modelValue: string };
export type LabelAttributeMatch = {
  attributeId: string;
  modelAttribute: string;
  enumMatches?: LabelEnumMatch[];
};

/** 根据已选模型标签取得其属性集合，空选择及历史失效标签不生成属性。 */
export function getModelAttributes(
  modelLabel?: string,
): ModelOutputAttribute[] {
  return (
    MODEL_OUTPUT_LABELS_MOCK.find((label) => label.value === modelLabel)
      ?.attributes ?? []
  );
}

/** JSON及旧草稿边界只接收结构完整的新字段，不影响已有标签级映射。 */
export function normalizeAttributeMatches(
  value: unknown,
): LabelAttributeMatch[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== "object") return [];
    const match = entry as Partial<LabelAttributeMatch>;
    if (
      typeof match.attributeId !== "string" ||
      typeof match.modelAttribute !== "string"
    )
      return [];
    const result: LabelAttributeMatch = {
      attributeId: match.attributeId,
      modelAttribute: match.modelAttribute,
    };
    // 枚举关系独立校验，损坏的子项不使整份历史模板无法打开。
    if (Array.isArray(match.enumMatches)) {
      result.enumMatches = match.enumMatches.flatMap((entry: unknown) => {
        if (!entry || typeof entry !== "object") return [];
        const item = entry as Partial<LabelEnumMatch>;
        return typeof item.optionId === "string" &&
          typeof item.modelValue === "string"
          ? [{ optionId: item.optionId, modelValue: item.modelValue }]
          : [];
      });
    }
    return [result];
  });
}

/** 删除失效ID或类型已变的关系；使用稳定ID，名称调整不影响已有匹配。 */
export function reconcileAttributeMatches(
  label: LabelEditorItem,
  match: LabelModelMatch,
): LabelAttributeMatch[] {
  const modelAttributes = getModelAttributes(match.modelLabel);
  return (match.attributeMatches ?? []).flatMap((mapping) => {
    const attribute = label.attributes.find(
      (item) => item.id === mapping.attributeId,
    );
    const model = modelAttributes.find(
      (item) => item.id === mapping.modelAttribute,
    );
    if (!attribute || !model || attribute.type !== model.type) return [];
    const result: LabelAttributeMatch = {
      attributeId: attribute.id,
      modelAttribute: model.id,
    };
    // 非枚举属性永远不携带枚举关系；枚举只保留两侧仍存在的值。
    if (attribute.type === "enum") {
      result.enumMatches = (mapping.enumMatches ?? []).filter(
        (entry) =>
          attribute.children.some((option) => option.id === entry.optionId) &&
          model.options?.some((option) => option.value === entry.modelValue),
      );
    }
    return [result];
  });
}

/** 保留未配置新字段的旧快照形状，增量同步已配置的属性与枚举关系。 */
export function reconcileModelMatches(
  labels: LabelEditorItem[],
  matches: LabelModelMatch[],
): LabelModelMatch[] {
  return matches
    .filter((match) => labels.some((label) => label.id === match.labelId))
    .map((match) => {
      if (match.attributeMatches === undefined) return match;
      const label = labels.find((item) => item.id === match.labelId)!;
      return {
        ...match,
        attributeMatches: reconcileAttributeMatches(label, match),
      };
    });
}

/** 保存前拒绝同一层内的重复来源或目标，旧导入数据不能绕过下拉框禁选。 */
export function hasDuplicateAttributeMatches(
  matches: LabelModelMatch[],
): boolean {
  const duplicated = (values: string[]) =>
    new Set(values).size !== values.length;
  return matches.some((match) => {
    const attributes = match.attributeMatches ?? [];
    return (
      duplicated(attributes.map((item) => item.attributeId)) ||
      duplicated(attributes.map((item) => item.modelAttribute)) ||
      attributes.some((item) => {
        const enums = item.enumMatches ?? [];
        return (
          duplicated(enums.map((entry) => entry.optionId)) ||
          duplicated(enums.map((entry) => entry.modelValue))
        );
      })
    );
  });
}
