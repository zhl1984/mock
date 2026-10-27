import http, { getHttpResponseMessage } from "./http";
import { ScenarioDesignerCode, type SCENARIO_TYPE } from "@/constants/scenario";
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

/** 任务领取结果（前端业务模型）。 */
export interface TaskClaimResult {
  /** 领取的任务 ID。 */
  taskId: number;
  /** 领取后的作业类型。 */
  taskType: TaskWorkType;
  /** 领取后的任务状态（领取成功即为进行中）。 */
  status: TaskWorkStatus;
  /** 领取后的负责人用户 ID（当前用户）。 */
  assigneeId: number | null;
  /** 关联的质检任务 ID；无关联时为 null。 */
  qualityTaskId: number | null;
}

/** /task/{taskId}/claim 响应的后端协议结构。 */
interface TaskClaimResultDto {
  taskId: number;
  taskType: TaskTypeCode;
  status: TaskStatusCode;
  assigneeId: number | null;
  qualityTaskId: number | null;
}

/**
 * 领取任务：当前用户成为任务负责人，任务由待领取转为进行中。
 * 用途：任务管理入口任务列表「待领取」二次确认后的提交。
 * 参数：taskId 任务 ID（路径参数，整数）。
 * 返回：TaskClaimResult，领取后的任务类型、状态与负责人信息。
 * 说明：接口处于前后端联调期，显式配置 redirectOnNotFound: false，联调稳定后移除。
 */
export async function claimTaskApi(taskId: number): Promise<TaskClaimResult> {
  const response = await http.post<ApiResponse<TaskClaimResultDto | null>>(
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
  const data = response.data.data;
  // 领取结果缺失或编码异常属于协议错误，不得按成功提示处理。
  if (
    !data ||
    !Number.isSafeInteger(data.taskId) ||
    !(data.taskType in TASK_TYPE_BY_CODE) ||
    !(data.status in TASK_STATUS_BY_CODE) ||
    (data.assigneeId !== null && !Number.isSafeInteger(data.assigneeId)) ||
    (data.qualityTaskId !== null && !Number.isSafeInteger(data.qualityTaskId))
  ) {
    throw new Error(
      i18n.global.t("taskManagement.projectTask.feedback.claimFailed"),
    );
  }
  return {
    taskId: data.taskId,
    taskType: TASK_TYPE_BY_CODE[data.taskType],
    status: TASK_STATUS_BY_CODE[data.status],
    assigneeId: data.assigneeId,
    qualityTaskId: data.qualityTaskId,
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
export type TaskDetailSampleStatus =
  | "unsubmitted"
  | "submitted"
  | "reworking"
  | "unreviewed"
  | "reworkReview"
  | "reviewed";

/** 样本标注来源过滤枚举（AI 标注标签页专用）。 */
export type TaskDetailSampleSource = "ai";

/** 样本状态编码到业务枚举的映射。 */
const SAMPLE_STATUS_BY_CODE: Record<
  TaskSampleStatusCode,
  TaskDetailSampleStatus
> = {
  UNSUBMITTED: "unsubmitted",
  SUBMITTED: "submitted",
  REWORKING: "reworking",
  UNREVIEWED: "unreviewed",
  REWORK_REVIEW: "reworkReview",
  REVIEWED: "reviewed",
};

/** 业务枚举到样本状态编码的映射（服务端筛选入参）。 */
const SAMPLE_CODE_BY_STATUS: Record<
  TaskDetailSampleStatus,
  TaskSampleStatusCode
> = {
  unsubmitted: "UNSUBMITTED",
  submitted: "SUBMITTED",
  reworking: "REWORKING",
  unreviewed: "UNREVIEWED",
  reworkReview: "REWORK_REVIEW",
  reviewed: "REVIEWED",
};

/** 任务详情样本分页查询参数（业务枚举入参，API 层转换为后端编码）。 */
export interface TaskDetailQuery {
  pageNo: number;
  pageSize: number;
  /** 样本名称模糊查询关键字。 */
  keyword?: string;
  /** 样本状态过滤；AI 标注来源过滤时按约定必须为空。 */
  status?: TaskDetailSampleStatus;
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
 * 不同，业务枚举在此转为后端编码）；source=ai 为 AI 标注来源过滤，按后端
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
