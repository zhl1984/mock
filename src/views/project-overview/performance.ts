import dayjs, { type Dayjs } from "dayjs";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatNumber } from "@/utils/format";
import type {
  AnnotationPerformanceRaw,
  AnnotationPerformanceRow,
  PerformanceDisplayUnits,
  PerformanceValueFormat,
  QualityPerformanceRaw,
  QualityPerformanceRow,
} from "@/views/project-overview/types";

/** 设计稿里已有的标注数量继续沿用，新增列使用同一批成员的静态补数。 */
export const ANNOTATION_PERFORMANCE_ROWS: AnnotationPerformanceRaw[] = [
  {
    memberId: "zhang-wei",
    memberName: "张伟",
    sampleCount: 438,
    sampleTimes: 512,
    durationHours: 32.8,
    averageMinutes: 9.6,
    efficiency: 13.4,
    resultCount: 468,
    labelCount: 1260,
    repairSampleCount: 42,
    repairSampleTimes: 57,
    repairDurationHours: 6.4,
    repairEfficiency: 6.6,
    repairAverageMinutes: 9.1,
    inspectedSampleCount: 210,
    passedSampleCount: 186,
    samplePassRate: 88.6,
    resultAccuracy: 92.4,
  },
  {
    memberId: "li-na",
    memberName: "李娜",
    sampleCount: 396,
    sampleTimes: 447,
    durationHours: 29.5,
    averageMinutes: 8.9,
    efficiency: 13.4,
    resultCount: 421,
    labelCount: 1104,
    repairSampleCount: 38,
    repairSampleTimes: 49,
    repairDurationHours: 5.8,
    repairEfficiency: 6.6,
    repairAverageMinutes: 9.2,
    inspectedSampleCount: 188,
    passedSampleCount: 164,
    samplePassRate: 87.2,
    resultAccuracy: 91.5,
  },
  {
    memberId: "wang-qiang",
    memberName: "王强",
    sampleCount: 352,
    sampleTimes: 401,
    durationHours: 27.1,
    averageMinutes: 9.2,
    efficiency: 13,
    resultCount: 379,
    labelCount: 982,
    repairSampleCount: 31,
    repairSampleTimes: 43,
    repairDurationHours: 5.1,
    repairEfficiency: 6.1,
    repairAverageMinutes: 9.8,
    inspectedSampleCount: 166,
    passedSampleCount: 142,
    samplePassRate: 85.5,
    resultAccuracy: 90.1,
  },
];

/** 质检页签使用独立静态行，不与标注返修共用同一份数据。 */
export const QUALITY_PERFORMANCE_ROWS: QualityPerformanceRaw[] = [
  {
    memberId: "zhang-wei",
    memberName: "张伟",
    sampleCount: 186,
    sampleTimes: 204,
    passedSampleCount: 162,
    passedSampleTimes: 178,
    rejectedSampleCount: 16,
    rejectedSampleTimes: 21,
    resultCount: 192,
    labelCount: 640,
    durationHours: 14.6,
    averageMinutes: 4.7,
    efficiency: 12.7,
    reviewSampleCount: 28,
    reviewSampleTimes: 34,
    reviewDurationHours: 3.2,
    reviewAverageMinutes: 6.9,
    reviewEfficiency: 8.8,
  },
  {
    memberId: "li-na",
    memberName: "李娜",
    sampleCount: 168,
    sampleTimes: 183,
    passedSampleCount: 148,
    passedSampleTimes: 160,
    rejectedSampleCount: 14,
    rejectedSampleTimes: 18,
    resultCount: 174,
    labelCount: 588,
    durationHours: 13.2,
    averageMinutes: 4.5,
    efficiency: 12.7,
    reviewSampleCount: 24,
    reviewSampleTimes: 29,
    reviewDurationHours: 2.8,
    reviewAverageMinutes: 6.4,
    reviewEfficiency: 8.6,
  },
  {
    memberId: "wang-qiang",
    memberName: "王强",
    sampleCount: 151,
    sampleTimes: 166,
    passedSampleCount: 132,
    passedSampleTimes: 145,
    rejectedSampleCount: 11,
    rejectedSampleTimes: 15,
    resultCount: 158,
    labelCount: 512,
    durationHours: 12.4,
    averageMinutes: 4.9,
    efficiency: 12.2,
    reviewSampleCount: 21,
    reviewSampleTimes: 26,
    reviewDurationHours: 2.5,
    reviewAverageMinutes: 6.7,
    reviewEfficiency: 8.4,
  },
];

/** Intl 支持的最大小数位，用来完整输出后端返回的小数而不做四舍五入。 */
const MAX_FRACTION_DIGITS = 20;

/**
 * 按格式拼接单位。原始数值不在这里改写。
 * 后端返回几位小数就展示几位，不再统一截成一位。
 */
export function formatPerformanceValue(
  value: number,
  format: PerformanceValueFormat,
  units: PerformanceDisplayUnits,
): string {
  const text = formatNumber(value, {
    useGrouping: false,
    maximumFractionDigits: MAX_FRACTION_DIGITS,
  });
  return `${text}${units[format]}`;
}

/** 给标注原始行补上展示文案，数量字段保持原值。 */
export function toAnnotationPerformanceRows(
  rows: AnnotationPerformanceRaw[],
  units: PerformanceDisplayUnits,
): AnnotationPerformanceRow[] {
  return rows.map((row) => ({
    ...row,
    durationHoursDisplay: formatPerformanceValue(
      row.durationHours,
      "hours",
      units,
    ),
    averageMinutesDisplay: formatPerformanceValue(
      row.averageMinutes,
      "minutes",
      units,
    ),
    efficiencyDisplay: formatPerformanceValue(
      row.efficiency,
      "efficiency",
      units,
    ),
    repairDurationHoursDisplay: formatPerformanceValue(
      row.repairDurationHours,
      "hours",
      units,
    ),
    repairEfficiencyDisplay: formatPerformanceValue(
      row.repairEfficiency,
      "efficiency",
      units,
    ),
    repairAverageMinutesDisplay: formatPerformanceValue(
      row.repairAverageMinutes,
      "minutes",
      units,
    ),
    samplePassRateDisplay: formatPerformanceValue(
      row.samplePassRate,
      "percent",
      units,
    ),
    // 接口未返回准确率时不显示 0%，避免把缺失误认为全部不准。
    resultAccuracyDisplay:
      row.resultAccuracy === null
        ? DEFAULT_EMPTY_TEXT
        : formatPerformanceValue(row.resultAccuracy, "percent", units),
  }));
}

/** 给质检原始行补上展示文案，数量字段保持原值。 */
export function toQualityPerformanceRows(
  rows: QualityPerformanceRaw[],
  units: PerformanceDisplayUnits,
): QualityPerformanceRow[] {
  return rows.map((row) => ({
    ...row,
    durationHoursDisplay: formatPerformanceValue(
      row.durationHours,
      "hours",
      units,
    ),
    averageMinutesDisplay: formatPerformanceValue(
      row.averageMinutes,
      "minutes",
      units,
    ),
    efficiencyDisplay: formatPerformanceValue(
      row.efficiency,
      "efficiency",
      units,
    ),
    reviewDurationHoursDisplay: formatPerformanceValue(
      row.reviewDurationHours,
      "hours",
      units,
    ),
    reviewAverageMinutesDisplay: formatPerformanceValue(
      row.reviewAverageMinutes,
      "minutes",
      units,
    ),
    reviewEfficiencyDisplay: formatPerformanceValue(
      row.reviewEfficiency,
      "efficiency",
      units,
    ),
  }));
}

/**
 * 默认统计区间取截止昨天的 30 个自然日。
 * 以 2026-10-13 为当天时，结果是 2026-09-13 至 2026-10-12。
 */
export function createDefaultPerformanceRange(today = dayjs()): [Dayjs, Dayjs] {
  const end = today.startOf("day").subtract(1, "day");
  // 含起止当天，再往前 29 天正好覆盖 30 天。
  const start = end.subtract(29, "day");
  return [start, end];
}
