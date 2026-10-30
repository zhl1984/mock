import type { Style, Workbook, Worksheet } from "exceljs";
import { cloneDeep, merge } from "@/utils/lodash";
import type {
  ExcelCellInput,
  ExcelCellOptions,
  ExcelCellValue,
  ExcelPoint,
  ExcelSheetOptions,
} from "@/utils/exportExcel/types";

const MAX_COLUMNS = 16384;
const MAX_ROWS = 1048576;
// 工作簿字体固定，不继承页面深浅色主题。
const DEFAULT_STYLE: Partial<Style> = {
  font: { name: "等线", size: 11, color: { argb: "FF243247" } },
  alignment: { vertical: "middle" },
  fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } },
  border: {
    top: { style: "thin", color: { argb: "FFD9E2EF" } },
    bottom: { style: "thin", color: { argb: "FFD9E2EF" } },
    left: { style: "thin", color: { argb: "FFD9E2EF" } },
    right: { style: "thin", color: { argb: "FFD9E2EF" } },
  },
};
const HEADER_STYLE: Partial<Style> = {
  font: { bold: true },
  alignment: { horizontal: "center" },
  fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF2FF" } },
};

/** 单行合并覆盖区间，只有首行的起始列是需要写值的锚点。 */
interface MergeInterval {
  start: number;
  end: number;
  hasAnchor: boolean;
  mergeIndex: number;
}

/** 内部预处理结果：保留调用配置、默认起点、矩形宽度与排序合并区间，供写入阶段复用。 */
interface PreparedSheet {
  options: ExcelSheetOptions;
  origin: ExcelPoint;
  width: number;
  intervals: Map<number, MergeInterval[]>;
}

/** 给配置错误附加 Sheet 和字段位置，供页面记录或转换成用户提示。 */
function invalid(sheetName: string, field: string, reason: string): never {
  throw new Error(`Sheet ${JSON.stringify(sheetName)} ${field}: ${reason}`);
}

/** 坐标仅允许非负整数；先限制索引再转换为 Excel 的 1 起始坐标。 */
function validPoint(point: ExcelPoint): boolean {
  return (
    point.length === 2 &&
    point.every((value) => Number.isInteger(value) && value >= 0)
  );
}

/** 尺寸必须为有限正数，防止无效值进入生成的 XML。 */
function validSize(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** 校验 Sheet 名、尺寸和合并规则，生成不依赖 ExcelJS 的布局信息。 */
function prepareSheet(
  options: ExcelSheetOptions,
  names: Set<string>,
): PreparedSheet {
  const { sheetName, headers = [], rows, origin = [0, 0] } = options;
  // Excel 会截断或拒绝部分名字，因此由工具提前拒绝，避免名字被静默更改。
  if (
    !sheetName.trim() ||
    sheetName.length > 31 ||
    /[*?:/\\[\]]/.test(sheetName) ||
    Array.from(sheetName).some((character) => character.charCodeAt(0) < 32) ||
    /^'|'$/.test(sheetName)
  ) {
    invalid(sheetName, "sheetName", "invalid worksheet name");
  }
  const normalizedName = sheetName.toLowerCase();
  // Excel 名字不区分大小写，不能同时创建 Report 和 report。
  if (names.has(normalizedName)) {
    invalid(sheetName, "sheetName", "duplicate worksheet name");
  }
  names.add(normalizedName);
  // 仅读取行长度确定矩形，不扫描文本计算自动列宽。
  const width = [...headers, ...rows].reduce(
    (max, row) => Math.max(max, row.length),
    0,
  );
  const height = headers.length + rows.length;
  const configuredWidth = Math.max(width, options.columnWidths?.length ?? 0);
  // 空 Sheet 仍需有合法 origin；显式宽度也不能越过最后一列。
  if (
    !validPoint(origin) ||
    origin[0] >= MAX_COLUMNS ||
    origin[1] >= MAX_ROWS ||
    origin[0] + configuredWidth > MAX_COLUMNS ||
    origin[1] + height > MAX_ROWS
  ) {
    invalid(
      sheetName,
      "origin",
      "position or sheet dimensions exceed Excel limits",
    );
  }
  options.columnWidths?.forEach((value, index) => {
    // undefined 留给默认宽度；显式尺寸不允许静默回退。
    if (value !== undefined && (!validSize(value) || value > 255)) {
      invalid(
        sheetName,
        `columnWidths[${index}]`,
        "expected width in (0, 255]",
      );
    }
  });
  for (const field of ["headerRowHeight", "bodyRowHeight"] as const) {
    const value = options[field];
    if (value !== undefined && !validSize(value)) {
      invalid(sheetName, field, "expected a finite positive height");
    }
  }

  // 按行记录连续范围，宽合并无需为每一列分配 Set 条目。
  const intervals = new Map<number, MergeInterval[]>();
  options.merges?.forEach(([start, end], index) => {
    if (
      !validPoint(start) ||
      !validPoint(end) ||
      start[0] > end[0] ||
      start[1] > end[1] ||
      end[0] >= width ||
      end[1] >= height
    ) {
      invalid(
        sheetName,
        `merges[${index}]`,
        "invalid or out-of-bounds rectangle",
      );
    }
    // 单单元格范围不产生合并，不参与冲突判定。
    if (start[0] === end[0] && start[1] === end[1]) return;
    for (let y = start[1]; y <= end[1]; y++) {
      const ranges = intervals.get(y) ?? [];
      ranges.push({
        start: start[0],
        end: end[0],
        hasAnchor: y === start[1],
        mergeIndex: index,
      });
      intervals.set(y, ranges);
    }
  });
  // 同行排序后只比较相邻区间，避免对所有矩形做两两比较。
  for (const ranges of intervals.values()) {
    ranges.sort((left, right) => left.start - right.start);
    for (let index = 1; index < ranges.length; index++) {
      if (ranges[index]!.start <= ranges[index - 1]!.end) {
        invalid(
          sheetName,
          `merges[${ranges[index]!.mergeIndex}]`,
          "overlapping merge rectangles",
        );
      }
    }
  }
  return { options, origin, width, intervals };
}

/** 区分原始值和带样式的包装配置，不转换调用方传入的内容。 */
function isCellOptions(input: ExcelCellInput): input is ExcelCellOptions {
  return input !== null && typeof input === "object" && "value" in input;
}

/** 拒绝不能稳定写入 XLSX 的值，错误位置使用相对于 origin 的 0 起始坐标。 */
function validateValue(
  value: ExcelCellValue,
  sheetName: string,
  x: number,
  y: number,
): void {
  const valid =
    value == null ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value));
  if (!valid)
    invalid(sheetName, `cell[${x},${y}]`, "unsupported or invalid cell value");
}

/** 深合并字体等结构，但将 fill 当作完整的联合类型替换，避免渐变数组被按下标合并。 */
function combineStyles(
  ...layers: (Partial<Style> | undefined)[]
): Partial<Style> {
  // 独立合并结果避免 ExcelJS 持有并修改调用方的嵌套样式引用。
  const result: Partial<Style> = {};
  for (const layer of layers) {
    if (!layer) continue;
    const { fill, ...properties } = layer;
    merge(result, properties);
    if (fill !== undefined) result.fill = cloneDeep(fill);
  }
  return result;
}

/** 每个区域独立缓存样式；缓存仅按引用命中，不逐格哈希样式内容。 */
function createStyleResolver(baseStyle: Partial<Style>) {
  const cache = new WeakMap<Partial<Style>, Partial<Style>>();
  /** 优先复用工作簿内部样式，局部覆盖只在该引用首次出现时深合并。 */
  return (customStyle?: Partial<Style>): Partial<Style> => {
    if (!customStyle) return baseStyle;
    let style = cache.get(customStyle);
    if (!style) {
      style = combineStyles(baseStyle, customStyle);
      cache.set(customStyle, style);
    }
    return style;
  };
}

/** 按区域写入完整矩形；短行补空，合并覆盖位置只应用样式不写值。 */
function writeRows(
  worksheet: Worksheet,
  layout: PreparedSheet,
  rows: readonly (readonly ExcelCellInput[])[],
  offset: number,
  baseStyle: Partial<Style>,
  rowHeight?: number,
): void {
  const { width, origin, options, intervals } = layout;
  // 无局部覆盖时，所有普通单元格共用该区域的内部样式对象。
  const resolveStyle = createStyleResolver(baseStyle);
  rows.forEach((values, rowIndex) => {
    const y = offset + rowIndex;
    const row = worksheet.getRow(origin[1] + y + 1);
    if (rowHeight !== undefined) row.height = rowHeight;
    const ranges = intervals.get(y);
    let rangeIndex = 0;
    for (let x = 0; x < width; x++) {
      const input = values[x];
      const config = isCellOptions(input) ? input : undefined;
      const value = config ? config.value : (input as ExcelCellValue);
      const cell = row.getCell(origin[0] + x + 1);
      cell.style = resolveStyle(config?.style);
      // 覆盖位置的值不会进入文件，也不需要访问或校验其中的业务内容。
      let range = ranges?.[rangeIndex];
      while (range && x > range.end) range = ranges?.[++rangeIndex];
      if (range && x >= range.start && (!range.hasAnchor || x !== range.start))
        continue;
      validateValue(value, options.sheetName, x, y);
      cell.value = value ?? null;
    }
  });
}

/** 添加一个 Sheet，并在值和样式写入后合并，保留区域内各单元格的样式。 */
function addSheet(workbook: Workbook, layout: PreparedSheet): void {
  const { options, width, origin } = layout;
  const { headers = [], rows } = options;
  const worksheet = workbook.addWorksheet(options.sheetName);
  // 列宽是整列属性，也必须包含 origin 的水平偏移。
  const columnCount = Math.max(width, options.columnWidths?.length ?? 0);
  for (let x = 0; x < columnCount; x++) {
    worksheet.getColumn(origin[0] + x + 1).width =
      options.columnWidths?.[x] ?? 20;
  }
  writeRows(
    worksheet,
    layout,
    headers,
    0,
    combineStyles(DEFAULT_STYLE, HEADER_STYLE, options.headerStyle),
    options.headerRowHeight ?? 28,
  );
  writeRows(
    worksheet,
    layout,
    rows,
    headers.length,
    combineStyles(DEFAULT_STYLE, options.bodyStyle),
    options.bodyRowHeight ?? 22,
  );
  options.merges?.forEach(([start, end]) => {
    if (start[0] === end[0] && start[1] === end[1]) return;
    // 普通合并会将锚点样式复制到覆盖区域，此处保留各格样式。
    worksheet.mergeCellsWithoutStyle(
      origin[1] + start[1] + 1,
      origin[0] + start[0] + 1,
      origin[1] + end[1] + 1,
      origin[0] + end[0] + 1,
    );
  });
}

/**
 * 将 Sheet 配置序列化为 XLSX 二进制；不下载、不访问业务接口、不修改输入。
 * 配置异常和加载/序列化异常向调用方传播，供后续下载入口统一处理。
 */
export async function generateExcelBuffer(
  sheets: readonly ExcelSheetOptions[],
): Promise<Uint8Array<ArrayBuffer>> {
  if (sheets.length === 0)
    throw new Error("sheets must contain at least one sheet");
  const names = new Set<string>();
  const layouts = sheets.map((sheet) => prepareSheet(sheet, names));
  // 仅在确实生成文件时加载大型依赖，普通工具入口保持轻量。
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  layouts.forEach((layout) => addSheet(workbook, layout));
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
