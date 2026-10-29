import type { Style } from "exceljs";
import type { DmTableColumn } from "@/components/Table/types";

/** 核心只接收稳定的原始值，字符串始终作为文本而非公式写入。 */
export type ExcelCellValue = string | number | boolean | null | undefined;

/** 从 0 开始的列、行坐标；核心统一转换为 Excel 的 1 起始坐标。 */
export type ExcelPoint = readonly [x: number, y: number];

/** 单元格样式覆盖区域样式，value 与简写单元格使用相同的值约束。 */
export interface ExcelCellOptions {
  value: ExcelCellValue;
  style?: Partial<Style>;
}

export type ExcelCellInput = ExcelCellValue | ExcelCellOptions;

/** 相对于 origin 的包含端点矩形，覆盖表头和数据区域。 */
export type ExcelMergeRange = readonly [start: ExcelPoint, end: ExcelPoint];

/** 表头与数据连续写入；列宽采用 Excel 单位，行高采用 point。 */
export interface ExcelSheetOptions {
  sheetName: string;
  headers?: readonly (readonly ExcelCellInput[])[];
  rows: readonly (readonly ExcelCellInput[])[];
  origin?: ExcelPoint;
  merges?: readonly ExcelMergeRange[];
  columnWidths?: readonly (number | undefined)[];
  headerStyle?: Partial<Style>;
  bodyStyle?: Partial<Style>;
  headerRowHeight?: number;
  bodyRowHeight?: number;
}

/** 文件名由后续下载入口处理，core 只消费 sheets。 */
export interface ExportExcelOptions {
  fileName: string;
  sheets: readonly ExcelSheetOptions[];
}

/** 使用调用方传入的列顺序与记录，样式和起点透传核心；不接收原始矩阵或手写合并。 */
export interface TableSheetOptions<RecordType extends object>
  extends Omit<ExcelSheetOptions, "headers" | "rows" | "merges"> {
  columns: readonly DmTableColumn<RecordType>[];
  tableData: readonly RecordType[];
}

/** Table 组合导出配置；一个文件可以包含多个已转换的 Table Sheet。 */
export interface ExportTableExcelOptions {
  fileName: string;
  sheets: readonly TableSheetOptions<Record<string, unknown>>[];
}
