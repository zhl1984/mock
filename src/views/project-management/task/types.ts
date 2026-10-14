import type { AnnotationTask } from "@/views/annotation-task/types";

/**
 * 项目任务列表展示模型。
 * 在原始任务模型上追加界面展示字段（时间与千分位数字），
 * 原始字段继续用于排序、筛选和接口参数。
 */
export type ProjectTaskDisplay = AnnotationTask & {
  startedAtDisplay: string;
  deadlineAtDisplay: string;
  sampleCountDisplay: string;
};
