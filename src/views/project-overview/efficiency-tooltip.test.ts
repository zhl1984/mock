import { describe, expect, it } from "vitest";

import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatEfficiencyTooltipLine } from "@/views/project-overview/efficiency-tooltip";

describe("效率概览悬停文案", () => {
  it("生产效率把单位放在名称后，数值仍收成一位小数", () => {
    const format = { rawFraction: false, unit: "样本/小时" };
    expect(formatEfficiencyTooltipLine("标注效率", 100, format)).toBe(
      "标注效率(样本/小时)：100",
    );
    expect(formatEfficiencyTooltipLine("审核效率", 12.34, format)).toBe(
      "审核效率(样本/小时)：12.3",
    );
    expect(formatEfficiencyTooltipLine("标注效率", null, format)).toBe(
      `标注效率(样本/小时)：${DEFAULT_EMPTY_TEXT}`,
    );
  });

  it("生产平均时长把单位放在名称后，并保留原小数位", () => {
    const format = { rawFraction: true, unit: "分钟" };
    expect(formatEfficiencyTooltipLine("标注时长", 12.34, format)).toBe(
      "标注时长(分钟)：12.34",
    );
    expect(formatEfficiencyTooltipLine("审核时长", 6, format)).toBe(
      "审核时长(分钟)：6",
    );
  });
});
