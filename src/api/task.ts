import http, { getHttpResponseMessage } from "./http";
import { ScenarioDesignerCode, type SCENARIO_TYPE } from "@/constants/scenario";
import type { ProjectStatus } from "./project";
import { i18n } from "@/locales";

/** 统一响应包装；仅本模块使用的协议结构。 */
interface ApiResponse<T> {
  code: string | number;
  message?: string;
  data?: T | null;
}

/** 任务状态统计（任务数按状态分组）。 */
export interface TaskSampleStatistics {
  /** 待开始任务数量。 */
  pendingCount: number;
  /** 进行中任务数量。 */
  inProgressCount: number;
  /** 已完成任务数量。 */
  completedCount: number;
}

/** 数据量统计（项目任务的数据分布）。 */
export interface TaskDataStatistics {
  /** 项目记录的数据总量。 */
  totalCount: number;
  /** 已完成任务数据量。 */
  completedCount: number;
  /** 待开始数据量。 */
  pendingCount: number;
  /** 标注中数据量。 */
  annotatingCount: number;
  /** 质检中数据量。 */
  reviewingCount: number;
  /** 未完成数据量。 */
  unfinishedCount: number;
}

/** 日产量单日数据点。 */
export interface TaskDailyProductionPoint {
  /** 日期（YYYY-MM-DD）。 */
  date: string;
  /** 当日完成数据量。 */
  completedCount: number;
}

/** 项目任务数据可视化统计（/task/statistics 响应业务模型）。 */
export interface TaskStatistics {
  sampleStatistics: TaskSampleStatistics;
  dataStatistics: TaskDataStatistics;
  dailyProduction: TaskDailyProductionPoint[];
}

/** 校验统计数值字段：缺失或非有限数字视为协议异常。 */
function isInvalidCount(value: unknown): boolean {
  return typeof value !== "number" || !Number.isFinite(value);
}

/** 工作台跳转只认已约定的设计器编码，避免按任务名称推导场景。 */
const SCENARIO_DESIGNER_CODES: readonly SCENARIO_TYPE[] = [
  ScenarioDesignerCode.PointCloud3D,
  ScenarioDesignerCode.Medical,
  ScenarioDesignerCode.Image2D,
  ScenarioDesignerCode.EmbodiedIntelligence,
];

/** 判断设计器编码是否为已约定的场景类型。 */
function isScenarioDesignerCode(value: unknown): value is SCENARIO_TYPE {
  return (
    typeof value === "string" &&
    SCENARIO_DESIGNER_CODES.some((code) => code === value)
  );
}

/**
 * 按项目编码查询任务数据可视化统计。
 * 用途：项目任务页的三块统计面板（任务状态环形图、数据总量、日产量趋势）。
 * 参数：projectCode 项目业务编码，必填。
 * 返回：TaskStatistics，三块统计的业务模型；dailyProduction 兜底为空数组。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getTaskStatisticsApi(
  projectCode: string,
): Promise<TaskStatistics> {
  const response = await http.get<ApiResponse<TaskStatistics>>(
    "/task/statistics",
    {
      params: { projectCode },
      redirectOnNotFound: false,
    },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.projectTask.feedback.statisticsFailed"),
    );
  }
  const data = response.data.data;
  // data 缺失属于异常响应；统计数值逐项校验，避免 NaN 混入图表与进度条。
  if (
    !data ||
    !data.sampleStatistics ||
    !data.dataStatistics ||
    isInvalidCount(data.sampleStatistics.pendingCount) ||
    isInvalidCount(data.sampleStatistics.inProgressCount) ||
    isInvalidCount(data.sampleStatistics.completedCount) ||
    isInvalidCount(data.dataStatistics.totalCount) ||
    isInvalidCount(data.dataStatistics.completedCount) ||
    isInvalidCount(data.dataStatistics.pendingCount) ||
    isInvalidCount(data.dataStatistics.annotatingCount) ||
    isInvalidCount(data.dataStatistics.reviewingCount) ||
    isInvalidCount(data.dataStatistics.unfinishedCount)
  ) {
    throw new Error(
      i18n.global.t("taskManagement.projectTask.feedback.statisticsFailed"),
    );
  }
  return {
    sampleStatistics: data.sampleStatistics,
    dataStatistics: data.dataStatistics,
    // 日产量允许后端缺省，统一兜底为空数组供图表展示空态。
    dailyProduction: Array.isArray(data.dailyProduction)
      ? data.dailyProduction
      : [],
  };
}

/** 任务列表行的作业类型编码（后端协议）。 */
export type TaskTypeCode = "ANNOTATION" | "QUALITY";

/** 任务列表行的状态编码（后端协议）。 */
export type TaskStatusCode = "PENDING" | "IN_PROGRESS" | "COMPLETED";

/** 任务行操作权限（后端协议；按当前用户计算）。 */
interface TaskPermissionsDto {
  canClaim: boolean;
  canOperate: boolean;
  claimDisabledReason: string | null;
  operateDisabledReason: string | null;
}

/** /task 列表行的后端协议结构。 */
interface TaskItemDto {
  taskId: number;
  taskType: TaskTypeCode;
  taskName: string;
  status: TaskStatusCode;
  /** 创建任务时固化的样本总数。 */
  sampleTotal: number;
  /** 当前已处理样本数。 */
  processedCount: number;
  /** 当前负责人用户 ID；待领取任务为 null。 */
  assigneeId: number | null;
  startAt: string | null;
  endAt: string | null;
  /** 任务行操作权限；仅携带 checkPermissions 的入口返回，项目管理等入口后端整体不返回该字段，缺省时按状态兜底。 */
  permissions?: TaskPermissionsDto | null;
}

/** /task 分页响应的后端协议结构。 */
interface TaskListPageDto {
  pageNo: number;
  pageSize: number;
  total: number;
  list: TaskItemDto[];
}

/** 项目任务行状态（前端业务模型）。 */
export type TaskWorkStatus = "completed" | "inProgress" | "pending";

/** 项目任务行作业类型（前端业务模型；review 对应后端 QUALITY 审核/质检任务）。 */
export type TaskWorkType = "annotation" | "review";

/** 任务行操作权限（前端业务模型，原样透出供页面处理）。 */
export interface TaskWorkPermissions {
  /** 是否可领取；为 true 时操作栏展示「待领取」。 */
  canClaim: boolean;
  /** 是否可操作（标注/审核入口）。 */
  canOperate: boolean;
  /** 不可领取原因；可领取时为 null。 */
  claimDisabledReason: string | null;
  /** 不可操作原因；可操作时为 null。 */
  operateDisabledReason: string | null;
}

/** 项目任务列表行（前端业务模型，页面与公共组件统一消费）。 */
export interface TaskWorkItem {
  id: number;
  name: string;
  type: TaskWorkType;
  status: TaskWorkStatus;
  /** 创建任务时固化的样本总数。 */
  sampleCount: number;
  /** 当前已处理样本数。 */
  processedCount: number;
  /** 当前负责人用户 ID；待领取任务为 null。 */
  assigneeId: number | null;
  /** 开始时间（ISO 字符串）；可能为空。 */
  startAt: string | null;
  /** 截止时间（ISO 字符串）；可能为空。 */
  endAt: string | null;
  permissions: TaskWorkPermissions;
}

/** 任务列表分页结果（前端业务模型）。 */
export interface TaskListResult {
  total: number;
  list: TaskWorkItem[];
}

/** 任务列表查询参数。 */
export interface TaskListQuery {
  /** 项目业务编码，必填。 */
  projectCode: string;
  pageNo: number;
  pageSize: number;
  /** 任务名称搜索关键字；不传不过滤。 */
  keyword?: string;
  /** 按状态筛选（前端业务枚举，API 层转换为后端编码）。 */
  status?: TaskWorkStatus;
  /** 按任务类型筛选（前端业务枚举，API 层转换为后端编码）。 */
  taskType?: TaskWorkType;
  /** 当前业务排序字段，由 API 层转换为后端字段。 */
  sortField?: string;
  /** true 为升序，false 为降序。 */
  ascSort?: boolean;
  /**
   * 是否由后端按当前用户计算并返回操作权限：任务管理入口传 true，
   * 响应携带 permissions；项目管理入口不传，响应不含该字段（前端按状态兜底）。
   */
  checkPermissions?: boolean;
}

/** 后端类型编码到前端业务类型的固定映射。 */
const TASK_TYPE_BY_CODE: Record<TaskTypeCode, TaskWorkType> = {
  ANNOTATION: "annotation",
  QUALITY: "review",
};

/** 后端状态编码到前端业务状态的固定映射。 */
const TASK_STATUS_BY_CODE: Record<TaskStatusCode, TaskWorkStatus> = {
  PENDING: "pending",
  IN_PROGRESS: "inProgress",
  COMPLETED: "completed",
};

/** 前端业务状态到后端状态编码的固定映射（查询参数转换用）。 */
const TASK_CODE_BY_STATUS: Record<TaskWorkStatus, TaskStatusCode> = {
  pending: "PENDING",
  inProgress: "IN_PROGRESS",
  completed: "COMPLETED",
};

/** 前端业务类型到后端类型编码的固定映射（查询参数转换用）。 */
const TASK_CODE_BY_TYPE: Record<TaskWorkType, TaskTypeCode> = {
  annotation: "ANNOTATION",
  review: "QUALITY",
};

/** 校验权限对象结构完整（字段存在时）；异常响应统一按加载失败处理。 */
function isInvalidPermissions(value: TaskPermissionsDto): boolean {
  return (
    typeof value.canClaim !== "boolean" ||
    typeof value.canOperate !== "boolean" ||
    (value.claimDisabledReason !== null &&
      typeof value.claimDisabledReason !== "string") ||
    (value.operateDisabledReason !== null &&
      typeof value.operateDisabledReason !== "string")
  );
}

/** 校验并转换单行任务数据；协议不一致时抛出统一加载失败错误。 */
function convertTaskItem(dto: TaskItemDto): TaskWorkItem {
  if (
    !dto ||
    !Number.isSafeInteger(dto.taskId) ||
    !(dto.taskType in TASK_TYPE_BY_CODE) ||
    typeof dto.taskName !== "string" ||
    !dto.taskName ||
    !(dto.status in TASK_STATUS_BY_CODE) ||
    isInvalidCount(dto.sampleTotal) ||
    isInvalidCount(dto.processedCount) ||
    (dto.assigneeId !== null && !Number.isSafeInteger(dto.assigneeId)) ||
    (dto.startAt !== null && typeof dto.startAt !== "string") ||
    (dto.endAt !== null && typeof dto.endAt !== "string") ||
    // permissions 仅携带 checkPermissions 的入口返回，其他入口响应整体不含该
    // 字段（undefined）；字段存在但结构异常才视为协议错误。
    (dto.permissions !== undefined &&
      dto.permissions !== null &&
      isInvalidPermissions(dto.permissions))
  ) {
    throw new Error(
      i18n.global.t("taskManagement.projectTask.feedback.listFailed"),
    );
  }
  // permissions 缺省时（未开启 checkPermissions 的入口或后端未返回）按状态
  // 兜底：待领取可领取、进行中可操作；携带 checkPermissions 后以接口返回为准。
  const permissions = dto.permissions ?? {
    canClaim: dto.status === "PENDING",
    canOperate: dto.status === "IN_PROGRESS",
    claimDisabledReason: null,
    operateDisabledReason: null,
  };
  return {
    id: dto.taskId,
    name: dto.taskName,
    type: TASK_TYPE_BY_CODE[dto.taskType],
    status: TASK_STATUS_BY_CODE[dto.status],
    sampleCount: dto.sampleTotal,
    processedCount: dto.processedCount,
    assigneeId: dto.assigneeId,
    startAt: dto.startAt,
    endAt: dto.endAt,
    permissions: {
      canClaim: permissions.canClaim,
      canOperate: permissions.canOperate,
      claimDisabledReason: permissions.claimDisabledReason,
      operateDisabledReason: permissions.operateDisabledReason,
    },
  };
}

/**
 * 按项目编码分页查询任务列表。
 * 用途：项目任务页任务列表（任务管理与项目管理共用，操作栏由使用方定制）。
 * 参数：projectCode 项目业务编码；pageNo/pageSize 分页参数，分页由后端执行；
 * keyword/status/taskType 为服务端搜索与筛选（业务枚举在此转为后端编码）；
 * checkPermissions 为 true 时后端计算并返回行级操作权限，不传则不返回。
 * 返回：TaskListResult，total 为服务端总数；行结构见 TaskWorkItem。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getTaskListApi(
  query: TaskListQuery,
): Promise<TaskListResult> {
  const response = await http.get<ApiResponse<TaskListPageDto>>("/task", {
    params: {
      projectCode: query.projectCode,
      // 样本总数在业务模型中为 sampleCount，后端字段为 sampleTotal。
      ...(query.sortField
        ? {
            sortField:
              query.sortField === "sampleCount"
                ? "sampleTotal"
                : query.sortField,
            ascSort: query.ascSort === true,
          }
        : {}),
      pageNo: query.pageNo,
      pageSize: query.pageSize,
      // 服务端搜索与筛选：前端业务枚举在此转换为后端协议编码。
      ...(query.keyword ? { keyword: query.keyword } : {}),
      ...(query.status ? { status: TASK_CODE_BY_STATUS[query.status] } : {}),
      ...(query.taskType
        ? { taskType: TASK_CODE_BY_TYPE[query.taskType] }
        : {}),
      // 权限计算按入口控制：任务管理入口显式开启，项目管理入口不携带该参数。
      ...(query.checkPermissions ? { checkPermissions: true } : {}),
    },
    redirectOnNotFound: false,
  });
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.projectTask.feedback.listFailed"),
    );
  }
  const data = response.data.data;
  // data 缺失或列表结构异常属于协议错误，统一按加载失败提示。
  if (!data || !Array.isArray(data.list)) {
    throw new Error(
      i18n.global.t("taskManagement.projectTask.feedback.listFailed"),
    );
  }
  return {
    // total 缺省按 0 处理，当前页数据仍可正常展示。
    total: isInvalidCount(data.total) ? 0 : data.total,
    list: data.list.map(convertTaskItem),
  };
}

/** 任务管理列表行的项目业务模型（当前用户参与的项目）；字段与后端协议一致。 */
export interface ParticipatingProjectItem {
  projectId: number;
  projectCode: string;
  projectName: string;
  /** 项目类型分类名称；与项目管理列表统一口径，缺失或为空时页面展示占位符。 */
  projectTypeCategory: string | null;
  projectStatus: ProjectStatus;
  /** 项目样本总数；项目未统计时为 null。 */
  dataCount: number | null;
  projectDesc: string;
  /** 项目截止日期（yyyy-MM-dd）；未配置时为 null。 */
  deadline: string | null;
}
/** 任务管理项目列表支持的类型筛选枚举；值为后端约定的中文一级分类名。 */
export type ProjectTypeCategory =
  | "图像"
  | "点云"
  | "文本"
  | "大模型"
  | "音视频"
  | "数据采集";

/** 类型筛选候选；顺序即筛选项展示顺序。 */
export const PROJECT_TYPE_CATEGORIES: ProjectTypeCategory[] = [
  "图像",
  "点云",
  "文本",
  "大模型",
  "音视频",
  "数据采集",
];

/** 任务管理项目列表查询参数；分页与搜索筛选排序均由服务端执行。 */
export interface ParticipatingProjectQuery {
  keyword?: string;
  status?: ProjectStatus | ProjectStatus[];
  /** 类型筛选；值为一级分类中文名，与服务端 `projectTypeCategory` 参数对齐。 */
  projectTypeCategory?: ProjectTypeCategory | ProjectTypeCategory[];
  pageNo: number;
  pageSize: number;
  /** Sort field from the active table column. */
  sortField?: string;
  ascSort?: boolean;
}
/** 任务管理项目列表分页结果；仅保留页面消费的字段，后端回显的 pageNo/pageSize 不外发。 */
export interface ParticipatingProjectResult {
  total: number;
  list: ParticipatingProjectItem[];
}

/** 参与项目行的合法项目状态枚举，与项目管理列表共用同一套状态。 */
const VALID_PROJECT_STATUSES: ProjectStatus[] = [
  "PENDING",
  "PROCESSING",
  "RUNNING",
  "COMPLETED",
  "FAILED",
];

/** 校验参与项目行结构；后端可空字段允许 null，其余字段缺失视为协议错误。 */
function isValidParticipatingProject(dto: ParticipatingProjectItem): boolean {
  return (
    !!dto &&
    Number.isSafeInteger(dto.projectId) &&
    typeof dto.projectCode === "string" &&
    !!dto.projectCode &&
    typeof dto.projectName === "string" &&
    !!dto.projectName &&
    // 分类名称后端稍后才会随行返回：联调期整体缺失（undefined）暂按可空容忍。
    (dto.projectTypeCategory === undefined ||
      dto.projectTypeCategory === null ||
      typeof dto.projectTypeCategory === "string") &&
    VALID_PROJECT_STATUSES.includes(dto.projectStatus) &&
    (dto.dataCount === null || Number.isSafeInteger(dto.dataCount)) &&
    typeof dto.projectDesc === "string" &&
    (dto.deadline === null || typeof dto.deadline === "string")
  );
}

/**
 * 分页查询当前用户参与的项目列表（任务管理专用）。
 * 用途：任务管理主页面项目列表，替代原先与项目管理共用的 /projects 列表。
 * 参数：keyword/status/projectTypeCategory/sortField/ascSort 为服务端搜索筛选排序；
 * pageNo/pageSize 分页由后端执行。
 * 返回：ParticipatingProjectResult，total 为服务端总数；dataCount/deadline 可能为 null，
 * 展示兜底由页面负责。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getParticipatingProjectsApi(
  query: ParticipatingProjectQuery,
): Promise<ParticipatingProjectResult> {
  const response = await http.get<ApiResponse<ParticipatingProjectResult>>(
    "/task/participating-projects",
    {
      params: {
        pageNo: query.pageNo,
        pageSize: query.pageSize,
        ...(query.keyword ? { keyword: query.keyword } : {}),
        // 多选字段转为英文逗号分隔值，空数组按未筛选处理。
        ...(query.status
          ? {
              status: Array.isArray(query.status)
                ? query.status.join(",") || undefined
                : query.status,
            }
          : {}),
        ...(query.projectTypeCategory
          ? {
              projectTypeCategory: Array.isArray(query.projectTypeCategory)
                ? query.projectTypeCategory.join(",") || undefined
                : query.projectTypeCategory,
            }
          : {}),
        // 排序参数成对传递：仅在指定排序字段时携带升/降序标记。
        ...(query.sortField
          ? { sortField: query.sortField, ascSort: query.ascSort === true }
          : {}),
      },
      redirectOnNotFound: false,
    },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.feedback.listFailed"),
    );
  }
  const data = response.data.data;
  // data 缺失、列表结构异常或行字段缺失均属于协议错误，统一按加载失败提示。
  if (!data || !Array.isArray(data.list)) {
    throw new Error(i18n.global.t("taskManagement.feedback.listFailed"));
  }
  if (data.list.some((item) => !isValidParticipatingProject(item))) {
    throw new Error(i18n.global.t("taskManagement.feedback.listFailed"));
  }
  return {
    // total 缺省按 0 处理，当前页数据仍可正常展示。
    total: isInvalidCount(data.total) ? 0 : data.total,
    // 分类名称后端稍后才返回：联调期缺失字段统一兜底为 null，页面按空值占位。
    list: data.list.map((item) => ({
      ...item,
      projectTypeCategory: item.projectTypeCategory ?? null,
    })),
  };
}

/** 任务管理统计卡片数据（当前用户参与项目的状态统计，后端直接给出四个口径）。 */
export interface ParticipatingProjectStatistics {
  /** 项目总数（全部）。 */
  totalCount: number;
  /** 进行中项目数量。 */
  runningCount: number;
  /** 已完成项目数量。 */
  completedCount: number;
  /** 异常项目数量。 */
  abnormalCount: number;
}

/**
 * 查询当前用户参与项目的状态统计（任务管理专用）。
 * 用途：任务管理主页面四张统计卡片，替代原先与项目管理共用的 /projects/statistics。
 * 返回：ParticipatingProjectStatistics，四个口径与卡片一一对应。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getParticipatingProjectStatisticsApi(): Promise<ParticipatingProjectStatistics> {
  const response = await http.get<ApiResponse<ParticipatingProjectStatistics>>(
    "/task/participating-projects/statistics",
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.feedback.statisticsFailed"),
    );
  }
  const data = response.data.data;
  // data 缺失或任一口径字段缺失属于协议错误，统一按统计加载失败提示。
  if (
    !data ||
    !Number.isSafeInteger(data.totalCount) ||
    !Number.isSafeInteger(data.runningCount) ||
    !Number.isSafeInteger(data.completedCount) ||
    !Number.isSafeInteger(data.abnormalCount)
  ) {
    throw new Error(i18n.global.t("taskManagement.feedback.statisticsFailed"));
  }
  return data;
}

/** 任务动作（领取/提交/审核）后的任务状态快照（前端业务模型）。 */
export interface TaskActionState {
  /** 任务 ID。 */
  taskId: number;
  /** 动作后的作业类型。 */
  taskType: TaskWorkType;
  /** 动作后的任务状态（领取后为进行中，提交/审核通过后为已完成，审核驳回后由后端流转）。 */
  status: TaskWorkStatus;
  /** 负责人用户 ID（领取后为当前用户）。 */
  assigneeId: number | null;
  /** 关联的质检任务 ID；无关联时为 null。 */
  qualityTaskId: number | null;
}

/** /task/{taskId} 下领取/提交/审核动作响应共用的后端协议结构。 */
interface TaskActionStateDto {
  taskId: number;
  taskType: TaskTypeCode;
  status: TaskStatusCode;
  assigneeId: number | null;
  qualityTaskId: number | null;
}

/** 校验并转换任务动作结果；结果缺失或编码异常属于协议错误，不得按成功提示处理。 */
function convertTaskActionState(
  data: TaskActionStateDto | null,
  failMessage: string,
): TaskActionState {
  if (
    !data ||
    !Number.isSafeInteger(data.taskId) ||
    !(data.taskType in TASK_TYPE_BY_CODE) ||
    !(data.status in TASK_STATUS_BY_CODE) ||
    (data.assigneeId !== null && !Number.isSafeInteger(data.assigneeId)) ||
    (data.qualityTaskId !== null && !Number.isSafeInteger(data.qualityTaskId))
  ) {
    throw new Error(failMessage);
  }
  return {
    taskId: data.taskId,
    taskType: TASK_TYPE_BY_CODE[data.taskType],
    status: TASK_STATUS_BY_CODE[data.status],
    assigneeId: data.assigneeId,
    qualityTaskId: data.qualityTaskId,
  };
}

/**
 * 领取任务：当前用户成为任务负责人，任务由待领取转为进行中。
 * 用途：任务管理入口任务列表「待领取」二次确认后的提交。
 * 参数：taskId 任务 ID（路径参数，整数）。
 * 返回：TaskActionState，领取后的任务类型、状态与负责人信息。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function claimTaskApi(taskId: number): Promise<TaskActionState> {
  const response = await http.post<ApiResponse<TaskActionStateDto | null>>(
    `/task/${taskId}/claim`,
    {},
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.projectTask.feedback.claimFailed"),
    );
  }
  return convertTaskActionState(
    response.data.data,
    i18n.global.t("taskManagement.projectTask.feedback.claimFailed"),
  );
}

/**
 * 提交任务：负责人完成作业后提交，任务转为已完成（标注任务提交后生成关联质检任务）。
 * 用途：任务详情页「提交」按钮。
 * 参数：taskId 任务 ID（路径参数，整数）。
 * 返回：TaskActionState，提交后的任务类型、状态与负责人信息。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function submitTaskApi(taskId: number): Promise<TaskActionState> {
  const response = await http.post<ApiResponse<TaskActionStateDto | null>>(
    `/task/${taskId}/submit`,
    {},
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.taskDetail.feedback.submitFailed"),
    );
  }
  return convertTaskActionState(
    response.data.data,
    i18n.global.t("taskManagement.taskDetail.feedback.submitFailed"),
  );
}

/**
 * 审核驳回：审核任务执行驳回，任务状态由后端按审核结果流转。
 * 用途：审核任务详情页「审核驳回」按钮。
 * 参数：taskId 任务 ID（路径参数，整数）。
 * 返回：TaskActionState，驳回后的任务类型、状态与负责人信息。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function rejectTaskApi(taskId: number): Promise<TaskActionState> {
  const response = await http.post<ApiResponse<TaskActionStateDto | null>>(
    `/task/${taskId}/reject`,
    {},
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.taskDetail.feedback.reviewRejectFailed"),
    );
  }
  return convertTaskActionState(
    response.data.data,
    i18n.global.t("taskManagement.taskDetail.feedback.reviewRejectFailed"),
  );
}

/**
 * 审核通过：审核任务执行通过，任务转为已完成。
 * 用途：审核任务详情页「审核通过」按钮。
 * 参数：taskId 任务 ID（路径参数，整数）。
 * 返回：TaskActionState，通过后的任务类型、状态与负责人信息。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function approveTaskApi(taskId: number): Promise<TaskActionState> {
  const response = await http.post<ApiResponse<TaskActionStateDto | null>>(
    `/task/${taskId}/approve`,
    {},
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.taskDetail.feedback.reviewApproveFailed"),
    );
  }
  return convertTaskActionState(
    response.data.data,
    i18n.global.t("taskManagement.taskDetail.feedback.reviewApproveFailed"),
  );
}

/**
 * 重新指派：将任务负责人变更为指定用户。
 * 用途：项目任务页「重新指派」弹窗提交。
 * 参数：taskId 任务 ID（路径参数，整数）；assigneeId 目标用户 ID（请求体）。
 * 返回：成功响应无业务数据（data 按接口约定为空，不读取）。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function assignTaskApi(
  taskId: number,
  assigneeId: number,
): Promise<void> {
  const response = await http.post<ApiResponse<unknown>>(
    `/task/${taskId}/assign`,
    { assigneeId },
    // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
    { redirectOnNotFound: false },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("projectManagement.detail.feedback.reassignFailed"),
    );
  }
}

/** 审核结果业务枚举：passed 通过 / rejected 未通过。 */
export type TaskReviewRecordResult = "passed" | "rejected";

/** 审核记录行（审核记录页业务模型）。 */
export interface TaskReviewRecord {
  /** 记录序号（后端生成）。 */
  recordNo: number;
  /** 操作日志 ID（行唯一标识，当前页面未展示）。 */
  operationLogId: number;
  /** 数据集样本 ID。 */
  itemId: number;
  /** 样本名称。 */
  itemName: string;
  /** 提交人用户 ID。 */
  submitterId: number;
  /** 提交人姓名；后端未返回时为 null，页面用「-」占位。 */
  submitterName: string | null;
  /** 审核人用户 ID。 */
  operatorId: number;
  /** 审核人姓名；后端未返回时为 null，页面用「-」占位。 */
  operatorName: string | null;
  /** 审核时间（ISO 字符串，页面用 formatDateTime 展示）。 */
  createdAt: string;
  /** 问题数量。 */
  issueCount: number;
  /** 审核结果。 */
  result: TaskReviewRecordResult;
}

/** 审核记录分页结果（前端业务模型；分页信息仅消费 total）。 */
export interface TaskReviewRecordPage {
  /** 当前筛选下记录总数。 */
  total: number;
  /** 当前页记录。 */
  list: TaskReviewRecord[];
}

/** 审核记录查询参数。 */
export interface TaskReviewRecordQuery {
  pageNo: number;
  pageSize: number;
  /** 样本名称模糊查询；为空时不传。 */
  sampleName?: string;
}

/** 审核结果编码（后端协议）。 */
type TaskReviewRecordCode = "PASS" | "FAIL";

/** /task/{taskId}/review-records 响应的后端协议结构。 */
interface TaskReviewRecordDto {
  recordNo: number;
  operationLogId: number;
  itemId: number;
  itemName: string;
  submitterId: number;
  submitterName?: string | null;
  operatorId: number;
  operatorName?: string | null;
  createdAt: string;
  issueCount: number;
  reviewResult: TaskReviewRecordCode;
}

/** /task/{taskId}/review-records 分页响应结构。 */
interface TaskReviewRecordPageDto {
  total: number;
  list: TaskReviewRecordDto[];
}

const REVIEW_RESULT_BY_CODE: Record<
  TaskReviewRecordCode,
  TaskReviewRecordResult
> = {
  PASS: "passed",
  FAIL: "rejected",
};

/** 单条审核记录校验与转换；字段缺失或审核结果编码异常属于协议错误，按加载失败处理。 */
function convertTaskReviewRecord(dto: TaskReviewRecordDto): TaskReviewRecord {
  if (
    !dto ||
    !Number.isSafeInteger(dto.recordNo) ||
    !Number.isSafeInteger(dto.operationLogId) ||
    !Number.isSafeInteger(dto.itemId) ||
    typeof dto.itemName !== "string" ||
    dto.itemName === "" ||
    !Number.isSafeInteger(dto.submitterId) ||
    !Number.isSafeInteger(dto.operatorId) ||
    typeof dto.createdAt !== "string" ||
    dto.createdAt === "" ||
    !Number.isSafeInteger(dto.issueCount) ||
    !(dto.reviewResult in REVIEW_RESULT_BY_CODE)
  ) {
    throw new Error(
      i18n.global.t("taskManagement.taskReviewRecords.loadFailed"),
    );
  }
  return {
    recordNo: dto.recordNo,
    operationLogId: dto.operationLogId,
    itemId: dto.itemId,
    itemName: dto.itemName,
    submitterId: dto.submitterId,
    // 姓名为可选字段：缺失或空串统一归一为 null，展示层用「-」占位。
    submitterName: dto.submitterName || null,
    operatorId: dto.operatorId,
    operatorName: dto.operatorName || null,
    createdAt: dto.createdAt,
    issueCount: dto.issueCount,
    result: REVIEW_RESULT_BY_CODE[dto.reviewResult],
  };
}

/**
 * 审核记录：按任务分页查询样本审核记录。
 * 用途：审核记录页列表。
 * 参数：taskId 任务 ID（路径参数）；query 含分页参数与样本名称模糊查询 sampleName。
 * 返回：TaskReviewRecordPage，当前页记录与总数。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getTaskReviewRecordsApi(
  taskId: string,
  query: TaskReviewRecordQuery,
): Promise<TaskReviewRecordPage> {
  const response = await http.get<ApiResponse<TaskReviewRecordPageDto | null>>(
    `/task/${taskId}/review-records`,
    {
      params: {
        pageNo: query.pageNo,
        pageSize: query.pageSize,
        ...(query.sampleName ? { sampleName: query.sampleName } : {}),
      },
      // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
      redirectOnNotFound: false,
    },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.taskReviewRecords.loadFailed"),
    );
  }
  const data = response.data.data;
  // 分页结构缺失或 list 非数组属于协议错误，不得按空数据静默处理。
  if (!data || !Number.isSafeInteger(data.total) || !Array.isArray(data.list)) {
    throw new Error(
      i18n.global.t("taskManagement.taskReviewRecords.loadFailed"),
    );
  }
  return {
    total: data.total,
    list: data.list.map(convertTaskReviewRecord),
  };
}

/** 任务样本状态编码（后端协议；标注与审核任务使用不同子集）。 */
export type TaskSampleStatusCode =
  | "UNSUBMITTED"
  | "SUBMITTED"
  | "REWORKING"
  | "UNREVIEWED"
  | "REWORK_REVIEW"
  | "REVIEWED";

/** 任务样本状态业务枚举（标注与审核任务各取子集）。 */
export type TaskDetailSampleStatus = TaskSampleStatusCode;

/** 样本筛选还允许页签使用组合状态键。 */
export type TaskDetailSampleFilter =
  | TaskDetailSampleStatus
  | "['UNSUBMITTED', 'REWORKING']"
  | "['UNREVIEWED', 'REWORK_REVIEW']";

/** 样本标注来源过滤枚举（AI 标注标签页专用）。 */
export type TaskDetailSampleSource = "ai";

/** 样本状态编码到业务枚举的映射。 */
const SAMPLE_STATUS_BY_CODE: Record<
  TaskSampleStatusCode,
  TaskDetailSampleStatus
> = {
  UNSUBMITTED: "UNSUBMITTED",
  SUBMITTED: "SUBMITTED",
  REWORKING: "REWORKING",
  UNREVIEWED: "UNREVIEWED",
  REWORK_REVIEW: "REWORK_REVIEW",
  REVIEWED: "REVIEWED",
};

/** 单个及组合样本状态对应的服务端筛选入参。 */
const SAMPLE_CODE_BY_STATUS: Record<
  TaskDetailSampleFilter,
  TaskSampleStatusCode | TaskSampleStatusCode[]
> = {
  UNSUBMITTED: "UNSUBMITTED",
  SUBMITTED: "SUBMITTED",
  REWORKING: "REWORKING",
  UNREVIEWED: "UNREVIEWED",
  REWORK_REVIEW: "REWORK_REVIEW",
  REVIEWED: "REVIEWED",
  "['UNSUBMITTED', 'REWORKING']": ["UNSUBMITTED", "REWORKING"],
  "['UNREVIEWED', 'REWORK_REVIEW']": ["UNREVIEWED", "REWORK_REVIEW"],
};

/** 任务详情样本分页查询参数（样本状态使用后端编码）。 */
export interface TaskDetailQuery {
  pageNo: number;
  pageSize: number;
  /** 样本名称模糊查询关键字。 */
  keyword?: string;
  /** 样本状态过滤；AI 标注来源过滤时按约定必须为空。 */
  status?: TaskDetailSampleFilter;
  /** 标注来源过滤；AI 标注标签页传 ai。 */
  source?: TaskDetailSampleSource;
}

/** /task/{taskId} 响应的后端协议结构。 */
interface TaskDetailDto {
  taskId: number;
  taskName: string;
  taskType: TaskTypeCode;
  /** 设计器编码，工作台跳转用；缺失时页面不打开工作台。 */
  designerCode?: SCENARIO_TYPE | null;
  status: TaskStatusCode;
  projectCode: string;
  assigneeName: string | null;
  batchNo: number | null;
  sampleTotal: number;
  startAt: string | null;
  endAt: string | null;
  sample: TaskDetailSamplePageDto | null;
}

/** 任务样本分页的后端协议结构。 */
interface TaskDetailSamplePageDto {
  pageNo: number;
  pageSize: number;
  total: number;
  list: TaskDetailSampleDto[];
}

/** 任务样本行的后端协议结构。 */
interface TaskDetailSampleDto {
  taskItemId: number;
  itemId: number;
  itemName: string;
  itemStatus: TaskSampleStatusCode;
  thumbnailUrl: string | null;
  manualAnnotationCount: number;
  aiAnnotationCount: number;
  issueCount: number;
}

/** 任务详情样本（前端业务模型）。 */
export interface TaskDetailSample {
  /** 任务样本项 ID（任务内唯一）。 */
  id: number;
  /** 数据集样本 ID（后续工作台样本定位使用）。 */
  itemId: number;
  /** 样本名称。 */
  name: string;
  /** 样本状态（随任务类型取不同枚举子集）。 */
  status: TaskDetailSampleStatus;
  /** 缩略图地址；后端未就绪时为 null，页面回退占位图。 */
  thumbnailUrl: string | null;
  /** 人工标注对象数量。 */
  manualCount: number;
  /** AI 标注对象数量。 */
  aiCount: number;
  /** 可关联问题数量（后端当前固定返回 0）。 */
  issueCount: number;
}

/** 任务详情（标注/审核任务通用，前端业务模型）。 */
export interface TaskDetailInfo {
  /** 任务 ID。 */
  id: string;
  /** 任务名称。 */
  name: string;
  /** 作业类型。 */
  type: TaskWorkType;
  /** 设计器编码；接口未返回时为 null，未约定编码在转换时按协议异常拒绝。 */
  designerCode: SCENARIO_TYPE | null;
  /** 任务状态。 */
  status: TaskWorkStatus;
  /** 所属项目业务编码。 */
  projectCode: string;
  /** 批次号；审核任务可能为 null。 */
  batchNo: number | null;
  /** 负责人姓名；待领取时为 null。 */
  assigneeName: string | null;
  /** 任务样本总数。 */
  sampleCount: number;
  /** 开始时间。 */
  startedAt: string | null;
  /** 截止时间。 */
  deadlineAt: string | null;
  /** 当前页样本（服务端分页）。 */
  samples: TaskDetailSample[];
  /** 当前筛选条件下的样本分页总数。 */
  sampleTotal: number;
}

/** 校验并转换单个任务样本行；协议异常按详情加载失败处理。 */
function convertTaskDetailSample(dto: TaskDetailSampleDto): TaskDetailSample {
  if (
    !Number.isSafeInteger(dto.taskItemId) ||
    !Number.isSafeInteger(dto.itemId) ||
    typeof dto.itemName !== "string" ||
    !(dto.itemStatus in SAMPLE_STATUS_BY_CODE) ||
    (dto.thumbnailUrl !== null && typeof dto.thumbnailUrl !== "string") ||
    isInvalidCount(dto.manualAnnotationCount) ||
    isInvalidCount(dto.aiAnnotationCount) ||
    isInvalidCount(dto.issueCount)
  ) {
    throw new Error(i18n.global.t("taskManagement.taskDetail.loadFailed"));
  }
  return {
    id: dto.taskItemId,
    itemId: dto.itemId,
    name: dto.itemName,
    status: SAMPLE_STATUS_BY_CODE[dto.itemStatus],
    thumbnailUrl: dto.thumbnailUrl,
    manualCount: dto.manualAnnotationCount,
    aiCount: dto.aiAnnotationCount,
    issueCount: dto.issueCount,
  };
}

/**
 * 查询任务详情（含固定任务样本分页）。
 * 用途：任务管理/项目管理任务详情页（共享组件 TaskDetailView）。
 * 参数：taskId 任务 ID（路径参数）；query 为样本分页与筛选，分页由后端执行：
 * keyword 为样本名称模糊查询；status 按样本状态过滤（标注与审核任务状态集
 * 不同，使用后端状态编码）；source=ai 为 AI 标注来源过滤，按后端
 * 约定查询时须清空 status。
 * 返回：TaskDetailInfo，任务基础信息与当前页样本。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function getTaskDetailApi(
  taskId: string,
  query: TaskDetailQuery,
): Promise<TaskDetailInfo> {
  const response = await http.get<ApiResponse<TaskDetailDto>>(
    `/task/${taskId}`,
    {
      params: {
        pageNo: query.pageNo,
        pageSize: query.pageSize,
        ...(query.keyword ? { keyword: query.keyword } : {}),
        // 状态与来源过滤互斥：AI 标注来源查询不携带状态参数。
        ...(query.status
          ? { status: SAMPLE_CODE_BY_STATUS[query.status] }
          : {}),
        ...(query.source ? { source: "AI" } : {}),
      },
      // 组合状态使用重复的 status 参数，不使用 Axios 默认的数组方括号。
      paramsSerializer: { indexes: null },
      // 接口处于前后端联调期，404 不跳转前端 404 页；稳定后移除该配置。
      redirectOnNotFound: false,
    },
  );
  // HTTP 成功不代表业务成功，优先使用业务层错误消息。
  if (String(response.data?.code) !== "0") {
    throw new Error(
      getHttpResponseMessage(response) ||
        i18n.global.t("taskManagement.taskDetail.loadFailed"),
    );
  }
  const data = response.data.data;
  // 基础字段或样本分页结构异常属于协议错误，统一按加载失败提示。
  if (
    !data ||
    !Number.isSafeInteger(data.taskId) ||
    typeof data.taskName !== "string" ||
    !data.taskName ||
    !(data.taskType in TASK_TYPE_BY_CODE) ||
    // 缺失时不打开工作台；返回了未约定的编码才按协议异常处理。
    (data.designerCode != null && !isScenarioDesignerCode(data.designerCode)) ||
    !(data.status in TASK_STATUS_BY_CODE) ||
    typeof data.projectCode !== "string" ||
    (data.assigneeName !== null && typeof data.assigneeName !== "string") ||
    (data.batchNo !== null && !Number.isSafeInteger(data.batchNo)) ||
    isInvalidCount(data.sampleTotal) ||
    (data.startAt !== null && typeof data.startAt !== "string") ||
    (data.endAt !== null && typeof data.endAt !== "string") ||
    !data.sample ||
    !Array.isArray(data.sample.list) ||
    isInvalidCount(data.sample.total)
  ) {
    throw new Error(i18n.global.t("taskManagement.taskDetail.loadFailed"));
  }
  return {
    id: String(data.taskId),
    name: data.taskName,
    type: TASK_TYPE_BY_CODE[data.taskType],
    designerCode: isScenarioDesignerCode(data.designerCode)
      ? data.designerCode
      : null,
    status: TASK_STATUS_BY_CODE[data.status],
    projectCode: data.projectCode,
    batchNo: data.batchNo,
    assigneeName: data.assigneeName,
    sampleCount: data.sampleTotal,
    startedAt: data.startAt,
    deadlineAt: data.endAt,
    samples: data.sample.list.map(convertTaskDetailSample),
    sampleTotal: data.sample.total,
  };
}
