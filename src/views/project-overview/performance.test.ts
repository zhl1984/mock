import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import {
  ANNOTATION_PERFORMANCE_ROWS,
  QUALITY_PERFORMANCE_ROWS,
  createDefaultPerformanceRange,
  toAnnotationPerformanceRows,
  toQualityPerformanceRows,
} from "@/views/project-overview/performance";

const units = {
  hours: "h",
  minutes: "m",
  efficiency: "样本/小时",
  percent: "%",
};

describe("绩效概览静态行", () => {
  it("标注展示文案不替换原始数值", () => {
    const [row] = toAnnotationPerformanceRows(
      ANNOTATION_PERFORMANCE_ROWS,
      units,
    );
    expect(row).toMatchObject({
      memberName: "张伟",
      sampleCount: 438,
      resultCount: 468,
      durationHours: 32.8,
      durationHoursDisplay: "32.8h",
      efficiency: 13.4,
      efficiencyDisplay: "13.4样本/小时",
      samplePassRate: 88.6,
      samplePassRateDisplay: "88.6%",
      resultAccuracyDisplay: "92.4%",
    });
  });

  it("小数位完整保留，不截断也不补零", () => {
    const rows = toAnnotationPerformanceRows(
      [
        {
          ...ANNOTATION_PERFORMANCE_ROWS[0]!,
          durationHours: 32.1234,
          averageMinutes: 9.6,
          efficiency: 13,
          samplePassRate: 88.65,
        },
      ],
      units,
    );
    expect(rows[0]?.durationHoursDisplay).toBe("32.1234h");
    expect(rows[0]?.averageMinutesDisplay).toBe("9.6m");
    expect(rows[0]?.efficiencyDisplay).toBe("13样本/小时");
    expect(rows[0]?.samplePassRateDisplay).toBe("88.65%");
  });

  it("质检展示文案不替换原始数值", () => {
    const [row] = toQualityPerformanceRows(QUALITY_PERFORMANCE_ROWS, units);
    expect(row).toMatchObject({
      sampleCount: 186,
      passedSampleCount: 162,
      rejectedSampleCount: 16,
      durationHours: 14.6,
      durationHoursDisplay: "14.6h",
      reviewEfficiency: 8.8,
      reviewEfficiencyDisplay: "8.8样本/小时",
    });
    expect(row?.sampleCount).not.toBe(
      ANNOTATION_PERFORMANCE_ROWS[0]?.sampleCount,
    );
  });

  it("结果准确率缺失时不显示成 0%", () => {
    const source = ANNOTATION_PERFORMANCE_ROWS[0];
    if (!source) throw new Error("缺少标注样例");
    const [row] = toAnnotationPerformanceRows(
      [{ ...source, resultAccuracy: null }],
      units,
    );
    expect(row?.resultAccuracy).toBeNull();
    expect(row?.resultAccuracyDisplay).toBe(DEFAULT_EMPTY_TEXT);
  });

  it("默认日期是以今天为结束的 30 天", () => {
    const [start, end] = createDefaultPerformanceRange(dayjs("2026-10-13"));
    expect(start.format("YYYY-MM-DD")).toBe("2026-09-14");
    expect(end.format("YYYY-MM-DD")).toBe("2026-10-13");
  });
});
