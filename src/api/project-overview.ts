/** 项目总览周期。与数据总览选项一致，接口接入后再映射后端枚举。 */
export type ProjectOverviewPeriod = "7d" | "30d" | "3m" | "6m" | "1y";

/** 页面查询参数。当前静态数据不按周期变化，签名留给后续接口。 */
export interface ProjectOverviewQuery {
  period: ProjectOverviewPeriod;
}

/**
 * 图表分桶。不含展示文案，页面按 key 翻译，避免静态数据写死语言。
 * percentage 使用后端百分比字符串；进度项暂无比例时为 null。
 */
export interface ProjectOverviewBucket {
  key: string;
  count: number;
  percentage: string | null;
}

/** 项目总览快照：状态分布与进度分布。 */
export interface ProjectOverviewSnapshot {
  statuses: ProjectOverviewBucket[];
  progress: ProjectOverviewBucket[];
}

/** 状态 key，与环形图颜色和国际化文案一一对应。 */
export const ProjectOverviewStatusKey = {
  NotStarted: "NOT_STARTED",
  InProgress: "IN_PROGRESS",
  Paused: "PAUSED",
  Completed: "COMPLETED",
  Closed: "CLOSED",
} as const;

/** 进度 key，与柱状图类目和国际化文案一一对应。 */
export const ProjectOverviewProgressKey = {
  Risk: "RISK",
  Overdue: "OVERDUE",
  DueSoon: "DUE_SOON",
  Stale: "STALE",
} as const;

/**
 * 设计稿静态快照。
 * 接口就绪后删除本常量，改为请求结果转换；数量和百分比不要散落到页面。
 */
const STATIC_PROJECT_OVERVIEW: ProjectOverviewSnapshot = {
  statuses: [
    { key: ProjectOverviewStatusKey.NotStarted, count: 0, percentage: "0.0%" },
    { key: ProjectOverviewStatusKey.InProgress, count: 1, percentage: "33.3%" },
    { key: ProjectOverviewStatusKey.Paused, count: 0, percentage: "0.0%" },
    { key: ProjectOverviewStatusKey.Completed, count: 2, percentage: "66.7%" },
    { key: ProjectOverviewStatusKey.Closed, count: 0, percentage: "0.0%" },
  ],
  progress: [
    { key: ProjectOverviewProgressKey.Risk, count: 0, percentage: null },
    { key: ProjectOverviewProgressKey.Overdue, count: 0, percentage: null },
    { key: ProjectOverviewProgressKey.DueSoon, count: 1, percentage: null },
    { key: ProjectOverviewProgressKey.Stale, count: 1, percentage: null },
  ],
};

/** 返回快照副本，避免页面改到模块内的静态常量。 */
function cloneSnapshot(
  snapshot: ProjectOverviewSnapshot,
): ProjectOverviewSnapshot {
  return {
    statuses: snapshot.statuses.map((item) => ({ ...item })),
    progress: snapshot.progress.map((item) => ({ ...item })),
  };
}

/**
 * 查询项目总览。
 * 参数 period 当前不参与计算，各周期返回同一份设计静态数据。
 * 返回状态分布和进度分布，不含展示文案。
 */
export function getProjectOverviewApi(
  _query: ProjectOverviewQuery,
): Promise<ProjectOverviewSnapshot> {
  return Promise.resolve(cloneSnapshot(STATIC_PROJECT_OVERVIEW));
}
