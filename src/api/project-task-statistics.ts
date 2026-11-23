import dayjs from "dayjs";
import {
  LANE_LINE_PROJECT_CODE,
  LANE_LINE_SAMPLE_TOTAL,
  MEDICAL_PROJECT_CODE,
} from "./project-design-seed";
import { POINT_CLOUD_PROJECT_CODE } from "./point-cloud-project-task";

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
  // 首批样例尚无历史产量，沿用图表日期并以零值展示。
  const laneLine = projectCode === LANE_LINE_PROJECT_CODE;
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
      samples: laneLine
        ? 0
        : weights[((dayIndex % 7) + 7) % 7]! + (offset % 7) * 18,
    };
  });
}

/** 提供五个状态均在 100–1000 范围内的演示数量，不代表当前项目真实数据量。 */
export function getProjectTaskDataStatisticsMock(
  projectCode?: string,
): ProjectTaskDataStatistics {
  // 单批样例中的所有样本均在标注阶段。
  if (projectCode === LANE_LINE_PROJECT_CODE) {
    return {
      pending: 0,
      annotation: LANE_LINE_SAMPLE_TOTAL,
      review: 0,
      rework: 0,
      completed: 0,
    };
  }
  // 医疗项目三批共380份独立检查，标注与审核任务不会重复累计总量。
  if (projectCode === MEDICAL_PROJECT_CODE) {
    return {
      pending: 100,
      annotation: 80,
      review: 60,
      rework: 0,
      completed: 140,
    };
  }
  // 点云项目以自己的 860 条样例构成统计，不沿用影像项目的数据分布。
  if (projectCode === POINT_CLOUD_PROJECT_CODE) {
    return {
      pending: 160,
      annotation: 300,
      review: 140,
      rework: 0,
      completed: 260,
    };
  }
  // TODO: Load deduplicated data-state counts for the current project from the backend.
  return {
    pending: 240,
    annotation: 760,
    review: 320,
    rework: 180,
    completed: 640,
  };
}
