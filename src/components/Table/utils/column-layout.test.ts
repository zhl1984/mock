import { describe, expect, it } from "vitest";
import { resolveColumnLayout } from "./column-layout";
const columns = [
  { key: "a", fixed: "left", width: 200 },
  { key: "b", width: 200 },
  { key: "c", width: "400px" },
  { key: "d", fixed: "right", width: 140 },
];
describe("固定列宽度保持", () => {
  it("保留固定列宽度并分配剩余空间，不修改原始配置", () => {
    const result = resolveColumnLayout(columns, {});
    expect(result.tableLayout).toBe("fixed");
    expect(result.scrollX).toBe("max(100%, 940px)");
    expect(result.columns[0]?.width).toBe(200);
    expect(result.columns[1]?.width).toMatch(/^calc/);
    expect(columns[1]?.width).toBe(200);
    expect(result.columns[3]?.width).toBe(140);
  });
  it("将较大的数值滚动宽度作为最小宽度", () => {
    expect(resolveColumnLayout(columns, { scrollX: 1200 }).scrollX).toBe(
      "max(100%, 1200px)",
    );
  });
  it.each([
    { enabled: false },
    { tableLayout: "auto" as const },
    { scrollX: "max-content" },
    { auxiliaryColumns: true },
  ])("不兼容的配置保留原行为：%o", (options) => {
    expect(resolveColumnLayout(columns, options).columns).toBe(columns);
  });
  it("缺少宽度、使用百分比或缺少固定列及普通列时回退", () => {
    for (const input of [
      [{ width: 100 }],
      [{ fixed: "left", width: 100 }],
      [...columns, { width: "20%" }],
      [...columns, {}],
    ]) {
      expect(resolveColumnLayout(input, {}).columns).toBe(input);
    }
  });
  it("转换分组叶子列，并按显隐后的列重新计算比例", () => {
    const result = resolveColumnLayout(
      [{ children: columns.slice(0, 2) }, columns[3]!],
      {},
    );
    expect(result.scrollX).toBe("max(100%, 540px)");
    expect(result.columns[0]?.children?.[1]?.width).toBe("calc(100% - 340px)");
  });
});
