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
