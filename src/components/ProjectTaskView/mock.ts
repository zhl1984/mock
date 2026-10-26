import type { TaskWorkItem } from "./types";

/**
 * 项目任务列表的设计用默认数据：任务列表接口尚未提供，两个使用入口
 * （任务管理、项目管理）在未传入 tasks 时统一展示这份列表，保证体验完整。
 */
export const DEFAULT_PROJECT_TASKS: TaskWorkItem[] = [
  {
    id: "task-001",
    name: "2D图像标注-第一批次",
    type: "annotation",
    status: "inProgress",
    sampleCount: 500,
    submittedCount: 320,
  },
  {
    id: "task-002",
    name: "2D图像标注-第二批次",
    type: "annotation",
    status: "pending",
    sampleCount: 500,
    submittedCount: 0,
  },
  {
    id: "task-003",
    name: "2D图像审核-第一批次",
    type: "review",
    status: "inProgress",
    sampleCount: 320,
    submittedCount: 180,
  },
  {
    id: "task-004",
    name: "2D图像标注-第三批次",
    type: "annotation",
    status: "completed",
    sampleCount: 500,
    submittedCount: 500,
  },
  {
    id: "task-005",
    name: "2D图像审核-第二批次",
    type: "review",
    status: "pending",
    sampleCount: 400,
    submittedCount: 0,
  },
  {
    id: "task-006",
    name: "2D图像标注-第四批次",
    type: "annotation",
    status: "completed",
    sampleCount: 500,
    submittedCount: 500,
  },
];
