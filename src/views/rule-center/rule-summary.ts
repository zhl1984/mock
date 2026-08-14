import type { RuleLogic, RuleOperator } from "@/api/rule";

type Translate = (key: string) => string;
type ReadonlyRuleValue =
  | string
  | number
  | boolean
  | readonly (string | number | boolean)[];
type ReadonlyConditionGroup = {
  readonly logic: RuleLogic;
  readonly conditions: readonly {
    readonly labelAttributeId: number;
    readonly operator: RuleOperator;
    readonly value: ReadonlyRuleValue;
  }[];
};
export type RuleSummarySource = {
  readonly type: "while" | "then";
  readonly then: ReadonlyConditionGroup;
  readonly while?: ReadonlyConditionGroup;
};

/** 将规则值转换为列表摘要文案，数组使用顿号连接，布尔值使用国际化文案。 */
function formatRuleValue(
  value: ReadonlyRuleValue,
  translate: Translate,
): string {
  if (Array.isArray(value)) {
    return value.map((item) => formatRuleValue(item, translate)).join("、");
  }
  if (typeof value === "boolean") {
    return translate(
      `ruleCenter.modal.conditionPanel.boolean.${String(value)}`,
    );
  }
  return String(value);
}

/** 格式化单组条件，并根据 AND/OR 使用“且”或“或”连接。 */
function formatConditionGroup(
  group: ReadonlyConditionGroup,
  propertyNames: ReadonlyMap<number, string>,
  translate: Translate,
): string {
  const connector = translate(
    `ruleCenter.conditionSummary.logic.${group.logic}`,
  );
  return group.conditions
    .map((condition) => {
      const propertyName = propertyNames.get(condition.labelAttributeId)!;
      const operator = translate(
        `ruleCenter.modal.conditionPanel.operators.${condition.operator}`,
      );
      return `${propertyName} ${operator} ${formatRuleValue(condition.value, translate)}`;
    })
    .join(` ${connector} `);
}

/** 按规则类型生成列表条件约束摘要，通用规则不展示箭头。 */
export function formatRuleSummary(
  rule: RuleSummarySource,
  labelName: string,
  propertyNames: ReadonlyMap<number, string>,
  translate: Translate,
): string {
  const thenSummary = formatConditionGroup(rule.then, propertyNames, translate);
  if (rule.type === "then") return `${thenSummary}`;
  const whileSummary = formatConditionGroup(
    rule.while!,
    propertyNames,
    translate,
  );
  return `${whileSummary} → ${thenSummary}`;
}
