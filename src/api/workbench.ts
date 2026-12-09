import http, { getHttpResponseMessage } from "@/api/http";
import { i18n } from "@/locales";

/** 与任务管理 task.task_type 对齐的大写任务类型。省略表示全部。 */
export type WorkbenchTaskType = "ANNOTATION" | "QUALITY";

/** 分页查询公共参数。未传时使用文档默认值，非法值拒绝而不是回退。 */
export interface WorkbenchPageQuery {
  pageNo?: number;
  pageSize?: number;
}

/** 待办筛选。taskType 只接受 ANNOTATION / QUALITY。 */
export interface WorkbenchTaskQuery extends WorkbenchPageQuery {
  taskType?: WorkbenchTaskType;
}

/** 可参与项目筛选。keyword 匹配项目名称或 projectCode。 */
export interface WorkbenchProjectQuery extends WorkbenchTaskQuery {
  keyword?: string;
}

/**
 * 我的工作概览。
 * 六项均为原始计数，缺字段不能当成 0。
 */
export interface WorkbenchOverview {
  projectCount: number;
  taskCount: number;
  annotationCount: number;
  qualityCount: number;
  todayAnnotationCount: number;
  todayQualityCount: number;
}

/** 我的标注或质检待办。时间缺失时为 null。 */
export interface WorkbenchTask {
  taskId: number;
  taskType: WorkbenchTaskType;
  taskName: string;
  status: "IN_PROGRESS";
  assigneeId: number;
  sampleTotal: number;
  processedCount: number;
  startAt: string | null;
  endAt: string | null;
  /** 任务所属项目业务编码，用于跳转任务详情。 */
  projectCode: string;
  projectName: string;
}

/** 本人在某进行中项目上的唯一职责及可领取数量。 */
export interface WorkbenchProject {
  projectCode: string;
  projectName: string;
  projectDesc: string | null;
  projectTypeCategory: string | null;
  projectStatus: "RUNNING";
  taskType: WorkbenchTaskType;
  deadline: string | null;
  taskCount: number;
  sampleCount: number;
  progressPercent: number;
}

/** 同一 keyword 下的职责分组计数，不受当前 taskType 和分页影响。 */
export interface WorkbenchProjectCounts {
  all: number;
  annotation: number;
  quality: number;
}

/** 公告标签。pinned、system、task 分别对应置顶公告、系统通知、任务公告。 */
export type WorkbenchAnnouncementTag = "pinned" | "system" | "task";

/** 设计分支公告。标签、正文和发布日期按设计稿，页面只展示日期。 */
export interface WorkbenchAnnouncement {
  id: string;
  tag: WorkbenchAnnouncementTag;
  content: string;
  /** 发布时间，格式 YYYY-MM-DD。 */
  publishedAt: string;
}

/** 待办、公告共用的分页结构。 */
export interface WorkbenchPage<T> {
  pageNo: number;
  pageSize: number;
  total: number;
  list: T[];
}

/** 项目分页在统一分页上附加职责计数。 */
export interface WorkbenchProjectPage extends WorkbenchPage<WorkbenchProject> {
  counts: WorkbenchProjectCounts;
}

/** 后端业务包装。HTTP 状态不能单独代表成功。 */
interface ApiResponse<T> {
  code?: string | number;
  message?: string | null;
  data?: T | null;
}

/** 文档约定的默认页码。 */
export const WORKBENCH_DEFAULT_PAGE_NO = 1;

/** 文档约定的默认每页条数，合法范围 1～100。 */
export const WORKBENCH_DEFAULT_PAGE_SIZE = 10;

/** 文档允许的最大每页条数。无分页器的列表按这个大小翻页。 */
export const WORKBENCH_MAX_PAGE_SIZE = 100;

/**
 * 设计分支公告。
 * 公告模块继续使用这组静态数据，不请求 GET /workbench/announcements。
 * 顺序即轮播顺序，第一条与公告条设计稿文案一致。
 */
const STATIC_WORKBENCH_ANNOUNCEMENTS: WorkbenchAnnouncement[] = [
  {
    id: "notice-spec-updated",
    tag: "pinned",
    content: "医学影像项目标注规范已更新，请开始任务前及时查看",
    publishedAt: "2026-09-24",
  },
  {
    id: "notice-system-maintenance",
    tag: "system",
    content: "标注工具将于本周六 02:00—04:00 进行例行维护",
    publishedAt: "2026-09-23",
  },
  {
    id: "notice-point-cloud-batch",
    tag: "task",
    content: "城市点云项目新增审核批次，符合权限的操作员可领取",
    publishedAt: "2026-09-22",
  },
];

const OVERVIEW_FIELDS = [
  "projectCount",
  "taskCount",
  "annotationCount",
  "qualityCount",
  "todayAnnotationCount",
  "todayQualityCount",
] as const satisfies readonly (keyof WorkbenchOverview)[];

/** 读取失败时使用工作台通用文案，避免把不完整响应展示成 0。 */
function loadFailed(): Error {
  return new Error(i18n.global.t("workbench.feedback.loadFailed"));
}

/** 非负安全整数。缺字段、小数和超出安全范围都不能当成有效计数。 */
function readCount(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    return undefined;
  }
  return value;
}

/** 可空字符串。字段缺失和空值不同，缺失必须失败。 */
function readNullableText(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === "string") return value;
  return undefined;
}

/** 任务类型只接受文档枚举，小写和其他值视为响应不完整。 */
function readTaskType(value: unknown): WorkbenchTaskType | undefined {
  if (value === "ANNOTATION" || value === "QUALITY") return value;
  return undefined;
}

/** 校验分页参数。省略时用默认值，0 或超出 1～100 的页大小直接拒绝。 */
function resolvePage(query: WorkbenchPageQuery): {
  pageNo: number;
  pageSize: number;
} {
  const pageNo = query.pageNo ?? WORKBENCH_DEFAULT_PAGE_NO;
  const pageSize = query.pageSize ?? WORKBENCH_DEFAULT_PAGE_SIZE;
  // 非法值不静默改成第 1 页，与后端拒绝策略一致，也不把无效参数发给后端。
  if (
    !Number.isInteger(pageNo) ||
    pageNo < 1 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > WORKBENCH_MAX_PAGE_SIZE
  ) {
    throw new Error("工作台分页参数无效");
  }
  return { pageNo, pageSize };
}

/** 去掉首尾空白。空白 keyword 视为未传，避免后端把空串当成非法筛选。 */
function normalizeKeyword(keyword: string | undefined): string | undefined {
  const trimmed = keyword?.trim();
  return trimmed ? trimmed : undefined;
}

/** 按页切片并复制公告条目，总数是筛选后的全量。 */
function paginateAnnouncements(
  query: WorkbenchPageQuery,
): WorkbenchPage<WorkbenchAnnouncement> {
  const { pageNo, pageSize } = resolvePage(query);
  const start = (pageNo - 1) * pageSize;
  return {
    pageNo,
    pageSize,
    total: STATIC_WORKBENCH_ANNOUNCEMENTS.length,
    list: STATIC_WORKBENCH_ANNOUNCEMENTS.slice(start, start + pageSize).map(
      (item) => ({ ...item }),
    ),
  };
}

/**
 * 读取业务包装。
 * 400 会被 Axios 当成成功响应交回，因此必须先看 code。
 * 成功但 data 缺失时失败，不能把空对象补成全 0。
 */
async function requestData<T extends object>(
  url: string,
  params: Record<string, unknown>,
): Promise<T> {
  const response = await http.get<ApiResponse<T>>(url, {
    params,
    // 联调期接口未部署时返回 404，不能因此跳到前端 404 页。
    redirectOnNotFound: false,
  });
  const body = response?.data;
  if (String(body?.code) !== "0") {
    throw new Error(getHttpResponseMessage(response) || loadFailed().message);
  }
  if (
    !body?.data ||
    typeof body.data !== "object" ||
    Array.isArray(body.data)
  ) {
    throw loadFailed();
  }
  return body.data;
}

/** 概览六项都必须是非负整数，少一项就整份失败。 */
function toOverview(data: object): WorkbenchOverview {
  const source = data as Record<string, unknown>;
  const overview = {} as WorkbenchOverview;
  for (const field of OVERVIEW_FIELDS) {
    const count = readCount(source[field]);
    // 依赖失败不能伪造 0，缺任意一项都拒绝整份概览。
    if (count === undefined) throw loadFailed();
    overview[field] = count;
  }
  return overview;
}

/** 待办行按契约逐字段校验，时间允许 null，但不接受缺字段。 */
function toTask(value: unknown): WorkbenchTask {
  if (!value || typeof value !== "object") throw loadFailed();
  const source = value as Record<string, unknown>;
  const taskId = readCount(source.taskId);
  const assigneeId = readCount(source.assigneeId);
  const sampleTotal = readCount(source.sampleTotal);
  const processedCount = readCount(source.processedCount);
  const taskType = readTaskType(source.taskType);
  const startAt = readNullableText(source.startAt);
  const endAt = readNullableText(source.endAt);
  if (
    taskId === undefined ||
    taskId < 1 ||
    assigneeId === undefined ||
    sampleTotal === undefined ||
    processedCount === undefined ||
    taskType === undefined ||
    startAt === undefined ||
    endAt === undefined ||
    source.status !== "IN_PROGRESS" ||
    typeof source.taskName !== "string" ||
    typeof source.projectCode !== "string" ||
    !source.projectCode.trim() ||
    typeof source.projectName !== "string"
  ) {
    throw loadFailed();
  }
  return {
    taskId,
    taskType,
    taskName: source.taskName,
    status: "IN_PROGRESS",
    assigneeId,
    sampleTotal,
    processedCount,
    startAt,
    endAt,
    projectCode: source.projectCode,
    projectName: source.projectName,
  };
}

/** 项目行只保留契约字段。进度是有限数字，计数仍然必须是非负整数。 */
function toProject(value: unknown): WorkbenchProject {
  if (!value || typeof value !== "object") throw loadFailed();
  const source = value as Record<string, unknown>;
  const taskCount = readCount(source.taskCount);
  const sampleCount = readCount(source.sampleCount);
  const taskType = readTaskType(source.taskType);
  const projectDesc = readNullableText(source.projectDesc);
  const projectTypeCategory = readNullableText(source.projectTypeCategory);
  const deadline = readNullableText(source.deadline);
  const progress = source.progressPercent;
  if (
    taskCount === undefined ||
    sampleCount === undefined ||
    taskType === undefined ||
    projectDesc === undefined ||
    projectTypeCategory === undefined ||
    deadline === undefined ||
    typeof progress !== "number" ||
    !Number.isFinite(progress) ||
    source.projectStatus !== "RUNNING" ||
    typeof source.projectCode !== "string" ||
    typeof source.projectName !== "string"
  ) {
    throw loadFailed();
  }
  return {
    projectCode: source.projectCode,
    projectName: source.projectName,
    projectDesc,
    projectTypeCategory,
    projectStatus: "RUNNING",
    taskType,
    deadline,
    taskCount,
    sampleCount,
    progressPercent: progress,
  };
}

/** 分页元数据必须完整。list 不是数组时不能当成空列表。 */
function toPageMeta(data: object): {
  pageNo: number;
  pageSize: number;
  total: number;
} {
  const source = data as Record<string, unknown>;
  const pageNo = readCount(source.pageNo);
  const pageSize = readCount(source.pageSize);
  const total = readCount(source.total);
  // 页大小为 0 时无法计算后续页，和缺 total 一样视为响应不完整。
  if (
    pageNo === undefined ||
    pageNo < 1 ||
    pageSize === undefined ||
    pageSize < 1 ||
    total === undefined ||
    !Array.isArray(source.list)
  ) {
    throw loadFailed();
  }
  return { pageNo, pageSize, total };
}

/** 分组计数缺一项就失败。不能用当前页列表长度代替全部职责计数。 */
function toCounts(value: unknown): WorkbenchProjectCounts {
  if (!value || typeof value !== "object") throw loadFailed();
  const source = value as Record<string, unknown>;
  const all = readCount(source.all);
  const annotation = readCount(source.annotation);
  const quality = readCount(source.quality);
  if (all === undefined || annotation === undefined || quality === undefined) {
    throw loadFailed();
  }
  return { all, annotation, quality };
}

/**
 * 把无分页器的列表按最大页大小取完。
 * 后续页沿用首页回显的 pageSize。空页或已达到 total 时停止，避免 total 偏大时一直请求。
 */
export async function collectWorkbenchPages<T>(
  loadPage: (pageNo: number, pageSize: number) => Promise<WorkbenchPage<T>>,
): Promise<T[]> {
  const first = await loadPage(1, WORKBENCH_MAX_PAGE_SIZE);
  const items = [...first.list];
  // 首页已覆盖总数，或页大小无效时不再继续翻页。
  if (first.pageSize < 1 || items.length >= first.total) return items;
  const pageCount = Math.ceil(first.total / first.pageSize);
  for (let pageNo = 2; pageNo <= pageCount; pageNo += 1) {
    const page = await loadPage(pageNo, first.pageSize);
    items.push(...page.list);
    if (page.list.length === 0 || items.length >= first.total) break;
  }
  return items;
}

/**
 * 查询我的工作概览。
 * 对应 GET /workbench/overview。六项计数来自当前用户的真实任务和日志。
 */
export async function getWorkbenchOverviewApi(): Promise<WorkbenchOverview> {
  const data = await requestData<Record<string, unknown>>(
    "/production/workbench/overview",
    {},
  );
  return toOverview(data);
}

/**
 * 查询我的标注与质检待办。
 * 对应 GET /workbench/tasks。taskType 省略表示全部，分页非法时不发请求。
 */
export async function getWorkbenchTasksApi(
  query: WorkbenchTaskQuery = {},
): Promise<WorkbenchPage<WorkbenchTask>> {
  const page = resolvePage(query);
  const data = await requestData<Record<string, unknown>>(
    "/production/workbench/tasks",
    {
      ...page,
      ...(query.taskType ? { taskType: query.taskType } : {}),
    },
  );
  const meta = toPageMeta(data);
  const list = (data.list as unknown[]).map(toTask);
  return { ...meta, list };
}

/**
 * 查询本人可参与的进行中项目。
 * 对应 GET /workbench/projects。counts 由后端按 keyword 计算，不在这里重算。
 */
export async function getWorkbenchProjectsApi(
  query: WorkbenchProjectQuery = {},
): Promise<WorkbenchProjectPage> {
  const page = resolvePage(query);
  const keyword = normalizeKeyword(query.keyword);
  const data = await requestData<Record<string, unknown>>(
    "/production/workbench/projects",
    {
      ...page,
      ...(query.taskType ? { taskType: query.taskType } : {}),
      ...(keyword ? { keyword } : {}),
    },
  );
  const meta = toPageMeta(data);
  const list = (data.list as unknown[]).map(toProject);
  return { ...meta, list, counts: toCounts(data.counts) };
}

/**
 * 查询公告占位数据。
 * 公告模块仍使用设计静态数据，不请求 GET /workbench/announcements。
 */
export async function getWorkbenchAnnouncementsApi(
  query: WorkbenchPageQuery = {},
): Promise<WorkbenchPage<WorkbenchAnnouncement>> {
  return paginateAnnouncements(query);
}
