import { getRuleListApi, type RuleListItem } from "@/api/rule";
import { i18n } from "@/locales";

export interface LabelRuleBinding {
  labelId: string;
  enabled: boolean;
  ruleIds: number[];
}

/** 模板文件入口检查规则绑定结构，旧快照缺失此字段保持兼容。 */
export function isLabelRuleBindings(
  value: unknown,
): value is LabelRuleBinding[] {
  return (
    Array.isArray(value) &&
    value.every((item: unknown) => {
      if (!item || typeof item !== "object") return false;
      const row = item as Partial<LabelRuleBinding>;
      return (
        typeof row.labelId === "string" &&
        !!row.labelId.trim() &&
        typeof row.enabled === "boolean" &&
        Array.isArray(row.ruleIds) &&
        row.ruleIds.every((id) => Number.isSafeInteger(id) && id !== 0) &&
        new Set(row.ruleIds).size === row.ruleIds.length
      );
    }) &&
    new Set(value.map((row: LabelRuleBinding) => row.labelId)).size ===
      value.length
  );
}

/**
 * 规则选项与规则管理使用同一API，不能复制独立的名称清单。
 * 逐页读取全部记录，避免首批之外的有效绑定被误判失效。
 * 失败向调用方抛出，不能把失败状态转换成空选项并清空用户绑定。
 */
export async function loadBindingRules(): Promise<RuleListItem[]> {
  const list: RuleListItem[] = [];
  let pageNo = 1,
    total = 0;
  do {
    const response = await getRuleListApi({ pageNo, pageSize: 10000 });
    if (
      String(response.code) !== "0" ||
      !response.data ||
      !Array.isArray(response.data.list)
    )
      throw new Error(
        response.message || i18n.global.t("genericRules.bindings.failed"),
      );
    const rows = response.data.list;
    list.push(...rows);
    total = response.data.total;
    if (!rows.length && list.length < total)
      throw new Error(i18n.global.t("genericRules.bindings.failed"));
    pageNo++;
  } while (list.length < total);
  return list;
}

/**
 * 只检查已启用标签：至少选一条且所有ID当前仍存在。
 * 关闭项保留原答案，允许稍后恢复或手工清理失效ID。
 * 此校验只检查配置完整性，不执行规则或推断属性业务兼容。
 */
export function validEnabledBindings(
  bindings: LabelRuleBinding[],
  rules: RuleListItem[],
): boolean {
  const ids = new Set(rules.map((rule) => rule.id));
  return bindings.every(
    (binding) =>
      !binding.enabled ||
      (binding.ruleIds.length > 0 &&
        binding.ruleIds.every((id) => ids.has(id))),
  );
}

/** 标签复制生成独立数组，后续编辑复制品不会改动原标签配置。 */
export function copyLabelRuleBinding(
  bindings: LabelRuleBinding[],
  from: string,
  to: string,
): LabelRuleBinding[] {
  const original = bindings.find((binding) => binding.labelId === from);
  return original
    ? [
        ...bindings,
        { ...original, labelId: to, ruleIds: [...original.ruleIds] },
      ]
    : bindings;
}
