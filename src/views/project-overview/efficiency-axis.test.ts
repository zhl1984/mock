import { describe, expect, it } from "vitest";

import { resolveProductionEfficiencyAxis } from "@/views/project-overview/efficiency-axis";

describe("生产效率纵轴", () => {
  it("不超过 100 时保持设计稿 0–100、间隔 20", () => {
    expect(resolveProductionEfficiencyAxis([])).toEqual({
      max: 100,
      interval: 20,
    });
    expect(resolveProductionEfficiencyAxis([null, 0, 83, 100])).toEqual({
      max: 100,
      interval: 20,
    });
  });

  it("超过 100 时抬高上限，使 106.7 和 878 落在绘图区内", () => {
    expect(resolveProductionEfficiencyAxis([106.7])).toEqual({
      max: 200,
      interval: 40,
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
    ).toEqual({ max: 100, interval: 20 });
  });
});
