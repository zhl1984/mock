import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { getProductionTrend } from "./production-trend";

describe("数据生产趋势时间分组", () => {
  it("当天固定六个四小时区间，尚未开始的区间保留零值", () => {
    const trend = getProductionTrend("day", dayjs("2026-11-20T10:30:00"));
    expect(trend.labels).toEqual([
      "00:00–04:00",
      "04:00–08:00",
      "08:00–12:00",
      "12:00–16:00",
      "16:00–20:00",
      "20:00–24:00",
    ]);
    expect(trend.tooltipLabels[0]).toBe("2026-11-20 00:00–04:00");
    expect(trend.manual.slice(0, 3).every((value) => value > 0)).toBe(true);
    expect(trend.model.slice(0, 3).every((value) => value > 0)).toBe(true);
    expect(trend.manual.slice(3)).toEqual([0, 0, 0]);
    expect(trend.model.slice(3)).toEqual([0, 0, 0]);
  });

  it("周一到周日完整显示本周，未来日期不伪造产量", () => {
    const trend = getProductionTrend("week", dayjs("2026-11-20T10:30:00"));
    expect(trend.tooltipLabels).toEqual([
      "2026-11-16",
      "2026-11-17",
      "2026-11-18",
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
    ]);
    expect(trend.manual.slice(5)).toEqual([0, 0]);
    expect(trend.model.slice(5)).toEqual([0, 0]);
  });

  it("跨年周仍以周一开始，周日属于同一周", () => {
    const trend = getProductionTrend("week", dayjs("2027-01-03T23:59:00"));
    expect(trend.tooltipLabels[0]).toBe("2026-12-28");
    expect(trend.tooltipLabels[6]).toBe("2027-01-03");
    expect(trend.manual.every((value) => value > 0)).toBe(true);
  });

  it.each(["2027-01-05", "2028-03-01"])(
    "月趋势在%s生成连续30个自然日",
    (date) => {
      const now = dayjs(`${date}T16:00:00`);
      const trend = getProductionTrend("month", now);
      expect(trend.labels).toHaveLength(30);
      expect(trend.manual).toHaveLength(30);
      expect(trend.model).toHaveLength(30);
      expect(trend.tooltipLabels).toEqual(
        Array.from({ length: 30 }, (_, index) =>
          now.subtract(29 - index, "day").format("YYYY-MM-DD"),
        ),
      );
    },
  );

  it("日周月对当天的统计量保持一致，不随分组切换而变化", () => {
    const now = dayjs("2026-11-20T23:59:00");
    const day = getProductionTrend("day", now);
    const week = getProductionTrend("week", now);
    const month = getProductionTrend("month", now);
    const todayIndex = week.tooltipLabels.indexOf("2026-11-20");
    expect(day.manual.reduce((sum, value) => sum + value, 0)).toBe(
      week.manual[todayIndex],
    );
    expect(day.model.reduce((sum, value) => sum + value, 0)).toBe(
      week.model[todayIndex],
    );
    expect(month.manual[29]).toBe(week.manual[todayIndex]);
    expect(month.model[29]).toBe(week.model[todayIndex]);
  });
});
