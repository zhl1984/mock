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
