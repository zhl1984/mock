import { downloadBuffer } from "@/utils/download";
import { generateExcelBuffer } from "@/utils/exportExcel/core";
import { exportTableExcel } from "@/utils/exportExcel";
import type { DmTableColumn } from "@/components/Table/types";
import type { ExcelSheetOptions } from "@/utils/exportExcel/types";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Demo 独立于业务语言包，集中维护示例数据及反馈文案。 */
const text = {
  generating: "正在生成，请稍候……",
  complete: "已触发浏览器下载，请检查下载文件。",
  failed: "导出失败：",
};

/** 手动设置多级表头与合并，验证 core 不依赖 Table 转换即可使用。 */
function createSampleSheets(): ExcelSheetOptions[] {
  return [
    {
      sheetName: "任务明细",
      origin: [1, 2],
      headers: [
        ["任务信息", "", "", "说明"],
        ["项目", "任务", "数量", ""],
      ],
      rows: [
        [
          "项目 A",
          "任务一",
          {
            value: 1234.5,
            style: { numFmt: "#,##0.00", font: { bold: true } },
          },
          "2026-10-28",
        ],
        [null, "任务二", 0, false],
        [
          "项目 B",
          {
            value: "单元格样式覆盖",
            style: {
              font: { color: { argb: "FF1677FF" } },
              alignment: { wrapText: true },
            },
          },
          12,
          null,
        ],
      ],
      merges: [
        [
          [0, 0],
          [2, 0],
        ],
        [
          [3, 0],
          [3, 1],
        ],
        [
          [0, 2],
          [0, 3],
        ],
      ],
      columnWidths: [20, 30, 18, 24],
    },
    {
      sheetName: "统计",
      headers: [["项目", "任务数"]],
      rows: [
        ["项目 A", 2],
        ["项目 B", 1],
      ],
      columnWidths: [24, 18],
    },
  ];
}

/** 输入数据在计时前构建，固定序列便于核验末行末列没有截断。 */
function createPerformanceSheets(): ExcelSheetOptions[] {
  return [
    {
      sheetName: "1000行20列",
      headers: [Array.from({ length: 20 }, (_, index) => `列 ${index + 1}`)],
      rows: Array.from({ length: 1000 }, (_, y) =>
        Array.from({ length: 20 }, (_, x) => y * 20 + x),
      ),
    },
  ];
}

interface DemoTableRow {
  project: string;
  task: string;
  count: number;
  status: string;
  hiddenCode: string;
}

/** 使用真实 DmTable 列配置，覆盖分组、隐藏列、formatter 和多 Sheet 组合。 */
function createTableExportOptions() {
  const columns: DmTableColumn<DemoTableRow>[] = [
    {
      title: "任务信息",
      children: [
        { title: "项目", dataIndex: "project", width: 130 },
        { title: "任务", dataIndex: "task", width: "180px" },
      ],
    },
    { title: "数量", dataIndex: "count", width: 90 },
    {
      title: "状态",
      dataIndex: "status",
      excel: {
        title: "导出状态",
        formatter: ({ cellValue, record, column }) =>
          `${record.task} / ${String(cellValue)} / ${String(column.dataIndex)}`,
      },
    },
    { title: "内部编码", dataIndex: "hiddenCode", visible: false },
    { title: "操作", excel: false },
  ];
  const tableData: DemoTableRow[] = [
    {
      project: "项目 A",
      task: "任务一",
      count: 12,
      status: "进行中",
      hiddenCode: "A-01",
    },
    {
      project: "项目 A",
      task: "任务二",
      count: 0,
      status: "已完成",
      hiddenCode: "A-02",
    },
  ];
  return {
    fileName: "Excel-core-DmTable-组合",
    sheets: [
      { sheetName: "Table 任务", columns, tableData },
      {
        sheetName: "Table 统计",
        columns: [
          { title: "项目", dataIndex: "project" },
          { title: "总数", dataIndex: "count" },
        ],
        tableData,
      },
    ],
  };
}

/** 只查找当前 Demo 的元素，缺失时直接报告错误，不静默跳过交互绑定。 */
function getElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type))
    throw new Error(`Missing demo element: ${id}`);
  return element;
}

const status = getElement("status", HTMLParagraphElement);
const sampleButton = getElement("sample", HTMLButtonElement);
const tableButton = getElement("table", HTMLButtonElement);
const performanceButton = getElement("performance", HTMLButtonElement);
let exporting = false;

/** 生成与下载走真实实现；统一控制重复提交并在 finally 恢复按钮。 */
async function handleExport(
  createSheets: () => ExcelSheetOptions[],
  fileName: string,
): Promise<void> {
  // 生成期间阻止两种样例并发占用主线程和内存。
  if (exporting) return;
  exporting = true;
  sampleButton.disabled = true;
  tableButton.disabled = true;
  performanceButton.disabled = true;
  status.textContent = text.generating;
  try {
    // 等待一次任务调度，让浏览器有机会更新按钮状态；不代表生成过程无阻塞。
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const sheets = createSheets();
    const started = performance.now();
    const bytes = await generateExcelBuffer(sheets);
    const elapsed = performance.now() - started;
    downloadBuffer(bytes, fileName, XLSX_MIME);
    status.textContent = `${text.complete}\n生成耗时：${elapsed.toFixed(1)} ms\n文件大小：${(bytes.byteLength / 1024).toFixed(1)} KiB`;
  } catch (error: unknown) {
    // Demo 不隐藏错误原因，便于定位生成或浏览器下载失败。
    status.textContent =
      text.failed + (error instanceof Error ? error.message : String(error));
  } finally {
    exporting = false;
    sampleButton.disabled = false;
    tableButton.disabled = false;
    performanceButton.disabled = false;
  }
}

sampleButton.addEventListener("click", () => {
  void handleExport(createSampleSheets, "Excel-core-样式验收.xlsx");
});
tableButton.addEventListener("click", () => {
  if (exporting) return;
  exporting = true;
  sampleButton.disabled = true;
  tableButton.disabled = true;
  performanceButton.disabled = true;
  status.textContent = text.generating;
  void exportTableExcel(createTableExportOptions())
    .then(() => {
      status.textContent = `${text.complete}\n已通过 Table 组合入口下载。`;
    })
    .catch((error: unknown) => {
      status.textContent =
        text.failed + (error instanceof Error ? error.message : String(error));
    })
    .finally(() => {
      exporting = false;
      sampleButton.disabled = false;
      tableButton.disabled = false;
      performanceButton.disabled = false;
    });
});
performanceButton.addEventListener("click", () => {
  void handleExport(createPerformanceSheets, "Excel-core-1000行20列.xlsx");
});
