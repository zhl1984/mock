import * as mock from "@/mock/configuration/rules";

import type { LabelAttribute } from "./label";

export type RuleType = "WHILE_THEN" | "THEN";
export type RuleLogic = "AND" | "OR";
export type RuleOperator =
  | "EQUALS"
  | "NOT_EQUALS"
  | "IN"
  | "NOT_IN"
  | "GREATER_THAN"
  | "LESS_THAN";
export type RuleValue =
  | string
  | number
  | boolean
  | Array<string | number | boolean>;
export type RuleConditionItem = {
  labelAttributeId: number;
  operator: RuleOperator;
  value: RuleValue;
  attributeName?: string;
};
export type RuleConditionGroup = {
  logic: RuleLogic;
  conditions: RuleConditionItem[];
};
export type RuleContent = {
  then: RuleConditionGroup;
  while?: RuleConditionGroup;
};
export type RuleListItem = {
  id: number;
  ruleName: string;
  ruleType: RuleType;
  labelId?: number;
  labelName?: string;
  ruleDescription: string | null;
  conditionSummary: string;
};
export type Rule = RuleListItem & {
  ruleContent: RuleContent;
  genericProperties?: LabelAttribute[];
};
export type RuleInput = {
  /** 通用属性由规则持有，暂写UI文件，不能发送给旧标签规则接口。 */
  genericProperties?: LabelAttribute[];
  ruleName: string;
  ruleType: RuleType;
  labelId?: number;
  ruleDescription?: string | null;
  ruleContent: RuleContent;
};
export type RuleUpdate = RuleInput;
export type RuleListParams = {
  keyword?: string;
  ruleType?: RuleType;
  pageNo?: number;
  pageSize?: number;
};
export type RuleListResult = {
  pageNo: number;
  pageSize: number;
  total: number;
  list: RuleListItem[];
};
export type ApiResponse<T> = { code: string; message: string; data: T };

/** 分页查询规则，按名称、说明及规则类型筛选。 */
export async function getRuleListApi(
  params: RuleListParams = {},
): Promise<ApiResponse<RuleListResult>> {
  return mock.listRules(params);
}
/** 查询完整规则和条件树。 */
export async function getRuleDetailApi(id: number): Promise<ApiResponse<Rule>> {
  return mock.getRule(id);
}
/** 新建可信规则。 */
export async function createRuleApi(
  input: RuleInput,
): Promise<ApiResponse<Rule>> {
  return mock.saveRule(input);
}
/** 复制完整配置并分配独立 ID。 */
export async function copyRuleApi(id: number): Promise<ApiResponse<Rule>> {
  return mock.copyRule(id);
}
/** 更新规则内容。 */
export async function updateRuleApi(
  id: number,
  input: RuleUpdate,
): Promise<ApiResponse<Rule>> {
  return mock.saveRule(input, id);
}
/** 删除指定规则。 */
export async function deleteRuleApi(id: number): Promise<ApiResponse<null>> {
  return mock.removeRule(id);
}
