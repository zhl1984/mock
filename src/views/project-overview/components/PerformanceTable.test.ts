import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { DATE_FORMAT } from "@/constants/date";
import {
  ANNOTATION_PERFORMANCE_ROWS,
  createDefaultPerformanceRange,
  toAnnotationPerformanceRows,
} from "@/views/project-overview/performance";
import PerformanceTable from "@/views/project-overview/components/PerformanceTable.vue";

vi.mock("@/utils/exportExcel", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/exportExcel")>();
  return {
    ...actual,
    // 只替换下载入口，列过滤仍走真实实现。
    exportTableExcel: vi.fn(),
  };
});

const units = {
  hours: "h",
  minutes: "m",
  efficiency: "样本/小时",
  percent: "%",
};

let unmount: (() => void) | undefined;

beforeAll(() => {
  // jsdom 没有 matchMedia，表格挂载时 Ant Design 会读取断点。
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
});

afterEach(() => {
  unmount?.();
  unmount = undefined;
  vi.clearAllMocks();
});

/** 复制设计行并改成员标识，用来超过表格默认每页条数。 */
function createAnnotationRows(count: number) {
  const source = ANNOTATION_PERFORMANCE_ROWS[0];
  if (!source) throw new Error("missing annotation fixture");
  return toAnnotationPerformanceRows(
    Array.from({ length: count }, (_, index) => ({
      ...source,
      memberId: `member-${index}`,
      memberName: `成员${index}`,
    })),
    units,
  );
}

describe("绩效表导出", () => {
  it("下载全部列和全部已加载行，不按当前页截断", async () => {
    const { exportTableExcel } = await import("@/utils/exportExcel");
    // 默认页大小是 20。超过一页时，若误用当前页参数，这里会少 5 行。
    const rows = createAnnotationRows(25);
    const host = document.createElement("div");
    const app = createApp(PerformanceTable, {
      kind: "annotation",
      rows,
    });
    app.use(i18n);
    app.use(Antd);
    app.mount(host);
    unmount = () => app.unmount();
    await nextTick();

    // 接口没有结果准确率，标注表默认不画出该列；样本通过率仍保留。
    expect(host.textContent).toContain("样本通过率");
    expect(host.textContent).not.toContain("结果准确率");

    host
      .querySelector<HTMLButtonElement>('button[aria-label="导出 Excel"]')
      ?.click();
    await nextTick();

    // 文件名带当前页签默认区间，区间按今天推导，避免跟运行日期漂移。
    const [start, end] = createDefaultPerformanceRange();
    const fileName = `绩效概览-标注-${start.format(DATE_FORMAT)}~${end.format(DATE_FORMAT)}`;

    expect(exportTableExcel).toHaveBeenCalledWith({
      fileName,
      sheets: [
        {
          sheetName: fileName,
          columns: expect.arrayContaining([
            expect.objectContaining({ dataIndex: "memberName" }),
            expect.objectContaining({ dataIndex: "samplePassRate" }),
          ]),
          tableData: rows,
        },
      ],
    });
    const sheets = vi.mocked(exportTableExcel).mock.lastCall?.[0].sheets;
    // 导出成员和 15 个标注指标，移除的列也不进入工作表。
    expect(sheets?.[0]?.columns).toHaveLength(16);
    expect(sheets?.[0]?.columns).not.toContainEqual(
      expect.objectContaining({ dataIndex: "resultAccuracy" }),
    );
    expect(sheets?.[0]?.tableData).toHaveLength(25);
    // 导出表头补单位，数量列维持纯列名。
    const exportTitles = Object.fromEntries(
      (sheets?.[0]?.columns ?? []).map((column) => [
        String(column.key),
        column.excel && column.excel !== false ? column.excel.title : undefined,
      ]),
    );
    expect(exportTitles.sampleCount).toBeUndefined();
    expect(exportTitles.durationHours).toBe("标注时长(h)");
    expect(exportTitles.averageMinutes).toBe("平均标注时长(m)");
    expect(exportTitles.efficiency).toBe("标注效率(样本/小时)");
    expect(exportTitles.samplePassRate).toBe("样本通过率(%)");
  });
});
