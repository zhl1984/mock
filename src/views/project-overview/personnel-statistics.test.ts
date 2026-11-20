import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import {
  getOverviewDates,
  getPersonnelTrend,
  type OverviewPeriod,
} from "./personnel-statistics";

describe("人员活跃统计周期", () => {
  it.each<[OverviewPeriod, number]>([
    ["today", 1],
    ["7d", 7],
    ["30d", 30],
  ])("%s周期的日期和两项活跃人数都有%d项", (period, count) => {
    const now = dayjs("2027-01-05T12:00:00");
    const trend = getPersonnelTrend(period, now);
    expect(trend.dates).toEqual(getOverviewDates(period, now));
    expect(trend.dates).toHaveLength(count);
    expect(trend.annotation).toHaveLength(count);
    expect(trend.quality).toHaveLength(count);
    expect(trend.dates.at(-1)).toBe("2027-01-05");
    expect(
      [...trend.annotation, ...trend.quality].every(
        (n) => Number.isInteger(n) && n >= 0,
      ),
    ).toBe(true);
  });

  it("跨年日期连续，同一天的人数在不同周期内保持一致", () => {
    const now = dayjs("2027-01-05T12:00:00");
    const day = getPersonnelTrend("today", now);
    const week = getPersonnelTrend("7d", now);
    const month = getPersonnelTrend("30d", now);
    expect(week.dates[0]).toBe("2026-12-30");
    expect(month.dates[0]).toBe("2026-12-07");
    expect(week.annotation).toEqual(month.annotation.slice(-7));
    expect(week.quality).toEqual(month.quality.slice(-7));
    expect(day.annotation).toEqual(week.annotation.slice(-1));
    expect(day.quality).toEqual(week.quality.slice(-1));
  });
});
