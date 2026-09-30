export type PerformanceExportRow = Record<string, string | number>;

export type PerformanceExportColumn = {
  key: string;
  label: string;
  unit?: string;
};

export type PerformanceExportSheet = {
  name: string;
  columns: PerformanceExportColumn[];
  rows: PerformanceExportRow[];
};

/** 转义 SpreadsheetML 文本，避免成员名称等内容破坏工作簿结构。 */
function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** 将单位移动到列名后，生成与界面中文字段一致的导出表头。 */
export function getPerformanceExportHeader(
  column: PerformanceExportColumn,
): string {
  return column.unit ? `${column.label}（${column.unit}）` : column.label;
}

/** 去除展示值末尾的单位，并尽量转换为 Excel 可计算的数值。 */
export function normalizePerformanceExportValue(
  value: string | number,
  unit?: string,
): string | number {
  if (typeof value === "number") return value;

  const normalized =
    unit && value.endsWith(unit)
      ? value.slice(0, -unit.length).trim()
      : value.trim();
  const numericValue = Number(normalized);
  return normalized !== "" && Number.isFinite(numericValue)
    ? numericValue
    : normalized;
}

/** 生成单个 SpreadsheetML 单元格，并保留数字类型供 Excel 继续计算。 */
function createCell(value: string | number): string {
  const type = typeof value === "number" ? "Number" : "String";
  return `<Cell><Data ss:Type="${type}">${escapeXml(String(value))}</Data></Cell>`;
}

/** 生成工作表 XML；列顺序严格沿用当前列表列定义。 */
function createWorksheet(sheet: PerformanceExportSheet): string {
  const header = sheet.columns
    .map((column) => createCell(getPerformanceExportHeader(column)))
    .join("");
  const rows = sheet.rows
    .map((row) => {
      const cells = sheet.columns
        .map((column) =>
          createCell(
            normalizePerformanceExportValue(row[column.key] ?? "", column.unit),
          ),
        )
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");
  return `<Worksheet ss:Name="${escapeXml(sheet.name)}"><Table><Row>${header}</Row>${rows}</Table></Worksheet>`;
}

/** 生成包含标注、质检两个 Sheet 的 Excel 2003 XML 工作簿。 */
export function buildPerformanceWorkbook(
  sheets: PerformanceExportSheet[],
): string {
  const worksheets = sheets.map(createWorksheet).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${worksheets}</Workbook>`;
}
