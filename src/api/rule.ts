/** 规则的业务形态：while 表示“当…则…”，then 表示仅配置“则…”。 */
export type RuleType = "while" | "then";

/** 条件之间的逻辑关系。 */
export type RuleLogic = "AND" | "OR";

/** 条件项支持的比较运算符。 */
export type RuleOperator =
  | "EQUALS"
  | "NOT_EQUALS"
  | "IN"
  | "NOT_IN"
  | "GREATER_THAN"
  | "LESS_THAN";

/** 条件项的对标值，单值可为文本或数字，集合值用于 IN/NOT_IN。 */
export type RuleValue =
  | string
  | number
  | boolean
  | Array<string | number | boolean>;

/** 单条标签属性约束。 */
export type RuleConditionItem = {
  labelAttributeId: number;
  operator: RuleOperator;
  value: RuleValue;
};

/** 一组通过 AND/OR 连接的约束条件。 */
export type RuleConditionGroup = {
  logic: RuleLogic;
  conditions: RuleConditionItem[];
};

type RuleBase = {
  id: number | null;
  name: string;
  description: string;
  labelId: number;
  then: RuleConditionGroup;
};

/** “当…则…”规则，同时包含触发条件和结果约束。 */
export type WhileRule = RuleBase & {
  type: "while";
  while: RuleConditionGroup;
};

/** 仅配置“则…”约束的规则。 */
export type ThenRule = RuleBase & {
  type: "then";
  while?: never;
};

/** 规则实体，按 type 自动区分 while/then 结构。 */
export type Rule = WhileRule | ThenRule;

/** 新增规则参数，ID 由服务端生成。 */
export type RuleInput = Omit<Rule, "id">;

/** 规则更新参数，ID 通过路径参数传递。 */
export type RuleUpdate = RuleInput;

import utils from "@/utils";

export const RULE_DEFAULT_PAGE = 1;
export const RULE_DEFAULT_PAGE_SIZE = 10;
export type RuleListParams = {
  keyword?: string;
  page?: number;
  pageSize?: number;
};
export type RuleListResult = {
  list: Rule[];
  total: number;
  page: number;
  pageSize: number;
};
const createMockConditionGroup = (): RuleConditionGroup => ({
  logic: "AND",
  conditions: [{ labelAttributeId: 1001, operator: "EQUALS", value: "mock" }],
});

// 静态规则列表与 API mock 共用相同 ID，确保页面增删改均经过接口层。
let mockRules: Rule[] = [
  {
    id: 1,
    name: "Lung-RADS分级规则1",
    type: "while",
    description: "Lung-RADS 规则",
    labelId: 1,
    while: createMockConditionGroup(),
    then: createMockConditionGroup(),
  },
  {
    id: 2,
    name: "Lung-RADS分级规则2",
    type: "while",
    description: "Lung-RADS 规则",
    labelId: 1,
    while: createMockConditionGroup(),
    then: createMockConditionGroup(),
  },
  {
    id: 3,
    name: "实性模糊结节分级约束",
    type: "while",
    description: "结节分级约束",
    labelId: 1,
    while: createMockConditionGroup(),
    then: createMockConditionGroup(),
  },
  {
    id: 4,
    name: "血流评估结果完整性",
    type: "while",
    description: "血流评估约束",
    labelId: 1,
    while: createMockConditionGroup(),
    then: createMockConditionGroup(),
  },
  {
    id: 5,
    name: "可疑征象分级一致性",
    type: "while",
    description: "可疑征象约束",
    labelId: 1,
    while: createMockConditionGroup(),
    then: createMockConditionGroup(),
  },
  {
    id: 6,
    name: "可疑淋巴结位置完整性",
    type: "while",
    description: "淋巴结位置约束",
    labelId: 2,
    while: createMockConditionGroup(),
    then: createMockConditionGroup(),
  },
];
let nextRuleId = 7;
function cloneRule(rule: Rule): Rule {
  return utils.cloneDeep(rule);
}
function normalizeListParams(params: RuleListParams = {}) {
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 10;
  if (!Number.isInteger(page) || page < 1)
    throw new Error("Page must be a positive integer");
  if (!Number.isInteger(pageSize) || pageSize < 1)
    throw new Error("Page size must be a positive integer");
  return {
    keyword: params.keyword?.trim().toLocaleLowerCase() ?? "",
    page,
    pageSize,
  };
}
function normalizeRuleInput(input: RuleInput): RuleInput {
  if (!input.name.trim()) throw new Error("Rule name is required");
  if (!input.description.trim())
    throw new Error("Rule description is required");
  if (!Number.isInteger(input.labelId))
    throw new Error("Rule labelId is required");
  if (!input.then.conditions.length)
    throw new Error("Rule then conditions are required");
  if (input.type === "while" && !input.while?.conditions.length)
    throw new Error("Rule while conditions are required");
  return utils.cloneDeep({
    ...input,
    name: input.name.trim(),
    description: input.description.trim(),
  });
}
/** 查询规则列表，支持关键词过滤和分页。 */
export async function getRuleListApi(
  params: RuleListParams = {},
): Promise<RuleListResult> {
  const { keyword, page, pageSize } = normalizeListParams(params);
  const filtered = keyword
    ? mockRules.filter((rule) =>
        JSON.stringify(rule).toLocaleLowerCase().includes(keyword),
      )
    : mockRules;
  const start = (page - 1) * pageSize;
  return {
    list: utils.cloneDeep(filtered.slice(start, start + pageSize)),
    total: filtered.length,
    page,
    pageSize,
  };
}
/** 查询规则详情。 */
export async function getRuleDetailApi(id: number): Promise<Rule> {
  const rule = mockRules.find((item) => item.id === id);
  if (!rule) throw new Error(`Rule not found: ${id}`);
  return cloneRule(rule);
}
/** 创建规则并生成数字 ID。 */
export async function createRuleApi(input: RuleInput): Promise<Rule> {
  const rule = { id: nextRuleId++, ...normalizeRuleInput(input) } as Rule;
  mockRules = [rule, ...mockRules];
  return cloneRule(rule);
}
/** 更新规则。 */
export async function updateRuleApi(
  id: number,
  input: RuleUpdate,
): Promise<Rule> {
  const index = mockRules.findIndex((item) => item.id === id);
  if (index < 0) throw new Error(`Rule not found: ${id}`);
  const current = mockRules[index]!;
  const updated = {
    id,
    ...normalizeRuleInput({ ...input, type: current.type }),
  } as Rule;
  mockRules = mockRules.map((item, currentIndex) =>
    currentIndex === index ? updated : item,
  );
  return cloneRule(updated);
}
/** 删除规则。 */
export async function deleteRuleApi(id: number): Promise<void> {
  if (!mockRules.some((item) => item.id === id))
    throw new Error(`Rule not found: ${id}`);
  mockRules = mockRules.filter((item) => item.id !== id);
}
