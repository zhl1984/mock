import dayjs from "dayjs";
import type { Dayjs } from "dayjs";

export type OverviewPeriod = "today" | "7d" | "30d";

/** 页面工作、效率与人员图共用截止当天的连续日期，保留跨年完整日期。 */
export function getOverviewDates(
  period: OverviewPeriod,
  now: Dayjs = dayjs(),
): string[] {
  const count = period === "today" ? 1 : period === "7d" ? 7 : 30;
  return Array.from({ length: count }, (_, index) =>
    now
      .startOf("day")
      .subtract(count - 1 - index, "day")
      .format("YYYY-MM-DD"),
  );
}

/** 人员活跃样例按日期取值，切换周期不改变同一天的人数。 */
export function getPersonnelTrend(
  period: OverviewPeriod,
  now: Dayjs = dayjs(),
) {
  const dates = getOverviewDates(period, now);
  const annotationByWeekday = [10, 12, 14, 13, 16, 15, 17];
  const qualityByWeekday = [7, 8, 9, 10, 9, 11, 10];
  return {
    dates,
    labels: dates.map((date) => date.slice(5)),
    annotation: dates.map(
      (date) => annotationByWeekday[dayjs(date).day()] ?? 0,
    ),
    quality: dates.map((date) => qualityByWeekday[dayjs(date).day()] ?? 0),
  };
}
