import type { ProjectTypeCategoryKey } from "@/views/project-management/project-type-options";

export type TaskManagementStatus =
  | "pending"
  | "running"
  | "completed"
  | "abnormal";

export type TaskManagementRow = {
  id: string;
  projectCode: string;
  projectName: string;
  projectType: ProjectTypeCategoryKey;
  status: TaskManagementStatus;
  sampleTotal: number;
  description: string;
  deadline: string;
};

// 任务管理的独立项目样例；列表与任务命名共用项目编号和名称，刷新后无需额外路由参数。
export const taskManagementProjectSeeds: TaskManagementRow[] = [
  {
    id: "task-1",
    projectCode: "PJ202609220001",
    projectName: "医学影像项目",
    projectType: "image",
    status: "running",
    sampleTotal: 1200,
    description: "医学影像目标检测任务",
    deadline: "2026-10-08",
  },
  {
    id: "task-2",
    projectCode: "PJ202609220002",
    projectName: "城市点云项目",
    projectType: "point-cloud",
    status: "running",
    sampleTotal: 860,
    description: "城市道路三维点云标注",
    deadline: "2026-10-12",
  },
  {
    id: "task-3",
    projectCode: "PJ202609220003",
    projectName: "客服文本项目",
    projectType: "text",
    status: "abnormal",
    sampleTotal: 2400,
    description: "客服对话文本处理任务",
    deadline: "2026-09-28",
  },
  {
    id: "task-4",
    projectCode: "PJ202609220004",
    projectName: "大模型评测项目",
    projectType: "large-model",
    status: "completed",
    sampleTotal: 520,
    description: "大模型回答质量评测",
    deadline: "2026-09-18",
  },
  {
    id: "task-5",
    projectCode: "PJ202609220005",
    projectName: "语音采集项目",
    projectType: "audio-video",
    status: "completed",
    sampleTotal: 760,
    description: "多场景语音采集与校验",
    deadline: "2026-09-20",
  },
  {
    id: "task-6",
    projectCode: "PJ202609220006",
    projectName: "图片采集项目",
    projectType: "collection",
    status: "completed",
    sampleTotal: 430,
    description: "图片数据采集任务",
    deadline: "2026-09-21",
  },
  {
    id: "task-7",
    projectCode: "PJ202609220007",
    projectName: "智能问答项目",
    projectType: "large-model",
    status: "pending",
    sampleTotal: 680,
    description: "智能问答数据准备任务",
    deadline: "2026-10-22",
  },
];
