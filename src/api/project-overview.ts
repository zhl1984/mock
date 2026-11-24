import http, { getHttpResponseMessage } from "@/api/http";
import { i18n } from "@/locales";
import type {
  AnnotationPerformanceRaw,
  PerformanceTab,
  QualityPerformanceRaw,
} from "@/views/project-overview/types";

/** 页头统计周期。只在页面使用，请求前转换成图表窗口。 */
export type ProjectOverviewPeriod = "today" | "7d" | "30d";

/** 图表窗口。当天、近 7 天、近 30 天分别对应 DAY、WEEK、MONTH。 */
type ProjectDashboardWindow = "DAY" | "WEEK" | "MONTH";

/** 绩效页签的接口枚举。页面仍使用 annotation、quality。 */
type ProjectPerformanceTabCode = "ANNOTATION" | "QUALITY";

/** 项目总览查询。projectCodes 为空时不传，表示全部授权项目。 */
export interface ProjectOverviewQuery {
  period: ProjectOverviewPeriod;
  projectCodes?: string[];
}

/** 绩效查询。日期含首尾，页码从 1 开始。 */
export interface ProjectPerformanceQuery {
  tab: PerformanceTab;
  startDate: string;
  endDate: string;
  projectCodes?: string[];
  pageNo?: number;
  pageSize?: number;
}

/**
 * 图表分桶。不含展示文案，页面按 key 翻译。
 * percentage 已格式化为带百分号的字符串；进度项没有比例时为 null。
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

/**
 * 效率或时长的按日趋势。annotation、quality 分别对应标注和质检。
 * 后端空值在 API 层归零，图表和悬停提示使用同一数值。
 */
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
  progress: Array<ProjectOverviewBucket & { label: string }>;
  annotationSamples: AnnotationSamplePoint[];
  qualitySamples: QualitySamplePoint[];
  productionEfficiency: EfficiencyTrendPoint[];
  productionDuration: EfficiencyTrendPoint[];
  staffActivity: StaffActivityPoint[];
}

/** 状态 key，与环形图颜色和国际化文案一一对应。 */
export const ProjectOverviewStatusKey = {
  Pending: "PENDING",
  Processing: "PROCESSING",
  Running: "RUNNING",
  Completed: "COMPLETED",
  Failed: "FAILED",
} as const;

/** 统一响应包装。data 缺失时由请求函数拒绝，不当成空快照。 */
interface ApiResponse<T> {
  code?: string | number | null;
  message?: string | null;
  data?: T | null;
}

/** 项目状态与进度。百分比由后端计算，前端只补百分号。 */
interface ProjectsDto {
  projectTotal?: number | null;
  progressUncalculableProjectCount?: number | null;
  scheduleRiskProjectTotal?: number | null;
  uncalculableProjectCount?: number | null;
  progressPercentageDistribution?: Array<{
    code: string;
    label: string;
    count: number;
    percentage: string;
  }> | null;
  statusDistribution?: Array<{
    code?: string | null;
    count?: number | null;
    percentage?: number | null;
  }> | null;
  progressDistribution?: {
    risk?: number | null;
    overdue?: number | null;
    dueSoon?: number | null;
    longUnfinished?: number | null;
  } | null;
}

/**
 * 按日图表点。同时存在汇总字段和明细字段，页面只读取文档约定的汇总口径。
 * annotationAverageSeconds、qualityAverageSeconds 的说明单位是分钟/样本。
 */
interface ChartPointDto {
  date?: string | null;
  annotationSubmitCount?: number | null;
  rework_submit_count?: number | null;
  annotation_in_progress_count?: number | null;
  qualitySubmitCount?: number | null;
  quality_pass_count?: number | null;
  recheck_pass_count?: number | null;
  qualityRejectCount?: number | null;
  auto_pass_count?: number | null;
  annotationEfficiency?: number | null;
  qualityEfficiency?: number | null;
  annotationAverageSeconds?: number | null;
  qualityAverageSeconds?: number | null;
  annotation_active?: number | null;
  quality_active?: number | null;
}

/** 工作、效率和人员图表。points 缺失时按没有日期处理。 */
interface ChartsDto {
  points?: ChartPointDto[] | null;
}

/** 绩效行。标注和质检字段共用一行，缺省字段在转换时归零。 */
interface PerformanceRowDto {
  userId?: number | string | null;
  member?: string | null;
  annotation_sample?: number | null;
  annotationSubmitCount?: number | null;
  created_object_count?: number | null;
  globalLabelCount?: number | null;
  annotationDurationHours?: number | null;
  annotationAverageMinutes?: number | null;
  annotationEfficiency?: number | null;
  rework_sample?: number | null;
  rework_submit_count?: number | null;
  reworkDurationHours?: number | null;
  reworkEfficiency?: number | null;
  reworkAverageMinutes?: number | null;
  reviewed_count?: number | null;
  reviewed_pass_count?: number | null;
  samplePassRate?: number | null;
  quality_sample?: number | null;
  qualitySubmitCount?: number | null;
  pass_sample?: number | null;
  qualityPassCount?: number | null;
  reject_sample?: number | null;
  qualityRejectCount?: number | null;
  qualityObjectCount?: number | null;
  qualityDurationHours?: number | null;
  qualityAverageMinutes?: number | null;
  qualityEfficiency?: number | null;
  recheck_sample?: number | null;
  recheckCount?: number | null;
  recheckDurationHours?: number | null;
  recheckAverageMinutes?: number | null;
  recheckEfficiency?: number | null;
}

/** 绩效分页。rows 不是数组时视为没有成员。 */
interface PerformanceDto {
  rows?: PerformanceRowDto[] | null;
}

interface DashboardParams {
  window: ProjectDashboardWindow;
  projectCodes?: string[];
}

interface PerformanceParams {
  tab: ProjectPerformanceTabCode;
  startDate: string;
  endDate: string;
  pageNo: number;
  pageSize: number;
  projectCodes?: string[];
}

const WINDOWS: Record<ProjectOverviewPeriod, ProjectDashboardWindow> = {
  today: "DAY",
  "7d": "WEEK",
  "30d": "MONTH",
};

const PERFORMANCE_TABS: Record<PerformanceTab, ProjectPerformanceTabCode> = {
  annotation: "ANNOTATION",
  quality: "QUALITY",
};

/** 兼容业务码失败和 HTTP 失败，优先使用响应体中的业务消息。 */
function resolveErrorMessage(error: unknown): string {
  const detail = error as {
    response?: unknown;
    originalError?: { response?: unknown };
    message?: unknown;
  } | null;
  return (
    getHttpResponseMessage(
      detail?.response ?? detail?.originalError?.response,
    ) ||
    (typeof detail?.message === "string" && detail.message) ||
    i18n.global.t("projectOverview.feedback.loadFailed")
  );
}

/** 有限非负数量。百分比、效率允许为 0，负数和 NaN 不当成有效值。 */
function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 图表计数缺省为 0。未采集的标注中快照没有单独空态，按 0 画柱。 */
function countOrZero(value: unknown): number {
  const count = finiteNumber(value);
  return count === null || count < 0 ? 0 : count;
}

/** 效率、时长和比率的有效数值原样保留，非法值返回 null。 */
function metricOrNull(value: unknown): number | null {
  const metric = finiteNumber(value);
  return metric === null ? null : metric;
}

/** 图表效率、时长及绩效指标空值归零，有效数值不截断精度。 */
function metricOrZero(value: unknown): number {
  return metricOrNull(value) ?? 0;
}

/** 后端百分比是数值。保留两位小数并追加百分号，非法值留给页面显示空占位。 */
function toPercentageLabel(value: unknown): string | null {
  const percentage = finiteNumber(value);
  return percentage === null ? null : `${percentage.toFixed(2)}%`;
}

/** 横轴只用月-日。无法识别的日期原样保留，避免丢掉该点。 */
function toMonthDay(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const matched = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  return matched ? `${matched[2]}-${matched[3]}` : value.trim();
}

/** 用户 ID 作为表格行键。缺失时丢弃该行，避免空键互相覆盖。 */
function toMemberId(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim()) return value.trim();
  return null;
}

/** 页码和页大小限制在接口允许范围内，非法值回退默认页。 */
function toPage(query: ProjectPerformanceQuery): {
  pageNo: number;
  pageSize: number;
} {
  const pageNo = finiteNumber(query.pageNo);
  const pageSize = finiteNumber(query.pageSize);
  return {
    pageNo: Math.min(Math.max(Math.trunc(pageNo ?? 1), 1), 10000),
    pageSize: Math.min(Math.max(Math.trunc(pageSize ?? 20), 1), 200),
  };
}

/** 读取业务包装。HTTP 200 或 400 都不能代替 code === 0。 */
async function request<T extends object>(
  path: string,
  params: DashboardParams | PerformanceParams,
): Promise<T> {
  try {
    const response = await http.get<ApiResponse<T>>(path, {
      params,
      // 项目编码数组按重复 query key 发送，不使用 projectCodes[]。
      paramsSerializer: { indexes: null },
      skipError: true,
      // 联调期接口未部署时不跳前端 404，稳定后移除。
      redirectOnNotFound: false,
    });
    const body = response?.data;
    if (String(body?.code) !== "0") {
      throw new Error(
        getHttpResponseMessage(response) ||
          i18n.global.t("projectOverview.feedback.loadFailed"),
      );
    }
    if (
      !body?.data ||
      typeof body.data !== "object" ||
      Array.isArray(body.data)
    ) {
      throw new Error(i18n.global.t("projectOverview.feedback.loadFailed"));
    }
    return body.data;
  } catch (error) {
    throw new Error(resolveErrorMessage(error));
  }
}

/** 周期转换为窗口，并省略空的项目筛选。 */
function toDashboardParams(query: ProjectOverviewQuery): DashboardParams {
  return {
    window: WINDOWS[query.period],
    ...(query.projectCodes?.length ? { projectCodes: query.projectCodes } : {}),
  };
}

/** 状态按接口顺序保留。没有编码或数量的项不进入图例。 */
function toStatuses(data: ProjectsDto): ProjectOverviewBucket[] {
  if (!Array.isArray(data.statusDistribution)) return [];
  return data.statusDistribution.flatMap((item) => {
    const count = finiteNumber(item?.count);
    if (
      !item ||
      typeof item.code !== "string" ||
      !item.code ||
      count === null
    ) {
      return [];
    }
    return [
      { key: item.code, count, percentage: toPercentageLabel(item.percentage) },
    ];
  });
}

/** 保留接口区间顺序和零计数，跳过缺少区间或数量的数据。 */
function toProgress(data: ProjectsDto): ProjectOverviewSnapshot["progress"] {
  const buckets = data.progressPercentageDistribution;
  if (!Array.isArray(buckets)) return [];
  return buckets.flatMap((item) => {
    const count = finiteNumber(item?.count);
    if (!item?.code || !item.label || count === null) return [];
    return [
      {
        key: item.code,
        label: item.label,
        count,
        percentage: item.percentage ?? null,
      },
    ];
  });
}

/** 同一日期同时供给六张图，缺日期的点无法定位横轴。 */
function toChartPoints(points: ChartPointDto[] | null | undefined): {
  annotationSamples: AnnotationSamplePoint[];
  qualitySamples: QualitySamplePoint[];
  productionEfficiency: EfficiencyTrendPoint[];
  productionDuration: EfficiencyTrendPoint[];
  staffActivity: StaffActivityPoint[];
} {
  const rows = Array.isArray(points) ? points : [];
  const annotationSamples: AnnotationSamplePoint[] = [];
  const qualitySamples: QualitySamplePoint[] = [];
  const productionEfficiency: EfficiencyTrendPoint[] = [];
  const productionDuration: EfficiencyTrendPoint[] = [];
  const staffActivity: StaffActivityPoint[] = [];

  rows.forEach((point) => {
    const date = toMonthDay(point?.date);
    if (!date) return;
    annotationSamples.push({
      date,
      // 标注提交含首次和返修，不使用不含返修的 annotation_submit_count。
      submitted: countOrZero(point.annotationSubmitCount),
      rework: countOrZero(point.rework_submit_count),
      annotating: countOrZero(point.annotation_in_progress_count),
    });
    qualitySamples.push({
      date,
      submitted: countOrZero(point.qualitySubmitCount),
      passed: countOrZero(point.quality_pass_count),
      rechecked: countOrZero(point.recheck_pass_count),
      rejected: countOrZero(point.qualityRejectCount),
      autoPassed: countOrZero(point.auto_pass_count),
    });
    productionEfficiency.push({
      date,
      annotation: metricOrZero(point.annotationEfficiency),
      quality: metricOrZero(point.qualityEfficiency),
    });
    productionDuration.push({
      date,
      // 字段名带 seconds，接口说明的单位已是分钟/样本，不再换算。
      annotation: metricOrZero(point.annotationAverageSeconds),
      quality: metricOrZero(point.qualityAverageSeconds),
    });
    staffActivity.push({
      date,
      annotation: countOrZero(point.annotation_active),
      quality: countOrZero(point.quality_active),
    });
  });

  return {
    annotationSamples,
    qualitySamples,
    productionEfficiency,
    productionDuration,
    staffActivity,
  };
}

/** 标注绩效。结果准确率没有接口字段，固定为 null，页面显示空占位。 */
function toAnnotationRow(
  row: PerformanceRowDto,
  memberId: string,
): AnnotationPerformanceRaw {
  return {
    memberId,
    memberName: typeof row.member === "string" ? row.member : "",
    sampleCount: metricOrZero(row.annotation_sample),
    sampleTimes: metricOrZero(row.annotationSubmitCount),
    resultCount: metricOrZero(row.created_object_count),
    labelCount: metricOrZero(row.globalLabelCount),
    durationHours: metricOrZero(row.annotationDurationHours),
    averageMinutes: metricOrZero(row.annotationAverageMinutes),
    efficiency: metricOrZero(row.annotationEfficiency),
    repairSampleCount: metricOrZero(row.rework_sample),
    repairSampleTimes: metricOrZero(row.rework_submit_count),
    repairDurationHours: metricOrZero(row.reworkDurationHours),
    repairEfficiency: metricOrZero(row.reworkEfficiency),
    repairAverageMinutes: metricOrZero(row.reworkAverageMinutes),
    inspectedSampleCount: metricOrZero(row.reviewed_count),
    passedSampleCount: metricOrZero(row.reviewed_pass_count),
    samplePassRate: metricOrZero(row.samplePassRate),
    resultAccuracy: null,
  };
}

/** 质检绩效。全局标签与标注页签共用 globalLabelCount。 */
function toQualityRow(
  row: PerformanceRowDto,
  memberId: string,
): QualityPerformanceRaw {
  return {
    memberId,
    memberName: typeof row.member === "string" ? row.member : "",
    sampleCount: metricOrZero(row.quality_sample),
    sampleTimes: metricOrZero(row.qualitySubmitCount),
    passedSampleCount: metricOrZero(row.pass_sample),
    passedSampleTimes: metricOrZero(row.qualityPassCount),
    rejectedSampleCount: metricOrZero(row.reject_sample),
    rejectedSampleTimes: metricOrZero(row.qualityRejectCount),
    resultCount: metricOrZero(row.qualityObjectCount),
    labelCount: metricOrZero(row.globalLabelCount),
    durationHours: metricOrZero(row.qualityDurationHours),
    averageMinutes: metricOrZero(row.qualityAverageMinutes),
    efficiency: metricOrZero(row.qualityEfficiency),
    reviewSampleCount: metricOrZero(row.recheck_sample),
    reviewSampleTimes: metricOrZero(row.recheckCount),
    reviewDurationHours: metricOrZero(row.recheckDurationHours),
    reviewAverageMinutes: metricOrZero(row.recheckAverageMinutes),
    reviewEfficiency: metricOrZero(row.recheckEfficiency),
  };
}

/**
 * 查询项目状态、进度以及工作、效率、人员图表。
 * 参数 period 转换为 window；两个接口使用同一组筛选。
 * 返回页面快照。任一接口失败时整次查询失败，由页面保留上一次成功结果。
 */
export async function getProjectOverviewApi(
  query: ProjectOverviewQuery,
): Promise<ProjectOverviewSnapshot> {
  const params = toDashboardParams(query);
  const [projects, charts] = await Promise.all([
    request<ProjectsDto>("/project-dashboard/projects", params),
    request<ChartsDto>("/project-dashboard/charts", params),
  ]);
  return {
    statuses: toStatuses(projects),
    progress: toProgress(projects),
    ...toChartPoints(charts.points),
  };
}

/**
 * 查询一页绩效。
 * 参数 tab、startDate、endDate 必填；pageNo 默认 1，pageSize 默认 20，最大 200。
 * 返回当前页签的原始行，不含展示文案。没有用户 ID 的行会被跳过。
 */
export async function getProjectPerformanceApi(
  query: ProjectPerformanceQuery & { tab: "annotation" },
): Promise<AnnotationPerformanceRaw[]>;
export async function getProjectPerformanceApi(
  query: ProjectPerformanceQuery & { tab: "quality" },
): Promise<QualityPerformanceRaw[]>;
export async function getProjectPerformanceApi(
  query: ProjectPerformanceQuery,
): Promise<AnnotationPerformanceRaw[] | QualityPerformanceRaw[]> {
  const page = toPage(query);
  const data = await request<PerformanceDto>("/project-dashboard/performance", {
    tab: PERFORMANCE_TABS[query.tab],
    startDate: query.startDate,
    endDate: query.endDate,
    pageNo: page.pageNo,
    pageSize: page.pageSize,
    ...(query.projectCodes?.length ? { projectCodes: query.projectCodes } : {}),
  });
  const rows = Array.isArray(data.rows) ? data.rows : [];
  return rows.flatMap((row) => {
    const memberId = toMemberId(row?.userId);
    if (!memberId) return [];
    return [
      query.tab === "annotation"
        ? toAnnotationRow(row, memberId)
        : toQualityRow(row, memberId),
    ];
  });
}
