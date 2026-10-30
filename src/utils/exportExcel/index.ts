import { downloadBuffer } from "@/utils/download";
import { generateExcelBuffer } from "@/utils/exportExcel/core";
import { tableToSheet } from "@/utils/exportExcel/table";
import type { TableSheetOptions } from "@/utils/exportExcel/types";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** 通用 Excel 文件名的默认后缀，已带 .xlsx 时不重复添加。 */
function normalizeFileName(fileName: string): string {
  const normalized = fileName.trim();
  if (!normalized) throw new Error("fileName must not be blank");
  return /\.xlsx$/i.test(normalized) ? normalized : `${normalized}.xlsx`;
}

/** 将一个或多个 Table 转成 Sheet、生成 XLSX 并触发浏览器下载。 */
export async function exportTableExcel<T extends object>(options: {
  fileName: string;
  sheets: readonly TableSheetOptions<T>[];
}): Promise<void> {
  const sheetOptions = options.sheets.map((sheet) => tableToSheet(sheet));
  const bytes = await generateExcelBuffer(sheetOptions);
  downloadBuffer(bytes, normalizeFileName(options.fileName), XLSX_MIME);
}

/** 直接下载已准备好的 core Sheet 配置，Table 入口复用同一文件协议。 */
export async function exportExcel(options: {
  fileName: string;
  sheets: Parameters<typeof generateExcelBuffer>[0];
}): Promise<void> {
  const bytes = await generateExcelBuffer(options.sheets);
  downloadBuffer(bytes, normalizeFileName(options.fileName), XLSX_MIME);
}

export type { ExportTableExcelOptions } from "@/utils/exportExcel/types";
export type * from "@/utils/exportExcel/types";
export { generateExcelBuffer } from "@/utils/exportExcel/core";
export { filterExcelColumns, tableToSheet } from "@/utils/exportExcel/table";
