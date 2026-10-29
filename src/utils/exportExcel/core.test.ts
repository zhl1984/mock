// @vitest-environment node
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { generateExcelBuffer } from "@/utils/exportExcel/core";
import type {
  ExcelCellValue,
  ExcelSheetOptions,
} from "@/utils/exportExcel/types";

/** 回读真实文件，避免只验证内存工作簿或内部方法调用。 */
async function readSheets(sheets: readonly ExcelSheetOptions[]) {
  const bytes = await generateExcelBuffer(sheets);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes);
  // 断言反序列化结果，覆盖生成阶段和实际文件格式两侧。
  return workbook;
}

describe("Excel core", () => {
  // 无显式样式也应生成清晰报表；基础样式不能丢失或改变数字的原始类型。
  it("applies the shared report theme and default row heights", async () => {
    const sheet = (
      await readSheets([
        {
          sheetName: "默认主题",
          headers: [["名称", "数量"]],
          rows: [["任务", 42]],
        },
      ])
    ).worksheets[0]!;
    const header = sheet.getCell("A1");
    const body = sheet.getCell("B2");
    expect(header.font).toMatchObject({
      name: "等线",
      size: 11,
      bold: true,
      color: { argb: "FF243247" },
    });
    expect(header.fill).toMatchObject({
      type: "pattern",
      fgColor: { argb: "FFEAF2FF" },
    });
    expect(header.alignment).toMatchObject({
      horizontal: "center",
      vertical: "middle",
    });
    expect(body.fill).toMatchObject({
      type: "pattern",
      fgColor: { argb: "FFFFFFFF" },
    });
    expect(body.border.bottom).toMatchObject({
      style: "thin",
      color: { argb: "FFD9E2EF" },
    });
    expect(body.alignment.horizontal).toBeUndefined();
    expect(body.value).toBe(42);
    expect(sheet.getRow(1).height).toBe(28);
    expect(sheet.getRow(2).height).toBe(22);
  });
  // 删除 origin 偏移或错误连接表头和数据会导致真实坐标变化。
  it("writes multiple sheets with offset, ragged rows and native value types", async () => {
    const date = "2026-10-28 10:30:00";
    // 表体比表头宽，防止按表头列数截断业务数据。
    const workbook = await readSheets([
      {
        sheetName: "任务",
        origin: [2, 3],
        headers: [["名称", "数量"]],
        rows: [["=SUM(A1)", 0, false, date, null, undefined], ["短行"]],
      },
      { sheetName: "无表头", rows: [[42]] },
      { sheetName: "空表", rows: [] },
      { sheetName: "只有表头", headers: [["标题"]], rows: [] },
    ]);
    const sheet = workbook.worksheets[0]!;
    // 空 Sheet 和只有表头的 Sheet 也应保留在原有顺序中。
    expect(workbook.worksheets.map((item) => item.name)).toEqual([
      "任务",
      "无表头",
      "空表",
      "只有表头",
    ]);
    expect(sheet.getCell("C4").value).toBe("名称");
    // 等号开头的用户文本不能误转成公式。
    expect(sheet.getCell("C5").value).toBe("=SUM(A1)");
    expect(sheet.getCell("C5").type).toBe(ExcelJS.ValueType.String);
    // 假值区别于缺失值，不能通过逻辑或统一回退为空。
    expect(sheet.getCell("D5").value).toBe(0);
    expect(sheet.getCell("E5").value).toBe(false);
    expect(sheet.getCell("F5").value).toEqual(date);
    expect(sheet.getCell("G5").value).toBeNull();
    expect(sheet.getCell("H5").value).toBeNull();
    expect(sheet.getCell("C6").value).toBe("短行");
    expect(workbook.worksheets[1]!.getCell("A1").value).toBe(42);
    expect(workbook.worksheets[3]!.getCell("A1").value).toBe("标题");
  });

  // 区域样式与单元格样式需组合，且不能将调用方对象交给 ExcelJS 修改。
  it("combines styles and applies explicit sizes without mutating input", async () => {
    const sheets: ExcelSheetOptions[] = [
      {
        sheetName: "样式",
        origin: [1, 1],
        headers: [["标题"]],
        rows: [
          [{ value: 1.25, style: { font: { bold: true }, numFmt: "0.00" } }],
        ],
        headerStyle: { font: { color: { argb: "FF123456" } } },
        bodyStyle: {
          font: { name: "Arial", italic: true },
          alignment: { horizontal: "right" },
        },
        columnWidths: [24],
        headerRowHeight: 30,
        bodyRowHeight: 22,
      },
    ];
    const before = structuredClone(sheets);
    const sheet = (await readSheets(sheets)).worksheets[0]!;
    expect(sheet.getCell("B2").font).toMatchObject({
      bold: true,
      color: { argb: "FF123456" },
    });
    expect(sheet.getCell("B3").font).toMatchObject({
      name: "Arial",
      italic: true,
      bold: true,
    });
    expect(sheet.getCell("B3").alignment.horizontal).toBe("right");
    expect(sheet.getCell("B3").numFmt).toBe("0.00");
    // 尺寸偏移与数据偏移必须一致，不能误写到前面的空白行列。
    expect(sheet.getColumn(2).width).toBe(24);
    expect(sheet.getRow(2).height).toBe(30);
    expect(sheet.getRow(3).height).toBe(22);
    // 深层样式和数据均保持原状，确保相同配置能够重复使用。
    expect(sheets).toEqual(before);
  });

  // 合并时容易重复加 origin 或用被覆盖值替换锚点。
  it("merges headers and body at relative coordinates, preserving styles", async () => {
    const sheet = (
      await readSheets([
        {
          sheetName: "合并",
          origin: [1, 2],
          headers: [
            ["分组", "忽略"],
            ["甲", "乙"],
          ],
          rows: [
            [{ value: "锚点", style: { font: { bold: true } } }, "右侧"],
            ["覆盖", "末行"],
          ],
          merges: [
            // 表头、表体分别设置合并，验证偏移只应用一次。
            [
              [0, 0],
              [1, 0],
            ],
            [
              [0, 2],
              [0, 3],
            ],
            // 单格范围不应影响相邻合并及原始内容。
            [
              [1, 3],
              [1, 3],
            ],
          ],
        },
      ])
    ).worksheets[0]!;
    expect(sheet.getCell("C3").master.address).toBe("B3");
    expect(sheet.getCell("C3").value).toBe("分组");
    // 被覆盖值不能替换锚点，否则用户会看到错误的合并内容。
    expect(sheet.getCell("B6").master.address).toBe("B5");
    expect(sheet.getCell("B6").value).toBe("锚点");
    expect(sheet.getCell("B5").font.bold).toBe(true);
    expect(sheet.getCell("C6").value).toBe("末行");
  });

  // 默认宽度不应扩散到 origin 之前，数字格式仅在显式配置时应用。
  it("uses default widths while honoring explicit numeric formats", async () => {
    // 原始数字与显式格式数字保持同一类型，不由 core 自动格式化。
    const sheet = (
      await readSheets([
        {
          sheetName: "默认值",
          origin: [2, 0],
          rows: [[42.25, { value: 42.25, style: { numFmt: "0.00" } }, ""]],
        },
      ])
    ).worksheets[0]!;
    expect(sheet.getColumn(3).width).toBe(20);
    expect(sheet.getCell("C1").value).toBe(42.25);
    expect(sheet.getCell("D1").numFmt).toBe("0.00");
    expect(sheet.getCell("E1").value).toBe("");
  });

  // 非法配置应在输出文件前被拒绝，而非截断、修复或生成损坏文件。
  it.each([
    // 提前拒绝 Excel 会截断、修复或拒绝的名字。
    { sheetName: "", rows: [] },
    { sheetName: "bad/name", rows: [] },
    { sheetName: "a".repeat(32), rows: [] },
    { sheetName: "'name", rows: [] },
    // origin 和完整数据尺寸共同决定是否越界。
    { sheetName: "位置", rows: [[1]], origin: [-1, 0] },
    { sheetName: "位置", rows: [[1]], origin: [0.5, 0] },
    { sheetName: "边界", rows: [[1, 2]], origin: [16383, 0] },
    { sheetName: "边界", rows: [[1]], origin: [0, 1048576] },
    // 无效尺寸不应默默使用默认值掩盖配置错误。
    { sheetName: "宽度", rows: [[1]], columnWidths: [256] },
    { sheetName: "宽度", rows: [[1]], columnWidths: [0] },
    { sheetName: "高度", rows: [[1]], bodyRowHeight: -1 },
    { sheetName: "高度", rows: [[1]], headerRowHeight: Infinity },
    {
      sheetName: "合并",
      rows: [[1]],
      merges: [
        [
          [0, 0],
          [1, 0],
        ],
      ],
    },
    {
      sheetName: "合并",
      rows: [[1, 2]],
      merges: [
        [
          [1, 0],
          [0, 0],
        ],
      ],
    },
    {
      sheetName: "合并",
      rows: [[1, 2]],
      merges: [
        [
          [0, 0],
          [1, 0],
        ],
        [
          [0, 0],
          [1, 0],
        ],
      ],
    },
    { sheetName: "值", rows: [[NaN]] },
  ] satisfies ExcelSheetOptions[])(
    "rejects invalid sheet options: %j",
    async (sheet) => {
      await expect(generateExcelBuffer([sheet])).rejects.toThrow(/sheet/i);
    },
  );

  it("rejects empty workbooks and case-insensitive duplicate sheet names", async () => {
    await expect(generateExcelBuffer([])).rejects.toThrow(/sheets/i);
    await expect(
      generateExcelBuffer([
        { sheetName: "Report", rows: [] },
        { sheetName: "report", rows: [] },
      ]),
    ).rejects.toThrow(/report/i);
  });

  // 共享样式不能改变不同原始值的类型。
  it("preserves primitive types sharing the same style reference", async () => {
    // 同一引用横跨不同值类型，缓存不能按首次出现的类型复用格式。
    const style = { font: { bold: true } };
    const sheet = (
      await readSheets([
        {
          sheetName: "共享样式",
          rows: [
            [
              { value: 42, style },
              { value: "2026-10-28", style },
              { value: 43, style },
            ],
          ],
        },
      ])
    ).worksheets[0]!;
    expect(sheet.getCell("A1").value).toBe(42);
    // 预先格式化的日期必须继续作为文本写入。
    expect(sheet.getCell("B1").value).toBe("2026-10-28");
    expect(sheet.getCell("C1").value).toBe(43);
    expect(sheet.getCell("C1").font.bold).toBe(true);
    // 缓存只持有内部样式，不能改写开发者共享的配置对象。
    expect(style).toEqual({ font: { bold: true } });
  });

  // 模拟未遵守 TypeScript 契约的调用，非原始值应被通用值校验拒绝。
  it.each([new Date("2026-10-28"), [], { name: "unsupported" }])(
    "rejects unsupported object values: %j",
    async (value) => {
      // 仅测试边界处断言非法输入，生产类型仍禁止传入对象值。
      await expect(
        generateExcelBuffer([
          {
            sheetName: "非法值",
            rows: [[value as unknown as ExcelCellValue]],
          },
        ]),
      ).rejects.toThrow(/cell\[0,0\]/);
    },
  );

  // 同行区间需要排序；纵向覆盖不能误跳过不属于合并的间隔列。
  it("handles unsorted row intervals and preserves covered-cell styles", async () => {
    // 输入先放右侧矩形，确保实现不依赖开发者按列排序。
    const sheet = (
      await readSheets([
        {
          sheetName: "区间",
          rows: [
            ["左", "覆盖", "间隔", "右", "覆盖"],
            ["覆盖", "覆盖", "末行", "覆盖", "覆盖"],
          ],
          bodyStyle: { font: { italic: true } },
          merges: [
            [
              [3, 0],
              [4, 1],
            ],
            [
              [0, 0],
              [1, 1],
            ],
          ],
        },
      ])
    ).worksheets[0]!;
    expect(sheet.getCell("E2").master.address).toBe("D1");
    // 第二行的覆盖区间之间仍有未合并列，不能连续跳过。
    expect(sheet.getCell("B2").master.address).toBe("A1");
    expect(sheet.getCell("C2").value).toBe("末行");
    // 被覆盖单元格仍需保留样式，不能为减少写入而全部忽略。
    expect(sheet.getCell("B2").font.italic).toBe(true);
  });

  // 冲突检查须覆盖跨行交集，不只是比较相同起始行的范围。
  it("rejects overlaps between rectangles starting on different rows", async () => {
    // 两区域仅在端点所在行列交叉，仍属于非法重叠。
    await expect(
      generateExcelBuffer([
        {
          sheetName: "交叉",
          rows: [
            [1, 2, 3],
            [4, 5, 6],
            [7, 8, 9],
          ],
          merges: [
            [
              [0, 0],
              [1, 1],
            ],
            [
              [1, 1],
              [2, 2],
            ],
          ],
        },
      ]),
    ).rejects.toThrow(/merges/);
  });

  // 用实际业务规模防止只写入前一部分数据或发生行列错位。
  it("exports all 1,000 rows and 20 columns", async () => {
    // 每格数字包含行列信息，末端值能够发现截断或错位。
    const rows = Array.from({ length: 1000 }, (_, y) =>
      Array.from({ length: 20 }, (_, x) => y * 20 + x),
    );
    const sheet = (await readSheets([{ sheetName: "规模", rows }]))
      .worksheets[0]!;
    expect(sheet.rowCount).toBe(1000);
    // 回读实际文件后验证矩形末端，避免只检查输入数组长度。
    expect(sheet.getCell("T1000").value).toBe(19999);
  });
});
