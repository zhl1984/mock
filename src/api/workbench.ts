/** 工作概览指标编码。页面按编码翻译，静态数据不写展示文案。 */
export type WorkbenchOverviewMetricKey =
  | "joinableProjects"
  | "claimableTasks"
  | "claimableAnnotationSamples"
  | "claimableQualitySamples"
  | "annotatedToday"
  | "qualityCheckedToday";

/** 单项数量。value 为原始计数，页面不做单位换算。 */
export interface WorkbenchOverviewMetric {
  key: WorkbenchOverviewMetricKey;
  value: number;
}

/** 我的工作概览。只包含当前用户可参与、可领取和今日已处理的数量。 */
export interface WorkbenchOverview {
  metrics: WorkbenchOverviewMetric[];
}

/**
 * 设计分支静态概览。
 * 顺序与工作台卡片从左到右一致，接口接入后由服务端决定顺序。
 */
const STATIC_WORKBENCH_OVERVIEW: WorkbenchOverview = {
  metrics: [
    { key: "joinableProjects", value: 6 },
    { key: "claimableTasks", value: 22 },
    { key: "claimableAnnotationSamples", value: 486 },
    { key: "claimableQualitySamples", value: 124 },
    { key: "annotatedToday", value: 48 },
    { key: "qualityCheckedToday", value: 20 },
  ],
};

/** 复制指标，避免页面改到模块内的静态原件。 */
function cloneOverview(overview: WorkbenchOverview): WorkbenchOverview {
  return {
    metrics: overview.metrics.map((item) => ({ ...item })),
  };
}

/**
 * 查询我的工作概览。
 * 当前不请求后端，固定返回设计静态数据；接口就绪后只替换本函数实现。
 * 返回指标编码和数量，不含展示文案。
 */
export function getWorkbenchOverviewApi(): Promise<WorkbenchOverview> {
  return Promise.resolve(cloneOverview(STATIC_WORKBENCH_OVERVIEW));
}

/** 单条公告。pinned 为真时页面使用置顶标签，正文按返回原文展示。 */
export interface WorkbenchAnnouncement {
  id: string;
  pinned: boolean;
  content: string;
}

/**
 * 设计分支静态公告。
 * 顺序即轮播顺序，第一条与公告条设计稿文案一致。
 */
const STATIC_WORKBENCH_ANNOUNCEMENTS: WorkbenchAnnouncement[] = [
  {
    id: "notice-spec-updated",
    pinned: true,
    content: "医学影像项目标注规范已更新，请开始任务前及时查看",
  },
  {
    id: "notice-quality-deadline",
    pinned: false,
    content: "质检任务请于今日 18:00 前提交，超时样本将退回待领取",
  },
  {
    id: "notice-ct-rule",
    pinned: true,
    content: "胸部 CT 项目新增标注说明，请按最新规则处理结节",
  },
  {
    id: "notice-samples-ready",
    pinned: false,
    content: "可领取标注样本已补充，请在任务列表中及时领取",
  },
  {
    id: "notice-maintenance",
    pinned: false,
    content: "系统将于本周日 02:00–04:00 维护，请提前保存进行中的样本",
  },
];

/** 复制公告，避免页面改到模块内的静态原件。 */
function cloneAnnouncements(
  items: WorkbenchAnnouncement[],
): WorkbenchAnnouncement[] {
  return items.map((item) => ({ ...item }));
}

/**
 * 查询工作台公告。
 * 当前不请求后端，固定返回 5 条设计静态数据；接口就绪后只替换本函数实现。
 * 返回 id、是否置顶和正文。
 */
export function getWorkbenchAnnouncementsApi(): Promise<
  WorkbenchAnnouncement[]
> {
  return Promise.resolve(cloneAnnouncements(STATIC_WORKBENCH_ANNOUNCEMENTS));
}

/** 待办类型。页面按类型选择行样式和按钮文案。 */
export type WorkbenchTodoKind = "annotation" | "quality" | "rework";

/** 待标注、待质检。deadline 使用 YYYY-MM-DD，进度用原始计数。 */
export interface WorkbenchTodoProgress {
  kind: "annotation" | "quality";
  id: string;
  title: string;
  projectName: string;
  deadline: string;
  completed: number;
  total: number;
}

/** 待返修。returnedAgo 是已经写好的相对时间，静态阶段不再换算。 */
export interface WorkbenchTodoRework {
  kind: "rework";
  id: string;
  title: string;
  projectName: string;
  sampleCode: string;
  returnedBy: string;
  returnedAgo: string;
}

export type WorkbenchTodo = WorkbenchTodoProgress | WorkbenchTodoRework;

/**
 * 设计分支静态待办。
 * 待返修排在最前，全部页签直接沿用这个顺序。
 */
const STATIC_WORKBENCH_TODOS: WorkbenchTodo[] = [
  {
    kind: "rework",
    id: "todo-rework-image",
    title: "影像目标检测任务",
    projectName: "医学影像项目",
    sampleCode: "IMG-20260924-0018",
    returnedBy: "张莉",
    returnedAgo: "12 分钟前",
  },
  {
    kind: "rework",
    id: "todo-rework-road",
    title: "道路点云标注任务",
    projectName: "城市点云项目",
    sampleCode: "PC-20260924-0086",
    returnedBy: "李明",
    returnedAgo: "38 分钟前",
  },
  {
    kind: "rework",
    id: "todo-rework-dialog",
    title: "多轮对话标注任务",
    projectName: "客服文本项目",
    sampleCode: "TXT-20260924-0126",
    returnedBy: "王芳",
    returnedAgo: "1 小时前",
  },
  {
    kind: "quality",
    id: "todo-quality-image",
    title: "医学影像质检任务 · 第 02 批",
    projectName: "医学影像项目",
    deadline: "2026-10-20",
    completed: 36,
    total: 90,
  },
  {
    kind: "annotation",
    id: "todo-annotation-text",
    title: "客服文本标注任务 · 第 01 批",
    projectName: "客服文本项目",
    deadline: "2026-10-18",
    completed: 18,
    total: 80,
  },
  {
    kind: "annotation",
    id: "todo-annotation-cloud",
    title: "城市点云标注任务 · 第 03 批",
    projectName: "城市点云项目",
    deadline: "2026-10-16",
    completed: 45,
    total: 100,
  },
  {
    kind: "annotation",
    id: "todo-annotation-image",
    title: "医学影像标注任务 · 第 04 批",
    projectName: "医学影像项目",
    deadline: "2026-10-08",
    completed: 84,
    total: 120,
  },
];

/** 复制待办，避免页面改到模块内的静态原件。 */
function cloneTodos(items: WorkbenchTodo[]): WorkbenchTodo[] {
  return items.map((item) => ({ ...item }));
}

/**
 * 查询我的待办。
 * 当前不请求后端，固定返回设计静态数据；接口就绪后只替换本函数实现。
 * 返回类型、标题、项目，以及进度或退回信息。
 */
export function getWorkbenchTodosApi(): Promise<WorkbenchTodo[]> {
  return Promise.resolve(cloneTodos(STATIC_WORKBENCH_TODOS));
}

/** 可领取项目的数据类型。页面按编码翻译标签。 */
export type WorkbenchClaimModality =
  | "image"
  | "text"
  | "audio"
  | "pointCloud"
  | "video";

/** 某一类可领取数量。任务数和样本数分开计数。 */
export interface WorkbenchClaimCounts {
  taskCount: number;
  sampleCount: number;
}

/**
 * 可领取项目。
 * annotation、quality 至少有一项；没有该类任务时为 null。
 * progress 为 0 到 100 的整数。
 */
export interface WorkbenchClaimProject {
  id: string;
  name: string;
  modality: WorkbenchClaimModality;
  deadline: string;
  progress: number;
  annotation: WorkbenchClaimCounts | null;
  quality: WorkbenchClaimCounts | null;
}

/**
 * 设计分支静态可领取项目。
 * 前 4 条只有标注任务，后 4 条只有质检任务。
 */
const STATIC_WORKBENCH_CLAIM_PROJECTS: WorkbenchClaimProject[] = [
  {
    id: "PJ202609220001",
    name: "医学影像项目",
    modality: "image",
    deadline: "2026-10-08",
    progress: 64,
    annotation: { taskCount: 6, sampleCount: 120 },
    quality: null,
  },
  {
    id: "PJ202609220003",
    name: "客服文本项目",
    modality: "text",
    deadline: "2026-10-15",
    progress: 31,
    annotation: { taskCount: 5, sampleCount: 96 },
    quality: null,
  },
  {
    id: "PJ202609240006",
    name: "卫星遥感项目",
    modality: "image",
    deadline: "2026-10-21",
    progress: 36,
    annotation: { taskCount: 3, sampleCount: 44 },
    quality: null,
  },
  {
    id: "PJ202609250007",
    name: "语音转写项目",
    modality: "audio",
    deadline: "2026-10-24",
    progress: 27,
    annotation: { taskCount: 3, sampleCount: 46 },
    quality: null,
  },
  {
    id: "PJ202609260011",
    name: "胸部 CT 质检项目",
    modality: "image",
    deadline: "2026-10-12",
    progress: 52,
    annotation: null,
    quality: { taskCount: 4, sampleCount: 80 },
  },
  {
    id: "PJ202609260018",
    name: "道路点云质检项目",
    modality: "pointCloud",
    deadline: "2026-10-19",
    progress: 41,
    annotation: null,
    quality: { taskCount: 2, sampleCount: 36 },
  },
  {
    id: "PJ202609270004",
    name: "客服对话质检项目",
    modality: "text",
    deadline: "2026-10-22",
    progress: 22,
    annotation: null,
    quality: { taskCount: 3, sampleCount: 58 },
  },
  {
    id: "PJ202609280015",
    name: "产线视频质检项目",
    modality: "video",
    deadline: "2026-10-28",
    progress: 18,
    annotation: null,
    quality: { taskCount: 4, sampleCount: 72 },
  },
];

/** 复制可领取项目，避免页面改到模块内的静态原件。 */
function cloneClaimProjects(
  items: WorkbenchClaimProject[],
): WorkbenchClaimProject[] {
  return items.map((item) => ({
    ...item,
    annotation: item.annotation ? { ...item.annotation } : null,
    quality: item.quality ? { ...item.quality } : null,
  }));
}

/**
 * 查询可领取项目。
 * 当前不请求后端，固定返回 4 条标注项目和 4 条质检项目。
 * 返回项目标识、名称、数据类型、截止日期、进度和分类数量。
 */
export function getWorkbenchClaimableProjectsApi(): Promise<
  WorkbenchClaimProject[]
> {
  return Promise.resolve(cloneClaimProjects(STATIC_WORKBENCH_CLAIM_PROJECTS));
}
