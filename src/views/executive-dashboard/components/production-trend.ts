import dayjs from "dayjs";
import type { Dayjs } from "dayjs";

export type TrendPeriod = "day" | "week" | "month";
export type TrendSeries = {
  labels: string[];
  tooltipLabels: string[];
  manual: number[];
  model: number[];
};

/** 生成当前日、本周或最近30天的设计样例，不将未来区间伪装成已完成产量。 */
export function getProductionTrend(
  period: TrendPeriod,
  now: Dayjs = dayjs(),
): TrendSeries {
  const today = now.startOf("day");
  const count = period === "day" ? 6 : period === "week" ? 7 : 30;
  // day()的周日为0；转换为周一开始，避免依赖运行环境的语言设置。
  const start =
    period === "week"
      ? today.subtract((today.day() + 6) % 7, "day")
      : period === "month"
        ? today.subtract(29, "day")
        : today;
  const result: TrendSeries = {
    labels: [],
    tooltipLabels: [],
    manual: [],
    model: [],
  };
  for (let index = 0; index < count; index += 1) {
    const date =
      period === "day" ? start.add(index * 4, "hour") : start.add(index, "day");
    const hours = `${String(index * 4).padStart(2, "0")}:00–${String((index + 1) * 4).padStart(2, "0")}:00`;
    result.labels.push(period === "day" ? hours : date.format("MM-DD"));
    result.tooltipLabels.push(
      period === "day"
        ? `${today.format("YYYY-MM-DD")} ${hours}`
        : date.format("YYYY-MM-DD"),
    );
    const seed = date.date() + date.month() * 31;
    // 固定日期的样例可复现，周/月的重叠日期使用相同日总量。
    const manual = [12, 18, 24, 20, 16, 6].map((value) => value + (seed % 5));
    const model = [100, 180, 260, 300, 240, 120].map(
      (value) => value + (seed % 7) * 10,
    );
    const visibleSlots = date.startOf("day").isAfter(today)
      ? 0
      : date.isSame(today, "day")
        ? Math.min(6, Math.floor(now.hour() / 4) + 1)
        : 6;
    result.manual.push(
      period === "day"
        ? index < visibleSlots
          ? (manual[index] ?? 0)
          : 0
        : manual.slice(0, visibleSlots).reduce((sum, value) => sum + value, 0),
    );
    result.model.push(
      period === "day"
        ? index < visibleSlots
          ? (model[index] ?? 0)
          : 0
        : model.slice(0, visibleSlots).reduce((sum, value) => sum + value, 0),
    );
  }
  return result;
}
