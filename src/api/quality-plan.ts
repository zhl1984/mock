import * as mock from "@/mock/configuration/quality-plans";
export { QualityPlanApiError } from "@/mock/configuration/quality-plans";

export type QualityPlanScope = "full" | "sample";

// 执行方式和分配方式由字典驱动，页面模型不锁死未来取值。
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
  id?: number;
  draftKey: string;
  name: string;
  levelOrder: number;
  scope: QualityPlanScope;
  sampleRate?: number;
  executionMode: QualityExecutionMode;
  assignmentMode: QualityAssignmentMode;
};

export type QualityPlanListItem = {
  id: number;
  name: string;
  description: string;
  levelCount: number;
};

export type QualityPlan = {
  id: number;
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
  list: QualityPlanListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** 分页查询本地质量方案。 */
export async function getQualityPlanListApi(
  params: QualityPlanListParams = {},
): Promise<QualityPlanListResult> {
  return mock.listPlans(params);
}
/** 查询完整质检方案和各层级。 */
export async function getQualityPlanDetailApi(
  id: number,
): Promise<QualityPlan> {
  return mock.getPlan(id);
}
/** 新建质量方案。 */
export async function createQualityPlanApi(
  input: QualityPlanInput,
): Promise<QualityPlan> {
  return mock.savePlan(input);
}
/** 更新方案，保留已有的层级标识。 */
export async function updateQualityPlanApi(
  id: number,
  input: QualityPlanInput,
): Promise<QualityPlan> {
  return mock.savePlan(input, id);
}
/** 删除未引用的质量方案。 */
export async function deleteQualityPlanApi(id: number): Promise<void> {
  await mock.deletePlan(id);
}
/** 向现有错误提示控件返回可展示文案。 */
export function getQualityPlanErrorMessage(
  error: unknown,
  fallbackMessage: string,
): string {
  return error instanceof Error && error.message
    ? error.message
    : fallbackMessage;
}
