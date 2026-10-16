import dayjs from "dayjs";

export type ProjectTaskDataStatistics = {
  pending: number;
  annotation: number;
  review: number;
  rework: number;
  completed: number;
};

export type ProjectDailyProduction = {
  date: string;
  samples: number;
};

/** 提供当前项目截至今日连续30天的日生产量演示值；独立于存量快照，空编号无数据。 */
export function getProjectDailyProductionMock(
  projectCode: string,
): ProjectDailyProduction[] {
  // 尚无项目上下文时保持空态，不展示其他项目的默认产量。
  if (!projectCode) return [];
  // TODO: Load daily completed-sample counts for the latest 30 days from the backend.
  const offset = [...projectCode].reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );
  const today = dayjs().startOf("day");
  const weights = [360, 480, 430, 610, 680, 560, 640];
  // 固定项目偏移保证同一日期数值稳定，日期按从旧到新顺序生成并覆盖跨月情况。
  return Array.from({ length: 30 }, (_, index) => {
    const date = today.subtract(29 - index, "day");
    const dayIndex = date.diff(dayjs("2020-01-01"), "day");
    return {
      date: date.format("YYYY-MM-DD"),
      samples: weights[((dayIndex % 7) + 7) % 7]! + (offset % 7) * 18,
    };
  });
}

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
