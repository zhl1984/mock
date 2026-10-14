export type WorkbenchTaskKind = "annotation" | "review";
export type WorkbenchProjectTone = "blue" | "purple";

// 今日产出是独立演示数据，保留原合计 68，不用跨日任务进度推算。
export const WORKBENCH_OVERVIEW = {
  availableAnnotationSamples: 486,
  availableReviewSamples: 124,
  annotatedToday: 48,
  reviewedToday: 20,
};

export type WorkbenchCurrentTask = {
  id: string;
  kind: WorkbenchTaskKind;
  projectName: string;
  taskName: string;
  deadline: string;
  progress: number;
  progressTone: WorkbenchProjectTone;
  quantityText: string;
  deadlineText: string;
  actionText: string;
};

export type WorkbenchProject = {
  id: string;
  code: string;
  name: string;
  description: string;
  type: string;
  tone: WorkbenchProjectTone;
  deadline: string;
  // 当前用户在同一项目中只展示一种可领取任务，任务数与样本数独立统计。
  kind: WorkbenchTaskKind;
  availableTaskCount: number;
  availableSampleCount: number;
  progress: number;
};

export type WorkbenchNotice = {
  id: string;
  title: string;
  time: string;
  tone: "warning" | "info";
};

export type WorkbenchAnnouncement = {
  id: string;
  title: string;
  category: string;
  publishedAt: string;
  pinned?: boolean;
};

export const WORKBENCH_CURRENT_TASKS: WorkbenchCurrentTask[] = [
  {
    id: "current-annotation",
    kind: "annotation",
    projectName: "医学影像项目",
    taskName: "医学影像标注任务 · 第 04 批",
    deadline: "2026-10-08",
    progress: 70,
    progressTone: "blue",
    quantityText: "已完成 84 / 120",
    deadlineText: "2026年10月08日截止",
    actionText: "继续标注",
  },
  {
    id: "current-review",
    kind: "review",
    projectName: "城市点云项目",
    taskName: "城市点云质检任务 · 第 02 批",
    deadline: "2026-10-12",
    progress: 53,
    progressTone: "purple",
    quantityText: "已完成 32 / 60",
    deadlineText: "2026年10月12日截止",
    actionText: "继续质检",
  },
  {
    id: "current-annotation-point-cloud",
    kind: "annotation",
    projectName: "城市点云项目",
    taskName: "城市点云标注任务 · 第 03 批",
    deadline: "2026-10-16",
    progress: 45,
    progressTone: "purple",
    quantityText: "已完成 45 / 100",
    deadlineText: "2026年10月16日截止",
    actionText: "继续标注",
  },
  {
    id: "current-annotation-text",
    kind: "annotation",
    projectName: "客服文本项目",
    taskName: "客服文本标注任务 · 第 01 批",
    deadline: "2026-10-18",
    progress: 23,
    progressTone: "blue",
    quantityText: "已完成 18 / 80",
    deadlineText: "2026年10月18日截止",
    actionText: "继续标注",
  },
  {
    id: "current-review-video",
    kind: "review",
    projectName: "视频分析项目",
    taskName: "视频分析质检任务 · 第 01 批",
    deadline: "2026-10-20",
    progress: 35,
    progressTone: "purple",
    quantityText: "已完成 28 / 80",
    deadlineText: "2026年10月20日截止",
    actionText: "继续质检",
  },
  {
    id: "current-review-satellite",
    kind: "review",
    projectName: "卫星遥感项目",
    taskName: "卫星遥感质检任务 · 第 01 批",
    deadline: "2026-10-21",
    progress: 30,
    progressTone: "blue",
    quantityText: "已完成 12 / 40",
    deadlineText: "2026年10月21日截止",
    actionText: "继续质检",
  },
];

export const WORKBENCH_PROJECTS: WorkbenchProject[] = [
  {
    id: "project-medical",
    code: "PJ202609220001",
    name: "医学影像项目",
    description: "医学影像目标检测任务",
    type: "图像",
    tone: "blue",
    deadline: "2026-10-08",
    kind: "annotation",
    availableTaskCount: 6,
    availableSampleCount: 120,
    progress: 64,
  },
  {
    id: "project-point-cloud",
    code: "PJ202609220002",
    name: "城市点云项目",
    description: "城市道路三维点云标注",
    type: "点云",
    tone: "purple",
    deadline: "2026-10-12",
    kind: "review",
    availableTaskCount: 3,
    availableSampleCount: 60,
    progress: 48,
  },
  {
    id: "project-text",
    code: "PJ202609220003",
    name: "客服文本项目",
    description: "客服对话文本处理任务",
    type: "文本",
    tone: "blue",
    deadline: "2026-10-15",
    kind: "annotation",
    availableTaskCount: 5,
    availableSampleCount: 96,
    progress: 31,
  },
  {
    id: "project-video",
    code: "PJ202609230005",
    name: "视频分析项目",
    description: "视频内容识别与切分任务",
    type: "音视频",
    tone: "purple",
    deadline: "2026-10-18",
    kind: "review",
    availableTaskCount: 2,
    availableSampleCount: 28,
    progress: 22,
  },
  {
    id: "project-satellite",
    code: "PJ202609240006",
    name: "卫星遥感项目",
    description: "卫星影像地物分类标注任务",
    type: "图像",
    tone: "blue",
    deadline: "2026-10-21",
    kind: "annotation",
    availableTaskCount: 3,
    availableSampleCount: 44,
    progress: 36,
  },
  {
    id: "project-speech",
    code: "PJ202609250007",
    name: "语音转写项目",
    description: "多语种语音转写与纠错任务",
    type: "音频",
    tone: "purple",
    deadline: "2026-10-24",
    kind: "annotation",
    availableTaskCount: 3,
    availableSampleCount: 46,
    progress: 27,
  },
];

export const WORKBENCH_NOTICES: WorkbenchNotice[] = [
  {
    id: "notice-deadline",
    title: "医学影像项目将在今天 18:00 截止",
    time: "10 分钟前",
    tone: "warning",
  },
  {
    id: "notice-review",
    title: "城市点云项目新增 60 个质检样本",
    time: "1 小时前",
    tone: "info",
  },
];

export const WORKBENCH_ANNOUNCEMENTS: WorkbenchAnnouncement[] = [
  {
    id: "announcement-quality-standard",
    title: "医学影像项目标注规范已更新，请开始任务前及时查看",
    category: "规范更新",
    publishedAt: "2026-09-24",
    pinned: true,
  },
  {
    id: "announcement-maintenance",
    title: "标注工具将于本周六 02:00—04:00 进行例行维护",
    category: "系统通知",
    publishedAt: "2026-09-23",
  },
  {
    id: "announcement-review",
    title: "城市点云项目新增质检批次，符合权限的操作员可领取",
    category: "任务公告",
    publishedAt: "2026-09-22",
  },
];

/** 每次进入页面复制项目记录，避免会话状态修改原始演示数据。 */
export function createWorkbenchProjects(): WorkbenchProject[] {
  return WORKBENCH_PROJECTS.map((project) => ({ ...project }));
}
