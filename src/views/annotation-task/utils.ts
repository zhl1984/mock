import type {
  AnnotationTaskAggregateStatus,
  AnnotationTaskSampleIssueLevel,
  AnnotationTaskStatus,
} from "./types";

/** 将原始任务状态归并为列表统计使用的四类聚合状态，复核中属于标注中。 */
export function getAggregateStatus(
  status: AnnotationTaskStatus,
): AnnotationTaskAggregateStatus {
  if (status === "reviewing") {
    return "annotating";
  }

  return status;
}

/** 判断任务是否属于指定聚合筛选项。 */
export function matchesAggregateStatus(
  task: AnnotationTask,
  status: AnnotationTaskAggregateStatus | "all",
): boolean {
  return status === "all" || getAggregateStatus(task.status) === status;
}

/** 返回 Ant Design 标签所需的任务状态颜色。 */
export function getTaskStatusColor(status: AnnotationTaskStatus): string {
  const colors: Record<AnnotationTaskStatus, string> = {
    annotating: "blue",
    qualityChecking: "purple",
    reworking: "orange",
    reviewing: "gold",
    completed: "green",
  };

  return colors[status];
}

/** 将样本问题级别转换为可读状态键。 */
export function getSampleIssueClass(
  issueLevel: AnnotationTaskSampleIssueLevel,
): string {
  if (issueLevel === "mustFix") {
    return "annotation-task-sample--must-fix";
  }

  if (issueLevel === "suggestion") {
    return "annotation-task-sample--suggestion";
  }

  return "";
}
