import type { ProjectTaskRow, ProjectTaskStatus } from "../project-task-mock";
import type { ProjectTaskDataStatistics } from "@/api/project-task-statistics";

/** 按原始数量计算百分比；空分布使用零宽度，避免除以零。 */
export function getProjectDataDistribution(data: ProjectTaskDataStatistics) {
  const keys = [
    "pending",
    "annotation",
    "review",
    "rework",
    "completed",
  ] as const;
  const total = keys.reduce((sum, key) => sum + data[key], 0);
  return {
    total,
    segments: keys.map((key) => ({
      key,
      value: data[key],
      percent: total > 0 ? data[key] / total : 0,
    })),
  };
}

/** 直接按列表状态汇总，进行中的标注、审核及返修任务不再拆分。 */
export function countProjectTaskStates(
  rows: ProjectTaskRow[],
): Record<ProjectTaskStatus, number> {
  const counts = {
    pending: 0,
    running: 0,
    completed: 0,
  };
  for (const row of rows) {
    counts[row.status] += 1;
  }
  return counts;
}
