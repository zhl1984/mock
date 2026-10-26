/** 项目任务列表行的状态；与任务统计环形图的三种状态一致。 */
export type TaskWorkStatus = "completed" | "inProgress" | "pending";

/** 项目任务列表行的作业类型。 */
export type TaskWorkType = "annotation" | "review";

/** 项目任务页表格行（设计稿列表模型，暂为 mock 数据结构）。 */
export interface TaskWorkItem {
  id: string;
  name: string;
  type: TaskWorkType;
  status: TaskWorkStatus;
  sampleCount: number;
  submittedCount: number;
}
