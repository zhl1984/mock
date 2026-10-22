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

/** 设计分支公告。置顶、正文和发布日期按原设计稿，页面只展示日期。 */
export interface WorkbenchAnnouncement {
  id: string;
  pinned: boolean;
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

/** 文档约定的默认页码。 */
export const WORKBENCH_DEFAULT_PAGE_NO = 1;

/** 文档约定的默认每页条数，合法范围 1～100。 */
export const WORKBENCH_DEFAULT_PAGE_SIZE = 10;

/**
 * 设计分支概览。
 * 顺序与工作台卡片从左到右一致，数值对应可参与项目到今日已审核样本。
 */
const STATIC_WORKBENCH_OVERVIEW: WorkbenchOverview = {
  projectCount: 6,
  taskCount: 22,
  annotationCount: 486,
  qualityCount: 124,
  todayAnnotationCount: 48,
  todayQualityCount: 20,
};

/**
 * 设计分支公告。
 * 顺序即轮播顺序，第一条与公告条设计稿文案一致。
 */
const STATIC_WORKBENCH_ANNOUNCEMENTS: WorkbenchAnnouncement[] = [
  {
    id: "notice-spec-updated",
    pinned: true,
    content: "医学影像项目标注规范已更新，请开始任务前及时查看",
    publishedAt: "2026-09-22",
  },
  {
    id: "notice-quality-deadline",
    pinned: false,
    content: "审核任务请于今日 18:00 前提交，超时样本将退回待领取",
    publishedAt: "2026-09-21",
  },
  {
    id: "notice-ct-rule",
    pinned: true,
    content: "胸部 CT 项目新增标注说明，请按最新规则处理结节",
    publishedAt: "2026-09-18",
  },
  {
    id: "notice-samples-ready",
    pinned: false,
    content: "可领取标注样本已补充，请在任务列表中及时领取",
    publishedAt: "2026-09-16",
  },
  {
    id: "notice-maintenance",
    pinned: false,
    content: "系统将于本周日 02:00–04:00 维护，请提前保存进行中的样本",
    publishedAt: "2026-09-12",
  },
];

/**
 * 设计分支待办。
 * 先 1 条质检，再 3 条标注；全部页签沿用这个顺序。
 */
const STATIC_WORKBENCH_TASKS: WorkbenchTask[] = [
  {
    taskId: 1002,
    taskType: "QUALITY",
    taskName: "医学影像审核任务 · 第 02 批",
    status: "IN_PROGRESS",
    assigneeId: 2001,
    sampleTotal: 90,
    processedCount: 36,
    startAt: "2026-09-23T00:00:00.000",
    endAt: "2026-10-20T00:00:00.000",
    projectName: "医学影像项目",
  },
  {
    taskId: 1003,
    taskType: "ANNOTATION",
    taskName: "客服文本标注任务 · 第 01 批",
    status: "IN_PROGRESS",
    assigneeId: 2001,
    sampleTotal: 80,
    processedCount: 18,
    startAt: "2026-09-23T00:00:00.000",
    endAt: "2026-10-18T00:00:00.000",
    projectName: "客服文本项目",
  },
  {
    taskId: 1004,
    taskType: "ANNOTATION",
    taskName: "城市点云标注任务 · 第 03 批",
    status: "IN_PROGRESS",
    assigneeId: 2001,
    sampleTotal: 100,
    processedCount: 45,
    startAt: "2026-09-23T00:00:00.000",
    endAt: "2026-10-16T00:00:00.000",
    projectName: "城市点云项目",
  },
  {
    taskId: 1005,
    taskType: "ANNOTATION",
    taskName: "医学影像标注任务 · 第 04 批",
    status: "IN_PROGRESS",
    assigneeId: 2001,
    sampleTotal: 120,
    processedCount: 84,
    startAt: "2026-09-23T00:00:00.000",
    endAt: "2026-10-08T00:00:00.000",
    projectName: "医学影像项目",
  },
];

/**
 * 设计分支可参与项目。
 * 前 4 条为标注职责，后 4 条为质检职责，同一项目不兼任两类。
 */
const STATIC_WORKBENCH_PROJECTS: WorkbenchProject[] = [
  {
    projectCode: "PJ202609220001",
    projectName: "医学影像项目",
    projectDesc: null,
    projectTypeCategory: "IMAGE",
    projectStatus: "RUNNING",
    taskType: "ANNOTATION",
    deadline: "2026-10-08",
    taskCount: 6,
    sampleCount: 120,
    progressPercent: 64,
  },
  {
    projectCode: "PJ202609220003",
    projectName: "客服文本项目",
    projectDesc: null,
    projectTypeCategory: "TEXT",
    projectStatus: "RUNNING",
    taskType: "ANNOTATION",
    deadline: "2026-10-15",
    taskCount: 5,
    sampleCount: 96,
    progressPercent: 31,
  },
  {
    projectCode: "PJ202609240006",
    projectName: "卫星遥感项目",
    projectDesc: null,
    projectTypeCategory: "IMAGE",
    projectStatus: "RUNNING",
    taskType: "ANNOTATION",
    deadline: "2026-10-21",
    taskCount: 3,
    sampleCount: 44,
    progressPercent: 36,
  },
  {
    projectCode: "PJ202609250007",
    projectName: "语音转写项目",
    projectDesc: null,
    projectTypeCategory: "AUDIO",
    projectStatus: "RUNNING",
    taskType: "ANNOTATION",
    deadline: "2026-10-24",
    taskCount: 3,
    sampleCount: 46,
    progressPercent: 27,
  },
  {
    projectCode: "PJ202609260011",
    projectName: "胸部 CT 审核项目",
    projectDesc: null,
    projectTypeCategory: "IMAGE",
    projectStatus: "RUNNING",
    taskType: "QUALITY",
    deadline: "2026-10-12",
    taskCount: 4,
    sampleCount: 80,
    progressPercent: 52,
  },
  {
    projectCode: "PJ202609260018",
    projectName: "道路点云审核项目",
    projectDesc: null,
    projectTypeCategory: "POINT_CLOUD",
    projectStatus: "RUNNING",
    taskType: "QUALITY",
    deadline: "2026-10-19",
    taskCount: 2,
    sampleCount: 36,
    progressPercent: 41,
  },
  {
    projectCode: "PJ202609270004",
    projectName: "客服对话审核项目",
    projectDesc: null,
    projectTypeCategory: "TEXT",
    projectStatus: "RUNNING",
    taskType: "QUALITY",
    deadline: "2026-10-22",
    taskCount: 3,
    sampleCount: 58,
    progressPercent: 22,
  },
  {
    projectCode: "PJ202609280015",
    projectName: "产线视频审核项目",
    projectDesc: null,
    projectTypeCategory: "VIDEO",
    projectStatus: "RUNNING",
    taskType: "QUALITY",
    deadline: "2026-10-28",
    taskCount: 4,
    sampleCount: 72,
    progressPercent: 18,
  },
];

/** 复制概览，避免页面改到模块内的静态原件。 */
function cloneOverview(overview: WorkbenchOverview): WorkbenchOverview {
  return { ...overview };
}

/** 校验分页参数。省略时用默认值，0 或超出 1～100 的页大小直接拒绝。 */
function resolvePage(query: WorkbenchPageQuery): {
  pageNo: number;
  pageSize: number;
} {
  const pageNo = query.pageNo ?? WORKBENCH_DEFAULT_PAGE_NO;
  const pageSize = query.pageSize ?? WORKBENCH_DEFAULT_PAGE_SIZE;
  // 非法值不静默改成第 1 页，与后端拒绝策略一致。
  if (
    !Number.isInteger(pageNo) ||
    pageNo < 1 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100
  ) {
    throw new Error("工作台分页参数无效");
  }
  return { pageNo, pageSize };
}

/** 按页切片并复制条目，总数是筛选后的全量。 */
function paginate<T extends object>(
  items: T[],
  query: WorkbenchPageQuery,
): WorkbenchPage<T> {
  const { pageNo, pageSize } = resolvePage(query);
  const start = (pageNo - 1) * pageSize;
  return {
    pageNo,
    pageSize,
    total: items.length,
    list: items.slice(start, start + pageSize).map((item) => ({ ...item })),
  };
}

/** 去掉首尾空白。空白 keyword 视为未传。 */
function normalizeKeyword(keyword: string | undefined): string | undefined {
  const trimmed = keyword?.trim();
  return trimmed ? trimmed : undefined;
}

/** 项目名称或编码包含匹配，大小写不敏感，百分号和下划线按普通字符。 */
function matchesProjectKeyword(
  project: WorkbenchProject,
  keyword: string | undefined,
): boolean {
  if (!keyword) return true;
  const normalized = keyword.toLowerCase();
  return (
    project.projectName.toLowerCase().includes(normalized) ||
    project.projectCode.toLowerCase().includes(normalized)
  );
}

/**
 * 查询我的工作概览。
 * 对应 GET /workbench/overview。
 * 当前返回设计 mock，不请求网络。
 */
export async function getWorkbenchOverviewApi(): Promise<WorkbenchOverview> {
  return cloneOverview(STATIC_WORKBENCH_OVERVIEW);
}

/**
 * 查询我的标注与质检待办。
 * 对应 GET /workbench/tasks。
 * taskType 省略表示全部；当前从设计 mock 分页。
 */
export async function getWorkbenchTasksApi(
  query: WorkbenchTaskQuery = {},
): Promise<WorkbenchPage<WorkbenchTask>> {
  const matched = query.taskType
    ? STATIC_WORKBENCH_TASKS.filter((item) => item.taskType === query.taskType)
    : STATIC_WORKBENCH_TASKS;
  return paginate(matched, query);
}

/**
 * 查询本人可参与的进行中项目。
 * 对应 GET /workbench/projects。
 * counts 只受 keyword 影响；当前从设计 mock 分页。
 */
export async function getWorkbenchProjectsApi(
  query: WorkbenchProjectQuery = {},
): Promise<WorkbenchProjectPage> {
  const keyword = normalizeKeyword(query.keyword);
  const matched = STATIC_WORKBENCH_PROJECTS.filter((item) =>
    matchesProjectKeyword(item, keyword),
  );
  const counts: WorkbenchProjectCounts = {
    all: matched.length,
    annotation: matched.filter((item) => item.taskType === "ANNOTATION").length,
    quality: matched.filter((item) => item.taskType === "QUALITY").length,
  };
  // 类型筛选只影响当前页和 total，不改同一 keyword 下的分组计数。
  const typed = query.taskType
    ? matched.filter((item) => item.taskType === query.taskType)
    : matched;
  return { ...paginate(typed, query), counts };
}

/**
 * 查询公告占位数据。
 * 对应 GET /workbench/announcements。
 * 当前按设计 mock 的固定顺序分页，不随机生成。
 */
export async function getWorkbenchAnnouncementsApi(
  query: WorkbenchPageQuery = {},
): Promise<WorkbenchPage<WorkbenchAnnouncement>> {
  return paginate(STATIC_WORKBENCH_ANNOUNCEMENTS, query);
}
