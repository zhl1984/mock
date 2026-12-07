import type {
  ApiResponse,
  Rule,
  RuleInput,
  RuleListParams,
  RuleListResult,
} from "@/api/rule";
import {
  deleteGenericRule,
  readGenericRuleState,
  saveGenericRule,
} from "@/api/generic-rule-design";
import { i18n } from "@/locales";
import { createLocalSnapshot } from "@/mock/shared/local-snapshot";
import utils from "@/utils";
import { matches, pageOf } from "./collection";
import { getInitialLabel, getLabel } from "./labels";

const labeled = new Map<number, Rule>();
for (let labelId = 1; labelId <= 24; labelId++) {
  const label = getInitialLabel(labelId);
  const condition = {
    labelAttributeId: labelId * 10,
    attributeName: "已确认",
    operator: "EQUALS" as const,
    value: true,
  };
  const id = 99 + labelId;
  labeled.set(id, {
    id,
    ruleName: `${label.labelName}确认规则`,
    labelId,
    labelName: label.labelName,
    ruleType: labelId % 2 ? "THEN" : "WHILE_THEN",
    ruleDescription: labelId % 4 ? `核对${label.labelName}标注结果` : null,
    conditionSummary: "已确认 = 是",
    ruleContent: {
      then: { logic: "AND", conditions: [condition] },
      ...(labelId % 2
        ? {}
        : { while: { logic: "OR", conditions: [condition] } }),
    },
  });
}
const initialCatalog = { rules: [...labeled.values()], nextId: 124 };
type Catalog = typeof initialCatalog;
const catalog = createLocalSnapshot(
  "labeled-rules-v1",
  initialCatalog,
  (value): value is Catalog => {
    const record = value as Partial<Catalog> | null;
    return (
      Array.isArray(record?.rules) &&
      Number.isSafeInteger(record.nextId) &&
      record.rules.every(
        (row) =>
          Number.isSafeInteger(row?.id) &&
          typeof row.ruleName === "string" &&
          Array.isArray(row.ruleContent?.then?.conditions),
      )
    );
  },
);

/** 保留规则调用方读取的业务响应。 */
function success<T>(data: T): ApiResponse<T> {
  return { code: "0", message: "", data };
}

/** 合并现有通用规则和标签规则，然后执行筛选及分页。 */
export async function listRules(
  params: RuleListParams,
): Promise<ApiResponse<RuleListResult>> {
  const [state, local] = await Promise.all([
    readGenericRuleState(),
    catalog.read(),
  ]);
  const hidden = new Set([
    ...state.deletedIds,
    ...state.rules.map(({ id }) => id),
  ]);
  const rows = [
    ...state.rules,
    ...local.rules.filter(({ id }) => !hidden.has(id)),
  ].filter(
    (row) =>
      (!params.ruleType || params.ruleType === row.ruleType) &&
      matches(params.keyword, row.ruleName, row.ruleDescription),
  );
  return success(pageOf(rows, params.pageNo, params.pageSize, 10000));
}

/** 查询完整规则，优先保留现有通用规则对旧 ID 的覆盖。 */
export async function getRule(id: number): Promise<ApiResponse<Rule>> {
  const [state, local] = await Promise.all([
    readGenericRuleState(),
    catalog.read(),
  ]);
  const row =
    state.rules.find((item) => item.id === id) ??
    local.rules.find((item) => item.id === id);
  if (!row || state.deletedIds.includes(id))
    throw new Error(i18n.global.t("genericRules.notFound"));
  return success(utils.cloneDeep(row));
}

/** 按规则类型保存现有配置和条件树。 */
export async function saveRule(
  input: RuleInput,
  id?: number,
): Promise<ApiResponse<Rule>> {
  const previous = id === undefined ? undefined : (await getRule(id)).data;
  if (input.genericProperties !== undefined)
    return success(await saveGenericRule(input, id));
  const ruleName = input.ruleName.trim();
  if (
    !ruleName ||
    input.labelId === undefined ||
    previous?.genericProperties !== undefined ||
    !input.ruleContent.then.conditions.length ||
    (input.ruleType === "WHILE_THEN" &&
      !input.ruleContent.while?.conditions.length)
  )
    throw new Error(i18n.global.t("genericRules.invalid"));
  const label = await getLabel(input.labelId);
  return catalog.update((state) => {
    const index =
      id === undefined ? -1 : state.rules.findIndex((rule) => rule.id === id);
    if (id !== undefined && index === -1)
      throw new Error(i18n.global.t("genericRules.notFound"));
    const row: Rule = {
      ...utils.cloneDeep(input),
      id: id ?? state.nextId++,
      ruleName,
      labelName: label.labelName,
      ruleDescription: input.ruleDescription?.trim() || null,
      conditionSummary: input.ruleContent.then.conditions
        .map(
          (item) =>
            item.attributeName ??
            label.attributes.find(
              (attribute) => attribute.id === item.labelAttributeId,
            )?.attributeName ??
            String(item.labelAttributeId),
        )
        .join("、"),
    };
    if (index === -1) state.rules.push(row);
    else state.rules[index] = row;
    return success(utils.cloneDeep(row));
  });
}

/** 按现有命名约定复制完整规则并独立分配 ID。 */
export async function copyRule(id: number): Promise<ApiResponse<Rule>> {
  const { data: rule } = await getRule(id);
  return saveRule({
    ...rule,
    ruleName: `${rule.ruleName}${i18n.global.t("genericRules.copySuffix")}`,
  });
}

/** 删除规则及旧标签规则的映射。 */
export async function removeRule(id: number): Promise<ApiResponse<null>> {
  await getRule(id);
  if (!(await deleteGenericRule(id))) {
    await catalog.update((state) => {
      state.rules = state.rules.filter((row) => row.id !== id);
    });
  }
  return success(null);
}
