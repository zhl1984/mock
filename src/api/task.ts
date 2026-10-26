import http, { getHttpResponseMessage } from "./http";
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
