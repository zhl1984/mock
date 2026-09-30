import { describe, expect, it } from "vitest";

import {
  buildPerformanceWorkbook,
  getPerformanceExportHeader,
  normalizePerformanceExportValue,
} from "./performance-export";

describe("performance export", () => {
  it("将展示单位移动到中文列名并只保留数值", () => {
    expect(
      getPerformanceExportHeader({
        key: "efficiency",
        label: "标注效率",
        unit: "样本/小时",
      }),
    ).toBe("标注效率（样本/小时）");
    expect(normalizePerformanceExportValue("13.4样本/小时", "样本/小时")).toBe(
      13.4,
    );
    expect(normalizePerformanceExportValue("32.8h", "h")).toBe(32.8);
    expect(normalizePerformanceExportValue("87.7%", "%")).toBe(87.7);
  });

  it("生成同时包含标注和质检工作表的工作簿", () => {
    const workbook = buildPerformanceWorkbook([
      {
        name: "标注",
        columns: [
          { key: "member", label: "成员" },
          { key: "efficiency", label: "标注效率", unit: "样本/小时" },
        ],
        rows: [{ member: "张伟", efficiency: "13.4样本/小时" }],
      },
      {
        name: "质检",
        columns: [{ key: "member", label: "成员" }],
        rows: [{ member: "赵敏" }],
      },
    ]);

    expect(workbook).toContain('<Worksheet ss:Name="标注">');
    expect(workbook).toContain('<Worksheet ss:Name="质检">');
    expect(workbook).toContain("标注效率（样本/小时）");
    expect(workbook).toContain('<Data ss:Type="Number">13.4</Data>');
  });
});
