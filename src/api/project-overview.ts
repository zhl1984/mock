/** 项目总览周期。接口接入后再映射后端枚举。 */
export type ProjectOverviewPeriod = "today" | "7d" | "30d";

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

/** 标注样本按日数量。日期使用月-日，不含年份。 */
export interface AnnotationSamplePoint {
  date: string;
  submitted: number;
  rework: number;
  annotating: number;
}

/** 审核样本按日数量。自动通过可以为 0，仍保留该日。 */
export interface QualitySamplePoint {
  date: string;
  submitted: number;
  passed: number;
  rechecked: number;
  rejected: number;
  autoPassed: number;
}

/** 效率或时长的按日趋势。annotation、quality 分别对应标注和质检。 */
export interface EfficiencyTrendPoint {
  date: string;
  annotation: number;
  quality: number;
}

/** 按日活跃人数。annotation、quality 分别对应标注和质检。 */
export interface StaffActivityPoint {
  date: string;
  annotation: number;
  quality: number;
}

/** 项目总览快照：状态、进度、样本量、效率时长和活跃人数。 */
export interface ProjectOverviewSnapshot {
  statuses: ProjectOverviewBucket[];
  progress: ProjectOverviewBucket[];
  annotationSamples: AnnotationSamplePoint[];
  qualitySamples: QualitySamplePoint[];
  productionEfficiency: EfficiencyTrendPoint[];
  productionDuration: EfficiencyTrendPoint[];
  staffActivity: StaffActivityPoint[];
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
  annotationSamples: [
    { date: "09-14", submitted: 32, rework: 3, annotating: 8 },
    { date: "09-15", submitted: 48, rework: 4, annotating: 11 },
    { date: "09-16", submitted: 42, rework: 5, annotating: 9 },
    { date: "09-17", submitted: 55, rework: 8, annotating: 7 },
    { date: "09-18", submitted: 62, rework: 3, annotating: 10 },
    { date: "09-19", submitted: 38, rework: 4, annotating: 6 },
    { date: "09-20", submitted: 52, rework: 8, annotating: 12 },
  ],
  qualitySamples: [
    {
      date: "09-14",
      submitted: 22,
      passed: 18,
      rechecked: 2,
      rejected: 3,
      autoPassed: 0,
    },
    {
      date: "09-15",
      submitted: 34,
      passed: 31,
      rechecked: 3,
      rejected: 4,
      autoPassed: 0,
    },
    {
      date: "09-16",
      submitted: 27,
      passed: 25,
      rechecked: 2,
      rejected: 3,
      autoPassed: 0,
    },
    {
      date: "09-17",
      submitted: 40,
      passed: 36,
      rechecked: 4,
      rejected: 5,
      autoPassed: 0,
    },
    {
      date: "09-18",
      submitted: 44,
      passed: 40,
      rechecked: 3,
      rejected: 4,
      autoPassed: 0,
    },
    {
      date: "09-19",
      submitted: 26,
      passed: 22,
      rechecked: 2,
      rejected: 2,
      autoPassed: 0,
    },
    {
      date: "09-20",
      submitted: 30,
      passed: 26,
      rechecked: 3,
      rejected: 4,
      autoPassed: 0,
    },
  ],
  productionEfficiency: [
    { date: "09-14", annotation: 83, quality: 75 },
    { date: "09-15", annotation: 86, quality: 78 },
    { date: "09-16", annotation: 89, quality: 80 },
    { date: "09-17", annotation: 91, quality: 78 },
    { date: "09-18", annotation: 93, quality: 87 },
    { date: "09-19", annotation: 85, quality: 85 },
    { date: "09-20", annotation: 88, quality: 86 },
    { date: "09-21", annotation: 90, quality: 88 },
  ],
  productionDuration: [
    { date: "09-14", annotation: 12.5, quality: 7 },
    { date: "09-15", annotation: 12, quality: 8 },
    { date: "09-16", annotation: 14, quality: 7.5 },
    { date: "09-17", annotation: 11, quality: 6 },
    { date: "09-18", annotation: 10, quality: 7 },
    { date: "09-19", annotation: 12, quality: 6 },
    { date: "09-20", annotation: 11.5, quality: 6 },
    { date: "09-21", annotation: 11, quality: 6 },
  ],
  staffActivity: [
    { date: "09-14", annotation: 12, quality: 8 },
    { date: "09-15", annotation: 14, quality: 9 },
    { date: "09-16", annotation: 13, quality: 10 },
    { date: "09-17", annotation: 16, quality: 9 },
    { date: "09-18", annotation: 15, quality: 11 },
    { date: "09-19", annotation: 17, quality: 10 },
    { date: "09-20", annotation: 16, quality: 12 },
  ],
};

/** 返回快照副本，避免页面改到模块内的静态常量。 */
function cloneSnapshot(
  snapshot: ProjectOverviewSnapshot,
): ProjectOverviewSnapshot {
  return {
    statuses: snapshot.statuses.map((item) => ({ ...item })),
    progress: snapshot.progress.map((item) => ({ ...item })),
    annotationSamples: snapshot.annotationSamples.map((item) => ({ ...item })),
    qualitySamples: snapshot.qualitySamples.map((item) => ({ ...item })),
    productionEfficiency: snapshot.productionEfficiency.map((item) => ({
      ...item,
    })),
    productionDuration: snapshot.productionDuration.map((item) => ({
      ...item,
    })),
    staffActivity: snapshot.staffActivity.map((item) => ({ ...item })),
  };
}

/**
 * 查询项目总览。
 * 参数 period 当前不参与计算，各周期返回同一份设计静态数据。
 * 返回状态、进度、样本量、效率时长和活跃人数，不含展示文案。
 */
export function getProjectOverviewApi(
  _query: ProjectOverviewQuery,
): Promise<ProjectOverviewSnapshot> {
  return Promise.resolve(cloneSnapshot(STATIC_PROJECT_OVERVIEW));
}
