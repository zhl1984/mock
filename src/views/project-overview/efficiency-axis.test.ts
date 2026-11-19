import { describe, expect, it } from "vitest";

import {
  resolveProductionDurationAxis,
  resolveProductionEfficiencyAxis,
} from "@/views/project-overview/efficiency-axis";

describe("生产平均时长纵轴", () => {
  it("空数据、空值和零值保持可读的默认刻度", () => {
    for (const values of [[], [null, undefined, 0]]) {
      expect(resolveProductionDurationAxis(values)).toEqual({
        max: 5,
        interval: 1,
      });
    }
  });

  it("扩展刻度覆盖 57.71 及更高峰值，不被原上限裁切", () => {
    expect(resolveProductionDurationAxis([57.71, 2.21])).toEqual({
      max: 60,
      interval: 12,
    });
    expect(resolveProductionDurationAxis([2.21, 106.7])).toEqual({
      max: 125,
      interval: 25,
    });
    expect(
      resolveProductionDurationAxis([15.01, Number.NaN, Infinity]),
    ).toEqual({
      max: 20,
      interval: 4,
    });
  });

  it.each([
    [0.57, 0.6, 0.12],
    [12.34, 12.5, 2.5],
    [15, 15, 3],
    [60, 60, 12],
    [60.01, 75, 15],
  ])("时长峰值 %s 对应上限 %s、间隔 %s", (peak, max, interval) => {
    expect(resolveProductionDurationAxis([(2 * peak) / 3, peak])).toEqual({
      max,
      interval,
    });
  });
});

describe("生产效率纵轴", () => {
  it.each([
    [0, 5, 1],
    [0.57, 0.6, 0.12],
    [12.34, 12.5, 2.5],
    [57.71, 60, 12],
    [60, 60, 12],
    [60.01, 75, 15],
  ])("峰值 %s 对应上限 %s、间隔 %s", (peak, max, interval) => {
    expect(resolveProductionEfficiencyAxis([null, undefined, 0, peak])).toEqual(
      {
        max,
        interval,
      },
    );
    expect(max).toBeGreaterThanOrEqual(peak);
  });

  it("空数据使用默认刻度，有效峰值按实际范围计算", () => {
    expect(resolveProductionEfficiencyAxis([])).toEqual({
      max: 5,
      interval: 1,
    });
    expect(resolveProductionEfficiencyAxis([null, 0, 83, 100])).toEqual({
      max: 100,
      interval: 20,
    });
  });

  it("超过 100 时抬高上限，使 106.7 和 878 落在绘图区内", () => {
    expect(resolveProductionEfficiencyAxis([106.7])).toEqual({
      max: 125,
      interval: 25,
    });
    expect(resolveProductionEfficiencyAxis([106.7, null, 878])).toEqual({
      max: 1000,
      interval: 200,
    });
  });

  it("忽略非有限数，避免空值把刻度撑乱", () => {
    expect(
      resolveProductionEfficiencyAxis([
        Number.NaN,
        Number.POSITIVE_INFINITY,
        40,
      ]),
    ).toEqual({ max: 40, interval: 8 });
  });
});
