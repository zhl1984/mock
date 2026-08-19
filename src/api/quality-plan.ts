import utils from "@/utils";

export type QualityPlanScope = "full" | "sample";

// 执行方式和分配方式由字典驱动，当前只有一个选项，但不在模型层锁死未来取值。
export type QualityExecutionMode = string;
export type QualityAssignmentMode = string;

export type QualityPlanDictionaryOption = {
  value: string;
  labelKey: string;
};

export const QUALITY_PLAN_DEFAULT_PAGE = 1;
export const QUALITY_PLAN_DEFAULT_PAGE_SIZE = 20;

export const QUALITY_PLAN_SCOPE_OPTIONS = [
  { value: "full", labelKey: "qualityPlan.scope.full" },
  { value: "sample", labelKey: "qualityPlan.scope.sample" },
] as const satisfies readonly QualityPlanDictionaryOption[];

export const QUALITY_EXECUTION_MODE_OPTIONS = [
  { value: "single", labelKey: "qualityPlan.executionMode.single" },
] as const satisfies readonly QualityPlanDictionaryOption[];

export const QUALITY_ASSIGNMENT_MODE_OPTIONS = [
  { value: "automatic", labelKey: "qualityPlan.assignmentMode.automatic" },
] as const satisfies readonly QualityPlanDictionaryOption[];

export type QualityPlanLevel = {
  id: string;
  name: string;
  scope: QualityPlanScope;
  sampleRate?: number;
  executionMode: QualityExecutionMode;
  assignmentMode: QualityAssignmentMode;
};

export type QualityPlan = {
  id: string;
  name: string;
  description: string;
  levels: QualityPlanLevel[];
};

export type QualityPlanInput = Omit<QualityPlan, "id">;

export type QualityPlanListParams = {
  keyword?: string;
  page?: number;
  pageSize?: number;
};

export type QualityPlanListResult = {
  list: QualityPlan[];
  total: number;
  page: number;
  pageSize: number;
};

// 后端接口未确定前，使用模块内存数据模拟服务端数据源。
let mockQualityPlans: QualityPlan[] = [
  {
    id: "quality-plan-001",
    name: "甲状腺 B 超两级质量方案",
    description: "维护人工质检层级、检查范围与分配方式。",
    levels: [
      {
        id: "quality-plan-001-level-001",
        name: "初检",
        scope: "full",
        sampleRate: 100,
        executionMode: "single",
        assignmentMode: "automatic",
      },
      {
        id: "quality-plan-001-level-002",
        name: "复检",
        scope: "sample",
        sampleRate: 20,
        executionMode: "single",
        assignmentMode: "automatic",
      },
    ],
  },
  {
    id: "quality-plan-002",
    name: "通用图像质量方案",
    description: "用于图像标注结果的基础质量检查。",
    levels: [
      {
        id: "quality-plan-002-level-001",
        name: "初检",
        scope: "full",
        sampleRate: 100,
        executionMode: "single",
        assignmentMode: "automatic",
      },
    ],
  },
];

let nextQualityPlanId = 3;

/** 返回质量方案数据的深拷贝，隔离调用方对嵌套层级的修改。 */
function cloneQualityPlan(plan: QualityPlan): QualityPlan {
  return utils.cloneDeep(plan);
}

/** 返回当前质量方案列表的深拷贝，避免 API 层内存被页面直接污染。 */
function cloneQualityPlans(plans: readonly QualityPlan[]): QualityPlan[] {
  return utils.cloneDeep(plans);
}

/** 校验并规范化质量方案输入，保留未确认的执行和分配字典值。 */
function normalizeQualityPlanInput(input: QualityPlanInput): QualityPlanInput {
  const name = input.name.trim();

  if (!name) {
    throw new Error("Quality plan name is required");
  }

  if (input.levels.length < 1) {
    throw new Error("Quality plan must contain at least one level");
  }

  const levels = input.levels.map((level) => {
    const name = level.name.trim();

    if (!name) {
      throw new Error("Quality plan level name is required");
    }

    if (level.scope === "full") {
      return { ...level, name, sampleRate: 100 };
    }

    if (
      !Number.isInteger(level.sampleRate) ||
      level.sampleRate < 1 ||
      level.sampleRate > 100
    ) {
      throw new Error("Sample rate must be an integer between 1 and 100");
    }

    return { ...level, name };
  });

  return {
    name,
    description: input.description,
    levels,
  };
}

/** 规范化并验证分页参数，默认每页返回 20 条。 */
function normalizeListParams(params: QualityPlanListParams = {}) {
  const page = params.page ?? QUALITY_PLAN_DEFAULT_PAGE;
  const pageSize = params.pageSize ?? QUALITY_PLAN_DEFAULT_PAGE_SIZE;

  if (!Number.isInteger(page) || page < 1) {
    throw new Error("Page must be a positive integer");
  }

  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new Error("Page size must be a positive integer");
  }

  return {
    keyword: params.keyword?.trim().toLocaleLowerCase() ?? "",
    page,
    pageSize,
  };
}

/** 查询质量方案，先按关键词过滤，再按页码切片返回当前页数据。 */
export async function getQualityPlanListApi(
  params: QualityPlanListParams = {},
): Promise<QualityPlanListResult> {
  const { keyword, page, pageSize } = normalizeListParams(params);
  const filteredPlans = keyword
    ? mockQualityPlans.filter((plan) => {
        const searchableText = [
          plan.name,
          plan.description,
          ...plan.levels.map((level) => level.name),
        ]
          .join(" ")
          .toLocaleLowerCase();

        return searchableText.includes(keyword);
      })
    : mockQualityPlans;
  const startIndex = (page - 1) * pageSize;

  return {
    list: cloneQualityPlans(
      filteredPlans.slice(startIndex, startIndex + pageSize),
    ),
    total: filteredPlans.length,
    page,
    pageSize,
  };
}

/** 查询指定质量方案的完整层级详情。 */
export async function getQualityPlanDetailApi(
  id: string,
): Promise<QualityPlan> {
  const plan = mockQualityPlans.find((item) => item.id === id);

  if (!plan) {
    throw new Error(`Quality plan not found: ${id}`);
  }

  return cloneQualityPlan(plan);
}

/** 新增质量方案并返回创建后的完整记录。 */
export async function createQualityPlanApi(
  input: QualityPlanInput,
): Promise<QualityPlan> {
  const plan: QualityPlan = {
    id: `quality-plan-${String(nextQualityPlanId++).padStart(3, "0")}`,
    ...normalizeQualityPlanInput(input),
  };

  mockQualityPlans = [plan, ...mockQualityPlans];
  return cloneQualityPlan(plan);
}

/** 修改指定质量方案，采用完整聚合替换以保持层级顺序一致。 */
export async function updateQualityPlanApi(
  id: string,
  input: QualityPlanInput,
): Promise<QualityPlan> {
  const index = mockQualityPlans.findIndex((plan) => plan.id === id);

  if (index < 0) {
    throw new Error(`Quality plan not found: ${id}`);
  }

  const updatedPlan: QualityPlan = {
    id,
    ...normalizeQualityPlanInput(input),
  };
  mockQualityPlans = mockQualityPlans.map((plan, currentIndex) =>
    currentIndex === index ? updatedPlan : plan,
  );

  return cloneQualityPlan(updatedPlan);
}

/** 删除指定质量方案，不存在的记录会抛出明确错误。 */
export async function deleteQualityPlanApi(id: string): Promise<void> {
  const exists = mockQualityPlans.some((plan) => plan.id === id);

  if (!exists) {
    throw new Error(`Quality plan not found: ${id}`);
  }

  mockQualityPlans = mockQualityPlans.filter((plan) => plan.id !== id);
}
