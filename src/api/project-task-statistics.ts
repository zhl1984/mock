export type ProjectTaskDataStatistics = {
  pending: number;
  annotation: number;
  review: number;
  rework: number;
  completed: number;
};

/** 提供五个状态均在 100–1000 范围内的演示数量，不代表当前项目真实数据量。 */
export function getProjectTaskDataStatisticsMock(): ProjectTaskDataStatistics {
  // TODO: Load deduplicated data-state counts for the current project from the backend.
  return {
    pending: 240,
    annotation: 760,
    review: 320,
    rework: 180,
    completed: 640,
  };
}
