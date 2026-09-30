export type WorkbenchTaskKind = "annotation" | "review";
export type WorkbenchProjectTone = "blue" | "purple";

export type WorkbenchCurrentTask = {
  id: string;
  projectName: string;
  taskName: string;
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
  kinds: WorkbenchTaskKind[];
  annotationAvailable: number;
  reviewAvailable: number;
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
    projectName: "医学影像项目",
    taskName: "医学影像标注任务 · 第 04 批",
    progress: 70,
    progressTone: "blue",
    quantityText: "已完成 84 / 120",
    deadlineText: "2026年10月08日截止",
    actionText: "继续标注",
  },
  {
    id: "current-review",
    projectName: "城市点云项目",
    taskName: "城市点云质检任务 · 第 02 批",
    progress: 53,
    progressTone: "purple",
    quantityText: "已完成 32 / 60",
    deadlineText: "2026年10月12日截止",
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
    kinds: ["annotation", "review"],
    annotationAvailable: 120,
    reviewAvailable: 36,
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
    kinds: ["annotation", "review"],
    annotationAvailable: 180,
    reviewAvailable: 60,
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
    kinds: ["annotation"],
    annotationAvailable: 96,
    reviewAvailable: 0,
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
    kinds: ["review"],
    annotationAvailable: 0,
    reviewAvailable: 28,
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
    kinds: ["annotation"],
    annotationAvailable: 44,
    reviewAvailable: 0,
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
    kinds: ["annotation"],
    annotationAvailable: 46,
    reviewAvailable: 0,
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

export function createWorkbenchProjects(): WorkbenchProject[] {
  return WORKBENCH_PROJECTS.map((project) => ({
    ...project,
    kinds: [...project.kinds],
  }));
}
