import { describe, expect, it } from "vitest";
import { resolveColumnLayout } from "./column-layout";

const columns = [
  { key: "a", fixed: "left", width: 200 },
  { key: "b", width: 200 },
  { key: "c", width: "400px" },
  { key: "d", fixed: "right", width: 140 },
];
const options = { columnMinWidth: 120 };

describe("列宽平分", () => {
  it("保留固定列宽度，普通列等分剩余空间且不修改原始配置", () => {
    const result = resolveColumnLayout(columns, options);
    expect(result.tableLayout).toBe("fixed");
    expect(result.scrollX).toBe("max(100%, 580px)");
    expect(result.columns[0]?.width).toBe(200);
    expect(result.columns[1]?.width).toBe("calc((100% - 340px) / 2)");
    expect(result.columns[2]?.width).toBe("calc((100% - 340px) / 2)");
    expect(result.columns[3]?.width).toBe(140);
    expect(columns[1]?.width).toBe(200);
  });

  it("将较大的数值滚动宽度作为最小宽度", () => {
    expect(
      resolveColumnLayout(columns, { ...options, scrollX: 1200 }).scrollX,
    ).toBe("max(100%, 1200px)");
  });

  it("用表格级最小宽度计算横向滚动阈值", () => {
    expect(
      resolveColumnLayout(columns, { columnMinWidth: 80 }).scrollX,
    ).toBe("max(100%, 500px)");
  });

  it("非数值 scroll.x 改为最小宽度滚动", () => {
    expect(
      resolveColumnLayout(columns, { ...options, scrollX: "max-content" })
        .scrollX,
    ).toBe("max(100%, 580px)");
  });

  it.each([
    { equalColumnWidth: false },
    { tableLayout: "auto" as const },
    { auxiliaryColumns: true },
    { columnMinWidth: 0 },
    { columnMinWidth: Number.NaN },
  ])("不兼容的配置保留原行为：%o", (extra) => {
    expect(resolveColumnLayout(columns, { ...options, ...extra }).columns).toBe(
      columns,
    );
  });

  it("固定列缺少像素宽度时回退", () => {
    const input = [{ fixed: "left" as const }, { width: 200 }];
    expect(resolveColumnLayout(input, options).columns).toBe(input);
  });

  it("没有固定列时按最小宽度平分全部列", () => {
    const input = [{ width: 200 }, { width: "20%" }];
    const result = resolveColumnLayout(input, options);
    expect(result.columns[0]?.width).toBe("calc(100% / 2)");
    expect(result.columns[1]?.width).toBe("calc(100% / 2)");
    expect(result.scrollX).toBe("max(100%, 240px)");
    expect(input[0]?.width).toBe(200);
  });

  it("没有普通列时只保留固定列像素宽", () => {
    const input = [
      { fixed: "left" as const, width: 100 },
      { fixed: "right" as const, width: "80px" },
    ];
    const result = resolveColumnLayout(input, options);
    expect(result.columns[0]?.width).toBe(100);
    expect(result.columns[1]?.width).toBe(80);
    expect(result.scrollX).toBe("max(100%, 180px)");
  });

  it("转换分组叶子列，并按显隐后的列重新平分", () => {
    const result = resolveColumnLayout(
      [{ children: columns.slice(0, 2) }, columns[3]!],
      options,
    );
    expect(result.scrollX).toBe("max(100%, 460px)");
    expect(result.columns[0]?.children?.[1]?.width).toBe(
      "calc((100% - 340px) / 1)",
    );
  });
});
