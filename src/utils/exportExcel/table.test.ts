// @vitest-environment node
import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vitest";
import type { DmTableColumn } from "@/components/Table/types";
import { filterExcelColumns, tableToSheet } from "@/utils/exportExcel/table";
import { generateExcelBuffer } from "@/utils/exportExcel/core";

interface RecordItem {
  name: string;
  count: number;
  active?: boolean;
  details?: { label: string };
  "details.label"?: string;
}

describe("filterExcelColumns", () => {
  it("应用导出显隐优先级并移除空组，不修改原列配置", () => {
    const formatter = vi.fn();
    const columns: DmTableColumn<RecordItem>[] = [
      {
        title: "保留",
        visible: false,
        excel: { visible: true, title: "导出标题", formatter },
      },
      { title: "排除", excel: false },
      { title: "排除2", visible: true, excel: { visible: false } },
      { title: "隐藏", visible: false },
      { title: "空组", children: [{ title: "隐藏子", excel: false }] },
      {
        title: "隐藏组",
        excel: false,
        children: [{ title: "子", excel: { visible: true } }],
      },
      {
        title: "分组",
        children: [{ title: "保留子" }, { title: "移除子", excel: false }],
      },
    ];
    const result = filterExcelColumns(columns);
    expect(result.map((column) => column.title)).toEqual(["保留", "分组"]);
    expect(result[1]?.children?.map((column) => column.title)).toEqual([
      "保留子",
    ]);
    expect(result[0]?.excel).toBe(columns[0]?.excel);
    expect(columns[6]?.children).toHaveLength(2);
    expect(formatter).not.toHaveBeenCalled();
  });
});

describe("tableToSheet", () => {
  it("将 formatter 的单元格值和样式透传 core，包含合并处理路径", async () => {
    const cell = {
      value: 0,
      style: {
        font: { bold: true, color: { argb: "FFFF0000" } },
        fill: {
          type: "pattern" as const,
          pattern: "solid" as const,
          fgColor: { argb: "FF000047" },
        },
      },
    };
    for (const customCell of [undefined, () => ({ rowSpan: 1 })]) {
      const result = tableToSheet<RecordItem>({
        sheetName: "样式",
        columns: [
          { dataIndex: "count", customCell, excel: { formatter: () => cell } },
        ],
        tableData: [{ name: "A", count: 2 }],
      });
      expect(result.rows[0]?.[0]).toBe(cell);
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await generateExcelBuffer([result]));
      expect(workbook.worksheets[0]?.getCell("A2").value).toBe(0);
      expect(workbook.worksheets[0]?.getCell("A2").font).toMatchObject(
        cell.style.font,
      );
      expect(workbook.worksheets[0]?.getCell("A2").fill).toEqual(
        cell.style.fill,
      );
    }
  });

  // excel 配置优先于页面显隐，隐藏组不能通过子列单独恢复。
  it("filters columns by export visibility while preserving order and titles", () => {
    // 同时覆盖 false 简写、对象显隐和页面隐藏但导出保留的差异。
    const columns: DmTableColumn<RecordItem>[] = [
      { title: "名称", dataIndex: "name", excel: { title: "" } },
      {
        title: "页面隐藏",
        visible: false,
        dataIndex: "count",
        excel: { visible: true },
      },
      { title: "排除", excel: false },
      { title: "排除对象", excel: { visible: false } },
      { title: "页面隐藏2", visible: false },
      {
        title: "隐藏组",
        excel: false,
        children: [{ title: "子", excel: { visible: true } }],
      },
    ];
    const result = tableToSheet({
      sheetName: "显隐",
      columns,
      tableData: [{ name: "A", count: 0 }],
    });
    expect(result.headers).toEqual([["", "页面隐藏"]]);
    // 显式空标题不能回退，数值 0 不能当作空值丢弃。
    expect(result.rows).toEqual([["A", 0]]);
  });

  // 多级表头必须按筛选后的叶子数合并，较浅叶子纵向补齐。
  it("builds uneven grouped headers and forwards core options", async () => {
    // 第二个叶子深于其他两列，必须产生横向和纵向两种表头合并。
    const result = tableToSheet<RecordItem>({
      sheetName: "分组",
      origin: [1, 2],
      bodyRowHeight: 30,
      columns: [
        {
          title: "基本",
          children: [
            { title: "名称", dataIndex: "name" },
            {
              title: "统计",
              children: [{ title: "数量", dataIndex: "count" }],
            },
          ],
        },
        { title: "启用", dataIndex: "active" },
      ],
      tableData: [{ name: "A", count: 0, active: false }],
    });
    expect(result.headers).toEqual([
      ["基本", "", "启用"],
      ["名称", "统计", ""],
      ["", "数量", ""],
    ]);
    expect(result.merges).toEqual([
      [
        [0, 0],
        [1, 0],
      ],
      [
        [0, 1],
        [0, 2],
      ],
      [
        [2, 0],
        [2, 2],
      ],
    ]);
    const workbook = new ExcelJS.Workbook();
    // 转换输出直接交给 core，检查不会重复叠加 origin。
    await workbook.xlsx.load(await generateExcelBuffer([result]));
    const sheet = workbook.worksheets[0]!;
    expect(sheet.getCell("B6").value).toBe("A");
    // false 是真实业务数据，不能转换成空字符串。
    expect(sheet.getCell("D6").value).toBe(false);
    expect(sheet.getRow(6).height).toBe(30);
  });

  // 不调用任何界面渲染方法，格式化上下文使用原始数据和输入行索引。
  it("extracts literal and nested paths and formats without invoking renderers", () => {
    // 函数标题与 customRender 共用一个探针，任一执行都会暴露回归。
    const render = vi.fn(() => "不应执行");
    const record = {
      name: "A",
      count: 2,
      details: { label: "嵌套" },
      "details.label": "字面",
    };
    const formatter = vi.fn(
      ({ cellValue, record: item, column }) =>
        `${item.name}:${cellValue}:${column.dataIndex}`,
    );
    const result = tableToSheet<RecordItem>({
      sheetName: "值",
      columns: [
        { title: render, dataIndex: "details.label", customRender: render },
        { title: "嵌套", dataIndex: ["details", "label"] },
        { title: "数量", dataIndex: "count", excel: { formatter } },
        { excel: { formatter: ({ record: item }) => item.name } },
      ],
      tableData: [record],
    });
    expect(result.headers).toEqual([["", "嵌套", "数量", ""]]);
    expect(result.rows).toEqual([["字面", "嵌套", "A:2:count", "A"]]);
    // formatter 的 record 必须是原始引用，而非导出工具深拷贝后的模型。
    expect(render).not.toHaveBeenCalled();
    expect(formatter).toHaveBeenCalledWith({
      cellValue: 2,
      record,
      column: expect.objectContaining({ dataIndex: "count" }),
    });
  });

  // 宽度只读配置，不测文本；显式 core 宽度覆盖自动换算。
  it("converts pixel widths with a predictable fallback and override", () => {
    // 包含百分比、缺省、非正数和超大像素宽度，避免只验证正常值。
    const columns: DmTableColumn<RecordItem>[] = [
      145,
      "75px",
      "50%",
      undefined,
      0,
      99999,
    ].map((width) => ({ width }));
    const result = tableToSheet({ sheetName: "尺寸", columns, tableData: [] });
    expect(result.columnWidths).toEqual([20, 10, 20, 20, 20, 255]);
    // 局部覆盖不截断后续列，也不改变最终导出叶子顺序。
    expect(
      tableToSheet({
        sheetName: "覆盖",
        columns,
        tableData: [],
        columnWidths: [32],
      }).columnWidths,
    ).toEqual([32, 10, 20, 20, 20, 255]);
  });

  // 合并来源按原始叶子顺序计算，隐藏中间列后必须收缩合并列数。
  it("maps body merges after hiding columns and skips covered formatters", () => {
    // 一个跨两行三原始列的区域，排除中间列后仍需横纵合并。
    const formatter = vi.fn(() => "格式化");
    const result = tableToSheet<RecordItem>({
      sheetName: "合并",
      origin: [2, 3],
      columns: [
        {
          title: "名称",
          dataIndex: "name",
          customCell: (_, y) => ({
            rowSpan: y === 0 ? 2 : 0,
            colSpan: y === 0 ? 3 : 0,
          }),
        },
        { title: "隐藏", visible: false },
        { title: "覆盖", dataIndex: "count", excel: { formatter } },
        { title: "保留", dataIndex: "active" },
      ],
      tableData: [
        { name: "A", count: 1, active: true },
        { name: "B", count: 2, active: false },
      ],
    });
    expect(result.merges).toEqual([
      [
        [0, 1],
        [2, 2],
      ],
    ]);
    expect(result.rows).toEqual([
      ["A", null, null],
      [null, null, null],
    ]);
    expect(formatter).not.toHaveBeenCalled();
    // 覆盖格保持空值，防止隐藏记录或其他值覆盖锚点内容。
  });

  // 回调错误必须保留 cause，便于定位业务代码；不允许把对象静默转成字符串。
  it("rejects invalid values and annotates callback errors", () => {
    // 普通字段取到嵌套对象时要求显式格式化，不允许隐式 JSON 化。
    expect(() =>
      tableToSheet<RecordItem>({
        sheetName: "对象",
        columns: [{ dataIndex: "details" }],
        tableData: [{ name: "A", count: 1, details: { label: "x" } }],
      }),
    ).toThrow(/row\[0\].*column\[0\]/);
    const failure = new Error("formatter failed");
    // 保留原错误实例才能让调用方追踪业务格式化代码的问题。
    try {
      tableToSheet<RecordItem>({
        sheetName: "回调",
        columns: [
          {
            excel: {
              formatter: () => {
                throw failure;
              },
            },
          },
        ],
        tableData: [{ name: "A", count: 1 }],
      });
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({ cause: failure });
    }
  });

  // 非法 span、孤立覆盖、越界与重叠不能生成错误合并；隐藏列先被过滤。
  it.each(["negative", "orphan", "overflow", "overlap"])(
    "rejects invalid body merge: %s",
    (kind) => {
      // 各场景都在首行失败，定位信息不能仅依赖最终 ExcelJS 异常。
      const columns: DmTableColumn<RecordItem>[] = [
        {
          dataIndex: "name",
          visible: kind !== "hidden-anchor",
          customCell: () => ({
            colSpan:
              kind === "negative"
                ? -1
                : kind === "orphan"
                  ? 0
                  : kind === "overflow"
                    ? 3
                    : 2,
          }),
        },
        {
          dataIndex: "count",
          customCell: () => ({ rowSpan: kind === "overlap" ? 2 : 1 }),
        },
      ];
      expect(() =>
        tableToSheet({
          sheetName: "非法合并",
          columns,
          tableData: [
            { name: "A", count: 1 },
            { name: "B", count: 2 },
          ],
        }),
      ).toThrow(/row\[0\].*column/);
    },
  );

  // 隐藏列不参与导出，也不再作为 body 合并锚点参与 span 计算。
  it("filters hidden merge anchors before body conversion", () => {
    const result = tableToSheet({
      sheetName: "隐藏锚点",
      columns: [
        {
          dataIndex: "name",
          visible: false,
          customCell: () => ({ colSpan: 2 }),
        },
        { dataIndex: "count" },
      ],
      tableData: [{ name: "A", count: 1 }],
    });
    expect(result.headers).toEqual([[""]]);
    expect(result.rows).toEqual([[1]]);
    expect(result.merges).toEqual([]);
  });

  // 空数据保留表头，空列不恢复隐藏列；转换不修改调用方数组或记录。
  it("handles empty exports and preserves input", () => {
    // 冻结记录可暴露意外写入，列快照检查结构和导出配置不被修改。
    const record = Object.freeze({ name: "A", count: 0 });
    const columns: DmTableColumn<RecordItem>[] = [
      { title: "名称", dataIndex: "name" },
    ];
    const before = structuredClone(columns);
    // 空行集仍输出表头，空列集则返回真正空的 Sheet。
    expect(
      tableToSheet({ sheetName: "空数据", columns, tableData: [] }).headers,
    ).toEqual([["名称"]]);
    expect(
      tableToSheet({ sheetName: "空列", columns: [], tableData: [record] })
        .rows,
    ).toEqual([]);
    tableToSheet({ sheetName: "不变", columns, tableData: [record] });
    expect(columns).toEqual(before);
  });

  // 普通表格的快速路径仍需保留输入顺序、格式化和最后一个单元格。
  it("converts 1000 records and 20 columns without dropping data", () => {
    // 字段名按列递增，最后一格可发现跳列、截断和重排。
    const columns: DmTableColumn<Record<string, number>>[] = Array.from(
      { length: 20 },
      (_, x) => ({
        title: `列${x}`,
        dataIndex: `field${x}`,
        width: 145,
      }),
    );
    const tableData = Array.from({ length: 1000 }, (_, y) =>
      Object.fromEntries(
        Array.from({ length: 20 }, (_, x) => [`field${x}`, y * 20 + x]),
      ),
    );
    const started = performance.now();
    const result = tableToSheet({ sheetName: "规模", columns, tableData });
    // 仅记录转换耗时，不把随设备波动的时间写成断言。
    console.info(
      `tableToSheet 1000x20: ${(performance.now() - started).toFixed(2)}ms`,
    );
    expect(result.rows).toHaveLength(1000);
    // 不用耗时上限断言，验证真实数据完整性即可避免设备相关失败。
    expect(result.rows[999]?.[19]).toBe(19999);
    expect(result.columnWidths).toEqual(Array(20).fill(20));
    // 合并列表为空，普通表格不能为了快速路径意外生成合并。
    expect(result.merges).toEqual([]);
  });

  // customCell 失败时不能吞掉错误或继续使用不完整的合并配置。
  it("preserves customCell error causes", () => {
    // 此异常与 formatter 路径独立，避免只保护其中一种回调。
    const cause = new Error("cell callback failed");
    // 只提供 customCell，确保错误确实来自合并提取而非格式化。
    expect(() =>
      tableToSheet<RecordItem>({
        sheetName: "异常",
        columns: [
          {
            customCell: () => {
              throw cause;
            },
          },
        ],
        tableData: [{ name: "A", count: 1 }],
      }),
    ).toThrow(expect.objectContaining({ cause }));
  });
});
