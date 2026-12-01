import http from "@/api/http";
import { message } from "ant-design-vue";
import { i18n } from "@/locales";

/** 跨页面共享的业务场景，保留后端统计原值，不附加页面展示字段。 */
export interface Scenario {
  id: number;
  sceneName: string;
  description: string;
  createdAt: string;
  updatedAt?: string | null;
  datasetCount?: number | null;
  projectCount?: number | null;
  taskCount?: number | null;
  /** 后端标记的默认场景；仅 true 表示不可删除。 */
  defaultScene: boolean;
}
/** 提交模型不接受统计字段，避免页面展示内容进入请求。 */
export interface ScenarioInput {
  sceneName: string;
  description?: string | null;
}
/** 查询参数与接口字段一致，支持名称和描述关键词。 */
export interface ScenarioListQuery {
  pageNo?: number;
  pageSize?: number;
  keyword?: string;
}
/** 分页结构仅用于加载缓存，页面分页由全量 list 在本地执行。 */
export interface ScenarioPage {
  pageNo: number;
  pageSize: number;
  total: number;
  list: Scenario[];
}

/** 详情页分页参数；后端默认第一页、每页 10 条。 */
export interface ScenarioDetailPageQuery {
  pageNo?: number;
  pageSize?: number;
  keyword?: string;
}

/** 场景总览的原始统计值，容量单位为字节。 */
export interface ScenarioOverview {
  id: number;
  sceneName: string;
  storageBytes: number;
  projectCount: number;
  taskCount: number;
  iterationModelCount: number;
}

/** 详情列表的服务端分页结果。 */
export interface ScenarioDetailPage<T> {
  pageNo: number;
  pageSize: number;
  total: number;
  list: T[];
}

/** 数据资产统计不受关键词和分页影响。 */
export interface ScenarioDatasetStatistics {
  datasetCount: number;
  availableCount: number;
  parsingCount: number;
  pendingCount: number;
  storageBytes: number;
}

/** 数据集容量和样本数在未知时由后端返回 null。 */
export interface ScenarioDataset {
  id: number;
  name: string;
  description: string | null;
  storageBytes: number | null;
  itemCount: number | null;
  /** 引用当前数据集的关联项目数量。 */
  projectReferenceCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ScenarioDatasets {
  statistics: ScenarioDatasetStatistics;
  page: ScenarioDetailPage<ScenarioDataset>;
}

export type ScenarioProjectStatus =
  | "PENDING"
  | "PROCESSING"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED";

/** 项目支持状态多选，仅支持按更新时间或完成进度排序。 */
export interface ScenarioProjectsQuery extends ScenarioDetailPageQuery {
  projectStatus?: ScenarioProjectStatus | ScenarioProjectStatus[];
  sortField?: "updatedAt" | "progressPercent";
  asc?: boolean;
}

/** 项目统计不受列表筛选影响，质检中可与其他计数重叠。 */
export interface ScenarioProjectStatistics {
  projectCount: number;
  runningCount: number;
  reviewingCount: number;
  completedCount: number;
  completionRate: number;
}

export interface ScenarioProject {
  id: number;
  projectCode: string;
  projectName: string;
  projectTypeCategory: string;
  dataCount: number;
  createdBy: number | null;
  creatorName: string;
  progressPercent: number;
  projectStatus: ScenarioProjectStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ScenarioProjects {
  statistics: ScenarioProjectStatistics;
  page: ScenarioDetailPage<ScenarioProject>;
}

export type ScenarioTaskType = "ANNOTATION" | "QUALITY";
export type ScenarioTaskStatus = "PENDING" | "IN_PROGRESS" | "COMPLETED";

/** 任务仅支持按样本数或进度排序；不传排序字段时由后端按 ID 倒序。 */
export interface ScenarioTasksQuery extends ScenarioDetailPageQuery {
  taskType?: ScenarioTaskType | ScenarioTaskType[];
  status?: ScenarioTaskStatus | ScenarioTaskStatus[];
  sortField?: "sampleTotal" | "progressPercent";
  asc?: boolean;
}

/** 任务统计包含标注和审核任务，不受列表筛选影响。 */
export interface ScenarioTaskStatistics {
  taskCount: number;
  pendingCount: number;
  runningCount: number;
  todayCompletedCount: number;
  riskCount: number;
}

export interface ScenarioTask {
  id: number;
  taskName: string;
  taskType: ScenarioTaskType;
  projectName: string;
  assigneeId: number | null;
  assigneeName: string | null;
  sampleTotal: number;
  progressPercent: number;
  status: ScenarioTaskStatus;
  endAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScenarioTasks {
  statistics: ScenarioTaskStatistics;
  page: ScenarioDetailPage<ScenarioTask>;
}
/** 后端 DTO 与业务模型保持独立，所有转换留在 API 边界。 */
interface ScenarioDto {
  id: number;
  sceneName: string;
  description: string | null;
  createdAt: string;
  updatedAt?: string | null;
  datasetCount?: number | null;
  projectCount?: number | null;
  taskCount?: number | null;
  /** 内置默认场景为 true 时，列表不允许删除。 */
  defaultScene?: boolean;
}
interface ScenarioPageDto {
  pageNo: number;
  pageSize: number;
  total: number;
  list: ScenarioDto[] | null;
}
/** 成功码允许字符串和数字零，data 仍可能为空。 */
interface ScenarioResponse<T> {
  code: string | number;
  message?: string;
  data: T | null;
}

/** 检查业务码，不以 HTTP fulfilled 代表业务成功。 */
function unwrap<T>(
  response: { data: ScenarioResponse<T>; message?: string },
  fallback: string,
): T | null {
  if (String(response?.data?.code) !== "0") {
    const errorMessage =
      response?.data?.message || response?.message || fallback;
    message.error(errorMessage);
    throw new Error(errorMessage);
  }
  return response.data.data;
}

/** 详情接口要求非空业务数据，避免把缺失响应当成有效页面数据。 */
async function getScenarioDetailData<T>(
  id: number,
  section: string,
  params?: Record<string, string | number | boolean | undefined>,
): Promise<T> {
  const response = await http.get<ScenarioResponse<T>>(
    `/business-scenes/${id}/${section}`,
    { ...(params ? { params } : {}), redirectOnNotFound: false },
  );
  const data = unwrap(
    response,
    i18n.global.t("scenarioConfig.feedback.loadFailed"),
  );
  if (data == null) {
    throw new Error(i18n.global.t("scenarioConfig.feedback.invalidData"));
  }
  return data;
}

/** 获取场景总览。 */
export function getScenarioOverviewApi(id: number): Promise<ScenarioOverview> {
  return getScenarioDetailData<ScenarioOverview>(id, "overview");
}

/** 获取数据资产全场景统计及条件分页列表。 */
export function getScenarioDatasetsApi(
  id: number,
  query: ScenarioDetailPageQuery = {},
): Promise<ScenarioDatasets> {
  return getScenarioDetailData<ScenarioDatasets>(id, "datasets", {
    pageNo: query.pageNo ?? 1,
    pageSize: query.pageSize ?? 10,
    keyword: query.keyword?.trim() || undefined,
  });
}

/** 获取项目统计及分页列表，状态数组按后端协议使用逗号分隔。 */
export function getScenarioProjectsApi(
  id: number,
  query: ScenarioProjectsQuery = {},
): Promise<ScenarioProjects> {
  return getScenarioDetailData<ScenarioProjects>(id, "projects", {
    pageNo: query.pageNo ?? 1,
    pageSize: query.pageSize ?? 10,
    keyword: query.keyword?.trim() || undefined,
    projectStatus: Array.isArray(query.projectStatus)
      ? query.projectStatus.join(",") || undefined
      : query.projectStatus,
    sortField: query.sortField,
    asc: query.asc,
  });
}

/** 获取任务全场景统计及条件分页列表。 */
export function getScenarioTasksApi(
  id: number,
  query: ScenarioTasksQuery = {},
): Promise<ScenarioTasks> {
  return getScenarioDetailData<ScenarioTasks>(id, "tasks", {
    pageNo: query.pageNo ?? 1,
    pageSize: query.pageSize ?? 10,
    keyword: query.keyword?.trim() || undefined,
    taskType: Array.isArray(query.taskType)
      ? query.taskType.join(",") || undefined
      : query.taskType,
    status: Array.isArray(query.status)
      ? query.status.join(",") || undefined
      : query.status,
    sortField: query.sortField,
    asc: query.asc,
  });
}

/** 校验基础字段；兼容尚未返回统计和更新时间的服务版本，缺失值保持未知。 */
function toScenario(dto: ScenarioDto): Scenario {
  if (
    !dto ||
    !Number.isInteger(dto.id) ||
    typeof dto.sceneName !== "string" ||
    typeof dto.createdAt !== "string" ||
    (dto.updatedAt != null && typeof dto.updatedAt !== "string") ||
    ![dto.datasetCount, dto.projectCount, dto.taskCount].every(
      (count) => count == null || (Number.isInteger(count) && count >= 0),
    ) ||
    (dto.description != null && typeof dto.description !== "string") ||
    (dto.defaultScene != null && typeof dto.defaultScene !== "boolean")
  ) {
    throw new Error(i18n.global.t("scenarioConfig.feedback.invalidData"));
  }
  return {
    id: dto.id,
    sceneName: dto.sceneName,
    description: dto.description ?? "",
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    datasetCount: dto.datasetCount,
    projectCount: dto.projectCount,
    taskCount: dto.taskCount,
    // 缺省按非默认场景处理，避免旧响应把可删除场景锁死。
    defaultScene: dto.defaultScene === true,
  };
}

/**
 * 查询指定分页并将后端 DTO 转换为业务列表；空列表安全兜底。
 * @param query 页码、页大小及可选关键词，默认第一页 1000 条。
 * @returns 原始业务模型集合，不注入页面展示字段。
 * 仅列表缺失按空集合处理；非法列表或条目必须拒绝缓存。
 */
export async function getScenarioListApi(
  query: ScenarioListQuery = {},
): Promise<ScenarioPage> {
  const pageNo = query.pageNo ?? 1;
  const pageSize = query.pageSize ?? 1000;
  const response = await http.get<ScenarioResponse<ScenarioPageDto>>(
    "/business-scenes",
    {
      params: { pageNo, pageSize, keyword: query.keyword?.trim() || undefined },
      redirectOnNotFound: false,
    },
  );
  const data = unwrap(
    response,
    i18n.global.t("scenarioConfig.feedback.loadFailed"),
  );
  // 空数据是有效空集合，非数组响应则必须暴露契约错误。
  if (data?.list != null && !Array.isArray(data.list)) {
    throw new Error(i18n.global.t("scenarioConfig.feedback.invalidData"));
  }
  return {
    pageNo: data?.pageNo ?? pageNo,
    pageSize: data?.pageSize ?? pageSize,
    total: data?.total ?? 0,
    list: (data?.list ?? []).map(toScenario),
  };
}

/** 创建场景：提交名称及可选描述，成功时无业务数据。 */
export async function createScenarioApi(input: ScenarioInput): Promise<void> {
  const name = input.sceneName.trim();
  // API 边界同样拒绝空白名称，防止其他调用方绕过表单校验。
  if (!name) throw new Error(i18n.global.t("scenarioConfig.form.nameRequired"));
  const response = await http.post<ScenarioResponse<null>>(
    "/business-scenes",
    {
      sceneName: name,
      description: input.description?.trim() || null,
    },
    { redirectOnNotFound: false },
  );
  unwrap(response, i18n.global.t("scenarioConfig.feedback.saveFailed"));
}

/** 编辑指定 ID 的场景：提交名称及可选描述，成功时无业务数据。 */
export async function updateScenarioApi(
  id: number,
  input: ScenarioInput,
): Promise<void> {
  const sceneName = input.sceneName.trim();
  // 与新增一致，拒绝仅包含空白的名称。
  if (!sceneName)
    throw new Error(i18n.global.t("scenarioConfig.form.nameRequired"));
  const response = await http.put<ScenarioResponse<null>>(
    `/business-scenes/${id}`,
    { sceneName, description: input.description?.trim() || null },
    { redirectOnNotFound: false },
  );
  unwrap(response, i18n.global.t("scenarioConfig.feedback.saveFailed"));
}

/** 下拉选项只包含用于提交的 ID 和场景名称。 */
export type ScenarioOption = Pick<Scenario, "id" | "sceneName">;

/** 获取当前商户全部有效场景选项；无参数，空数据返回空数组。 */
export async function getScenarioOptionsApi(): Promise<ScenarioOption[]> {
  const response = await http.get<ScenarioResponse<ScenarioOption[]>>(
    "/business-scenes/options",
    { redirectOnNotFound: false },
  );
  const data = unwrap(
    response,
    i18n.global.t("scenarioConfig.feedback.loadFailed"),
  );
  // 非法选项不能进入项目表单，避免提交错误 ID。
  if (
    data != null &&
    (!Array.isArray(data) ||
      data.some(
        (item) =>
          !item ||
          !Number.isInteger(item.id) ||
          typeof item.sceneName !== "string",
      ))
  ) {
    throw new Error(i18n.global.t("scenarioConfig.feedback.invalidData"));
  }
  return data ?? [];
}

/** 删除指定场景；业务成功时 data 按协议可以为 null。 */
export async function deleteScenarioApi(id: number): Promise<void> {
  const response = await http.delete<ScenarioResponse<null>>(
    `/business-scenes/${id}`,
    { redirectOnNotFound: false },
  );
  unwrap(response, i18n.global.t("scenarioConfig.feedback.deleteFailed"));
}
