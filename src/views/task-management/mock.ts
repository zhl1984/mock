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

/** 项目任务行使用的展示状态和作业类型。 */
export type TaskWorkStatus = "completed" | "inProgress" | "pending";
export type TaskWorkType = "annotation" | "review";

/** 项目任务页表格行，不含后端协议字段。 */
export interface TaskWorkItem {
  id: string;
  name: string;
  type: TaskWorkType;
  status: TaskWorkStatus;
  sampleCount: number;
  submittedCount: number;
}

/** 项目任务页三块统计和日趋势图表数据。 */
export interface TaskProjectOverviewMock {
  statusCounts: Record<TaskWorkStatus, number>;
  dataCounts: {
    completed: number;
    pending: number;
    annotating: number;
    reviewing: number;
    unfinished: number;
    total: number;
  };
  dailyProduction: Array<{ date: string; value: number }>;
  tasks: TaskWorkItem[];
}

/** 截图示例的六条项目任务与统计，分别按项目 ID 提供。 */
export const taskProjectOverviewMocks: Record<string, TaskProjectOverviewMock> =
  {
    "task-project-001": {
      statusCounts: { pending: 2, inProgress: 2, completed: 2 },
      dataCounts: {
        completed: 640,
        pending: 240,
        annotating: 940,
        reviewing: 320,
        unfinished: 1500,
        total: 2140,
      },
      dailyProduction: [
        { date: "10-16", value: 520 },
        { date: "10-17", value: 700 },
        { date: "10-18", value: 770 },
        { date: "10-19", value: 650 },
        { date: "10-20", value: 730 },
        { date: "10-21", value: 450 },
        { date: "10-22", value: 570 },
      ],
      tasks: [
        {
          id: "work-001",
          name: "医学影像标注任务",
          type: "annotation",
          status: "completed",
          sampleCount: 1200,
          submittedCount: 1200,
        },
        {
          id: "work-002",
          name: "医学影像审核任务",
          type: "review",
          status: "inProgress",
          sampleCount: 1200,
          submittedCount: 640,
        },
        {
          id: "work-003",
          name: "医学影像标注任务二",
          type: "annotation",
          status: "inProgress",
          sampleCount: 800,
          submittedCount: 360,
        },
        {
          id: "work-004",
          name: "历史影像审核任务",
          type: "review",
          status: "pending",
          sampleCount: 800,
          submittedCount: 0,
        },
        {
          id: "work-005",
          name: "待领取影像标注任务",
          type: "annotation",
          status: "pending",
          sampleCount: 500,
          submittedCount: 0,
        },
        {
          id: "work-006",
          name: "已完成影像审核任务",
          type: "review",
          status: "completed",
          sampleCount: 500,
          submittedCount: 500,
        },
      ],
    },
    "task-project-002": {
      statusCounts: { pending: 1, inProgress: 3, completed: 2 },
      dataCounts: {
        completed: 330,
        pending: 180,
        annotating: 530,
        reviewing: 170,
        unfinished: 740,
        total: 1070,
      },
      dailyProduction: [
        { date: "10-16", value: 310 },
        { date: "10-17", value: 440 },
        { date: "10-18", value: 490 },
        { date: "10-19", value: 390 },
        { date: "10-20", value: 460 },
        { date: "10-21", value: 280 },
        { date: "10-22", value: 350 },
      ],
      tasks: [
        {
          id: "point-work-001",
          name: "城市道路点云标注任务",
          type: "annotation",
          status: "inProgress",
          sampleCount: 460,
          submittedCount: 280,
        },
        {
          id: "point-work-002",
          name: "城市道路点云审核任务",
          type: "review",
          status: "inProgress",
          sampleCount: 400,
          submittedCount: 170,
        },
        {
          id: "point-work-003",
          name: "路口点云补充标注",
          type: "annotation",
          status: "completed",
          sampleCount: 300,
          submittedCount: 300,
        },
        {
          id: "point-work-004",
          name: "道路设施复核任务",
          type: "review",
          status: "pending",
          sampleCount: 180,
          submittedCount: 0,
        },
        {
          id: "point-work-005",
          name: "路面点云标注任务二",
          type: "annotation",
          status: "inProgress",
          sampleCount: 400,
          submittedCount: 250,
        },
        {
          id: "point-work-006",
          name: "历史点云质量审核",
          type: "review",
          status: "completed",
          sampleCount: 170,
          submittedCount: 160,
        },
      ],
    },
    "task-project-003": {
      statusCounts: { pending: 3, inProgress: 1, completed: 2 },
      dataCounts: {
        completed: 210,
        pending: 540,
        annotating: 420,
        reviewing: 180,
        unfinished: 1140,
        total: 1350,
      },
      dailyProduction: [
        { date: "10-16", value: 190 },
        { date: "10-17", value: 280 },
        { date: "10-18", value: 320 },
        { date: "10-19", value: 250 },
        { date: "10-20", value: 300 },
        { date: "10-21", value: 170 },
        { date: "10-22", value: 230 },
      ],
      tasks: [
        {
          id: "text-work-001",
          name: "客服文本分类标注",
          type: "annotation",
          status: "inProgress",
          sampleCount: 700,
          submittedCount: 210,
        },
        {
          id: "text-work-002",
          name: "客服对话审核任务",
          type: "review",
          status: "pending",
          sampleCount: 500,
          submittedCount: 0,
        },
        {
          id: "text-work-003",
          name: "历史对话质检复核",
          type: "review",
          status: "completed",
          sampleCount: 300,
          submittedCount: 300,
        },
        {
          id: "text-work-004",
          name: "客服意图识别标注",
          type: "annotation",
          status: "pending",
          sampleCount: 400,
          submittedCount: 0,
        },
        {
          id: "text-work-005",
          name: "服务质量文本抽检",
          type: "review",
          status: "pending",
          sampleCount: 280,
          submittedCount: 0,
        },
        {
          id: "text-work-006",
          name: "客服文本清洗标注",
          type: "annotation",
          status: "completed",
          sampleCount: 220,
          submittedCount: 210,
        },
      ],
    },
  };
