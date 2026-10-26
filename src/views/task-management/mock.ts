import type { TaskStatistics } from "@/api/task";

/** 项目分类，仅用于任务管理设计阶段的项目列表展示。 */
export type TaskProjectType =
  | "image"
  | "pointCloud"
  | "text"
  | "llm"
  | "audioVideo"
  | "dataCollection";

/** 项目状态按设计稿文案建模；待开始不并入统计卡片中的进行中数量。 */
export type TaskProjectStatus =
  | "inProgress"
  | "completed"
  | "exception"
  | "pending";

/** 单条项目列表 mock，字段与页面展示语义一致。 */
export interface TaskManagementProject {
  batchNo: string;
  deadline: string;
  description: string;
  id: string;
  projectName: string;
  sampleCount: number;
  status: TaskProjectStatus;
  type: TaskProjectType;
}

/** 设计稿中的静态项目样本；接入接口时由业务 API 返回数据替换。 */
export const taskManagementProjects: TaskManagementProject[] = [
  {
    id: "task-project-001",
    batchNo: "BATCH-20261001-001",
    projectName: "医学影像项目",
    type: "image",
    status: "inProgress",
    sampleCount: 1200,
    description: "医学影像目标检测任务",
    deadline: "2026-10-08",
  },
  {
    id: "task-project-002",
    batchNo: "BATCH-20261002-002",
    projectName: "城市点云项目",
    type: "pointCloud",
    status: "inProgress",
    sampleCount: 860,
    description: "城市道路三维点云标注",
    deadline: "2026-10-12",
  },
  {
    id: "task-project-003",
    batchNo: "BATCH-20260920-003",
    projectName: "客服文本项目",
    type: "text",
    status: "exception",
    sampleCount: 2400,
    description: "客服对话文本处理任务",
    deadline: "2026-09-28",
  },
  {
    id: "task-project-004",
    batchNo: "BATCH-20260910-004",
    projectName: "大模型评测项目",
    type: "llm",
    status: "completed",
    sampleCount: 520,
    description: "大模型回答质量评测",
    deadline: "2026-09-18",
  },
  {
    id: "task-project-005",
    batchNo: "BATCH-20260912-005",
    projectName: "语音采集项目",
    type: "audioVideo",
    status: "completed",
    sampleCount: 760,
    description: "多场景语音采集与校验",
    deadline: "2026-09-20",
  },
  {
    id: "task-project-006",
    batchNo: "BATCH-20260913-006",
    projectName: "图片采集项目",
    type: "dataCollection",
    status: "completed",
    sampleCount: 430,
    description: "图片数据采集任务",
    deadline: "2026-09-21",
  },
  {
    id: "task-project-007",
    batchNo: "BATCH-20261010-007",
    projectName: "智能问答项目",
    type: "llm",
    status: "pending",
    sampleCount: 680,
    description: "智能问答数据准备任务",
    deadline: "2026-10-22",
  },
];

/** 截图统计与状态卡片展示值保持一致，不从列表 mock 推导。 */
export const taskManagementStatistics = [
  { key: "all", value: 7 },
  { key: "inProgress", value: 2 },
  { key: "completed", value: 3 },
  { key: "exception", value: 1 },
] as const;

/** 项目任务页三块统计面板的数据形状，与 /task/statistics 响应模型一致。 */
export type TaskProjectOverviewMock = TaskStatistics;

/**
 * 按项目 ID 提供任务统计 mock（任务管理设计入口直传共享组件）。
 * 任务列表不再按项目维护：列表接口就绪前，两个入口共用共享组件内置的设计 mock 列表。
 */
export const taskProjectOverviewMocks: Record<string, TaskProjectOverviewMock> =
  {
    "task-project-001": {
      sampleStatistics: {
        pendingCount: 2,
        inProgressCount: 2,
        completedCount: 2,
      },
      dataStatistics: {
        totalCount: 2140,
        completedCount: 640,
        pendingCount: 240,
        annotatingCount: 940,
        reviewingCount: 320,
        unfinishedCount: 1500,
      },
      dailyProduction: [
        { date: "10-16", completedCount: 520 },
        { date: "10-17", completedCount: 700 },
        { date: "10-18", completedCount: 770 },
        { date: "10-19", completedCount: 650 },
        { date: "10-20", completedCount: 730 },
        { date: "10-21", completedCount: 450 },
        { date: "10-22", completedCount: 570 },
      ],
    },
    "task-project-002": {
      sampleStatistics: {
        pendingCount: 1,
        inProgressCount: 3,
        completedCount: 2,
      },
      dataStatistics: {
        totalCount: 1070,
        completedCount: 330,
        pendingCount: 180,
        annotatingCount: 530,
        reviewingCount: 170,
        unfinishedCount: 740,
      },
      dailyProduction: [
        { date: "10-16", completedCount: 310 },
        { date: "10-17", completedCount: 440 },
        { date: "10-18", completedCount: 490 },
        { date: "10-19", completedCount: 390 },
        { date: "10-20", completedCount: 460 },
        { date: "10-21", completedCount: 280 },
        { date: "10-22", completedCount: 350 },
      ],
    },
    "task-project-003": {
      sampleStatistics: {
        pendingCount: 3,
        inProgressCount: 1,
        completedCount: 2,
      },
      dataStatistics: {
        totalCount: 1350,
        completedCount: 210,
        pendingCount: 540,
        annotatingCount: 420,
        reviewingCount: 180,
        unfinishedCount: 1140,
      },
      dailyProduction: [
        { date: "10-16", completedCount: 190 },
        { date: "10-17", completedCount: 280 },
        { date: "10-18", completedCount: 320 },
        { date: "10-19", completedCount: 250 },
        { date: "10-20", completedCount: 300 },
        { date: "10-21", completedCount: 170 },
        { date: "10-22", completedCount: 230 },
      ],
    },
  };
