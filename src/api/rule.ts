import http from "@/api/http";
import type { LabelAttribute } from "./label";
import {
  readGenericRuleState,
  saveGenericRule,
  deleteGenericRule,
} from "./generic-rule-design";
import { i18n } from "@/locales";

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

/** 分页查询可信规则，参数使用后端 pageNo/pageSize 和 ruleType 字段。 */
export async function getRuleListApi(
  params: RuleListParams = {},
): Promise<ApiResponse<RuleListResult>> {
  const state = await readGenericRuleState();
  if (!state.rules.length && !state.deletedIds.length) {
    return (
      await http.get<ApiResponse<RuleListResult>>("/trusted-rules", { params })
    ).data;
  }
  // 覆盖和新增改变分页，先读取真实集合，再统一查询和分页。
  const serverRows: RuleListItem[] = [];
  let pageNo = 1,
    total = 0;
  do {
    const result = (
      await http.get<ApiResponse<RuleListResult>>("/trusted-rules", {
        params: { pageNo, pageSize: 10000 },
      })
    ).data;
    if (
      String(result.code) !== "0" ||
      !result.data ||
      !Array.isArray(result.data.list)
    )
      throw new Error(
        result.message || i18n.global.t("genericRules.loadFailed"),
      );
    serverRows.push(...result.data.list);
    total = result.data.total;
    if (!result.data.list.length) break;
    pageNo++;
  } while (serverRows.length < total);
  const replaced = new Set([
    ...state.rules.map((rule) => rule.id),
    ...state.deletedIds,
  ]);
  const keyword = params.keyword?.trim().toLowerCase();
  const all = [
    ...state.rules,
    ...serverRows.filter((rule) => !replaced.has(rule.id)),
  ].filter(
    (rule) =>
      (!params.ruleType || rule.ruleType === params.ruleType) &&
      (!keyword ||
        [rule.ruleName, rule.ruleDescription].some((value) =>
          value?.toLowerCase().includes(keyword),
        )),
  );
  const current = Math.max(1, params.pageNo ?? 1),
    size = Math.max(1, params.pageSize ?? 10000);
  return {
    code: "0",
    message: "",
    data: {
      pageNo: current,
      pageSize: size,
      total: all.length,
      list: all.slice((current - 1) * size, current * size),
    },
  };
}
/** 查询可信规则详情，返回完整 ruleContent 条件树。 */
export async function getRuleDetailApi(id: number): Promise<ApiResponse<Rule>> {
  const state = await readGenericRuleState();
  const rule = state.rules.find((item) => item.id === id);
  if (rule) return { code: "0", message: "", data: rule };
  if (id < 0 || state.deletedIds.includes(id))
    throw new Error(i18n.global.t("genericRules.notFound"));
  return (await http.get<ApiResponse<Rule>>(`/trusted-rules/${id}`)).data;
}
/** 新增可信规则，提交后端要求的规则基础字段和条件树。 */
export async function createRuleApi(
  input: RuleInput,
): Promise<ApiResponse<Rule>> {
  // TODO 后端接入无标签通用规则协议后替换文件适配，不伪造labelId。
  if (input.genericProperties !== undefined)
    return { code: "0", message: "", data: await saveGenericRule(input) };
  if (input.labelId === undefined)
    throw new Error(i18n.global.t("genericRules.invalid"));
  return (await http.post<ApiResponse<Rule>>("/trusted-rules", input)).data;
}
/** 读取完整规则后复用新建入口，副本获得独立ID且保留全部配置。 */
export async function copyRuleApi(id: number): Promise<ApiResponse<Rule>> {
  const result = await getRuleDetailApi(id);
  if (String(result.code) !== "0" || !result.data)
    throw new Error(result.message || i18n.global.t("genericRules.copyFailed"));
  const rule = result.data;
  return createRuleApi({
    ruleName: `${rule.ruleName}${i18n.global.t("genericRules.copySuffix")}`,
    ruleType: rule.ruleType,
    ruleDescription: rule.ruleDescription,
    ...(rule.genericProperties !== undefined
      ? {
          genericProperties: JSON.parse(JSON.stringify(rule.genericProperties)),
        }
      : { labelId: rule.labelId }),
    ruleContent: JSON.parse(JSON.stringify(rule.ruleContent)),
  });
}

/** 更新可信规则，规则 ID 通过路径传递。 */
export async function updateRuleApi(
  id: number,
  input: RuleUpdate,
): Promise<ApiResponse<Rule>> {
  if (input.genericProperties !== undefined)
    return { code: "0", message: "", data: await saveGenericRule(input, id) };
  if (input.labelId === undefined)
    throw new Error(i18n.global.t("genericRules.invalid"));
  return (await http.put<ApiResponse<Rule>>(`/trusted-rules/${id}`, input))
    .data;
}
/** 逻辑删除可信规则。 */
export async function deleteRuleApi(id: number): Promise<ApiResponse<null>> {
  if (await deleteGenericRule(id))
    return { code: "0", message: "", data: null };
  const state = await readGenericRuleState();
  if (id < 0 || state.deletedIds.includes(id))
    throw new Error(i18n.global.t("genericRules.notFound"));
  return (await http.delete<ApiResponse<null>>(`/trusted-rules/${id}`)).data;
}
