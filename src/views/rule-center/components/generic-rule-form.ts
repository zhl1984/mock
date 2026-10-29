import {
  getLabelDetailApi,
  type LabelAttribute,
  type LabelAttributeValueType,
} from "@/api/label";
import type { LabelEditorAttribute } from "@/components/AttributeEditor/types";
import type { Rule } from "@/api/rule";
import {
  createConditionValueModel,
  resetConditionItem,
  type ConditionFormGroup,
} from "./rule-condition-panel";
import { i18n } from "@/locales";

/** 只转换规则与现有编辑器的字段，枚举默认值/说明仍由共享组件维护。 */
export function toAttributeEditor(
  properties: LabelAttribute[],
): LabelEditorAttribute[] {
  return properties.map((property) => {
    const defaults = Array.isArray(property.config.defaultValue)
      ? property.config.defaultValue
      : [property.config.defaultValue];
    const raw = property.config.defaultValue;
    return {
      id: String(property.id),
      displayName: property.attributeName,
      exportName: property.attributeName,
      type: property.config.valueType.toLowerCase() as LabelEditorAttribute["type"],
      required: property.config.required,
      readonly: property.config.readOnly,
      optionsMultiple: property.optionsMultiple === true,
      unit: property.config.constraint.unit ?? "",
      min: property.config.constraint.min ?? undefined,
      max: property.config.constraint.max ?? undefined,
      maxLength: property.config.constraint.maxLength ?? undefined,
      minDate: property.config.constraint.minDate ?? undefined,
      maxDate: property.config.constraint.maxDate ?? undefined,
      defaultValue:
        property.config.valueType === "ENUM"
          ? undefined
          : typeof raw === "object" && raw !== null
            ? JSON.stringify(raw, null, 2)
            : (raw as LabelEditorAttribute["defaultValue"]),
      children: (property.config.constraint.options ?? []).map(
        (option, index) => ({
          id: option.editorId ?? `${property.id}-option-${index}`,
          displayName: option.label,
          exportName: option.value,
          value: option.value,
          description: option.description ?? "",
          isDefault: defaults.includes(option.value),
        }),
      ),
    };
  });
}

/** 共享组件的草稿转回原规则结构，保留工具绑定和未编辑的其他接口字段。 */
export function fromAttributeEditor(
  attributes: LabelEditorAttribute[],
  previous: LabelAttribute[],
): LabelAttribute[] {
  return attributes.map((attribute, index) => {
    const old = previous.find(
      (property) => String(property.id) === attribute.id,
    );
    const sameType = old?.config.valueType.toLowerCase() === attribute.type;
    const selected = attribute.children
      .filter((option) => option.isDefault)
      .map((option) => option.value);
    return {
      ...old,
      id: Number(attribute.id),
      attributeName: attribute.displayName,
      sortOrder: old?.sortOrder ?? index,
      toolBindings: old?.toolBindings ?? [],
      optionsMultiple:
        attribute.type === "enum" ? attribute.optionsMultiple : undefined,
      config: {
        ...(old?.config ?? {}),
        valueType: attribute.type.toUpperCase() as LabelAttributeValueType,
        required: attribute.required,
        readOnly: attribute.readonly,
        defaultValue:
          attribute.type === "enum"
            ? attribute.optionsMultiple
              ? selected
              : selected[0]
            : attribute.defaultValue,
        constraint: {
          ...(sameType ? old?.config.constraint : {}),
          min: attribute.min,
          max: attribute.max,
          unit: attribute.unit,
          maxLength: attribute.maxLength,
          minDate: attribute.minDate,
          maxDate: attribute.maxDate,
          options:
            attribute.type === "enum"
              ? attribute.children.map((option) => ({
                  editorId: option.id,
                  value: option.value,
                  label: option.displayName,
                  description: option.description,
                }))
              : undefined,
        },
      },
    };
  });
}

/**
 * 旧规则仅在迁移读取时访问原标签，通用规则直接使用自身属性。
 * 全部被引用的ID都必须存在，缺失时不能调用原转换器静默丢弃条件。
 * 返回独立JSON副本，后续编辑不修改详情接口或用户已保存的原对象。
 */
export async function loadRuleProperties(
  rule: Rule,
): Promise<LabelAttribute[]> {
  const properties =
    rule.genericProperties !== undefined
      ? (JSON.parse(JSON.stringify(rule.genericProperties)) as LabelAttribute[])
      : rule.labelId !== undefined
        ? (await getLabelDetailApi(rule.labelId)).attributes
        : [];
  const conditions = [
    ...rule.ruleContent.then.conditions,
    ...(rule.ruleContent.while?.conditions ?? []),
  ];
  if (
    conditions.some(
      (condition) =>
        !properties.some(
          (property) => property.id === condition.labelAttributeId,
        ),
    )
  )
    throw new Error(i18n.global.t("genericRules.loadFailed"));
  return properties;
}

/**
 * 属性删除只清空对应条件，不删除整条条件行，便于用户重新选择。
 * 类型变更重建值控件并清空运算符；同类型改名保留原答案。
 * 两个条件面板分别调用，互不修改另一组条件或属性定义。
 */
export function reconcileRuleProperties(
  group: ConditionFormGroup,
  previous: LabelAttribute[],
  next: LabelAttribute[],
): ConditionFormGroup {
  return {
    ...group,
    conditions: group.conditions.map((condition) => {
      if (condition.labelAttributeId === undefined) return condition;
      const property = next.find(
        (item) => item.id === condition.labelAttributeId,
      );
      if (!property) return resetConditionItem();
      const old = previous.find((item) => item.id === property.id);
      if (old?.config.valueType !== property.config.valueType)
        return {
          ...resetConditionItem(property.id),
          valueModel: createConditionValueModel(property.config.valueType),
        };
      // 等值答案随枚举模式转换；集合比较不受开关影响。
      if (
        property.config.valueType === "ENUM" &&
        old?.optionsMultiple !== property.optionsMultiple &&
        condition.operator !== "IN" &&
        condition.operator !== "NOT_IN" &&
        condition.valueModel?.kind === "enum"
      ) {
        const value = condition.valueModel.value;
        const nextValue = property.optionsMultiple
          ? value === undefined || Array.isArray(value)
            ? value
            : [value]
          : Array.isArray(value)
            ? value.length === 1
              ? value[0]
              : undefined
            : value;
        return {
          ...condition,
          valueModel: { kind: "enum" as const, value: nextValue },
        };
      }
      return condition;
    }),
  };
}
