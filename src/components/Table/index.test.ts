import { createApp, nextTick, type PropType } from "vue";
import type { TableProps } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import DmAppTable from "./index.vue";
import message from "ant-design-vue/es/message";

// 组件验证数据编排，下载边界由工具函数测试覆盖。
vi.mock("@/utils/exportExcel", async () => ({
  filterExcelColumns: (await import("@/utils/exportExcel/table"))
    .filterExcelColumns,
  exportTableExcel: vi.fn(),
  exportExcel: vi.fn(),
}));

const { renderColumns, changeFilters } = vi.hoisted(() => ({
  renderColumns: vi.fn<(columns: TableProps["columns"]) => void>(),
  changeFilters: vi.fn<(filters: Record<string, unknown>) => void>(),
}));

// 仅替换原生渲染层，验证公共表格收到 change 后实际传给 a-table 的受控状态。
vi.mock("ant-design-vue/es", async (importOriginal) => {
  const original = await importOriginal<typeof import("ant-design-vue/es")>();
  const { defineComponent, h } = await import("vue");
  return {
    ...original,
    Table: defineComponent({
      props: {
        columns: {
          type: Array as PropType<TableProps["columns"]>,
          default: () => [],
        },
      },
      emits: ["change"],
      setup(props, { emit }) {
        changeFilters.mockImplementation((filters) =>
          emit("change", { current: 1, pageSize: 10 }, filters, {}),
        );
        return () => {
          renderColumns(props.columns);
          return h("div");
        };
      },
    }),
  };
});

let unmount: (() => void) | undefined;
afterEach(() => {
  unmount?.();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

/** 使用真实包装组件完成查询转换，关闭字段管理以隔离筛选行为。 */
async function mountTable(
  tableProps: Record<string, unknown> = {
    mode: "service",
    columnManager: false,
    dataSource: [],
    columns: [
      { key: "categoryId", filters: [{ text: "图像", value: "image" }] },
      { key: "modelMatched", filters: [{ text: "否", value: "false" }] },
      { key: "name", dmFilter: { type: "text" } },
    ],
  },
) {
  const host = document.createElement("div");
  const app = createApp(DmAppTable, tableProps);
  app.use(i18n);
  app.mount(host);
  unmount = () => app.unmount();
  await nextTick();
  return host;
}

/** 从原生表格最后一次接收的列配置读取筛选状态。 */
function filteredValues() {
  return renderColumns.mock.lastCall?.[0]?.map((column) =>
    "filteredValue" in column ? column.filteredValue : undefined,
  );
}

describe("表格筛选受控状态", () => {
  it.each([
    { label: "null", value: null },
    { label: "undefined", value: undefined },
    { label: "空数组", value: [] },
  ])("空筛选 $label 不产生虚假的选中项", async ({ value: empty }) => {
    await mountTable();
    changeFilters({ categoryId: ["image"], modelMatched: empty });
    await nextTick();
    expect(filteredValues()).toEqual([
      ["image"],
      empty === undefined ? null : empty,
      null,
    ]);
    changeFilters({ categoryId: empty, modelMatched: empty, name: "" });
    await nextTick();
    expect(filteredValues()).toEqual([
      empty === undefined ? null : empty,
      empty === undefined ? null : empty,
      null,
    ]);
  });

  it("保留 false、0 和有效数组，清空后可以重新选中", async () => {
    await mountTable();
    changeFilters({ categoryId: 0, modelMatched: false, name: "模板" });
    await nextTick();
    expect(filteredValues()).toEqual([[0], [false], ["模板"]]);
    changeFilters({ categoryId: null, modelMatched: null });
    await nextTick();
    changeFilters({ categoryId: ["image"], modelMatched: ["false"] });
    await nextTick();
    expect(filteredValues()).toEqual([["image"], ["false"], null]);
  });
});

/** 使用真实按钮和查询计算验证当前页导出。 */
async function mountExportTable(
  exportExcel?: boolean | ((...args: unknown[]) => Promise<void>),
  tableTitle?: string,
) {
  return mountTable({
    columnManager: false,
    exportExcel,
    tableTitle,
    pagination: { current: 2, pageSize: 1 },
    columns: [
      { title: "姓名", dataIndex: "name" },
      { title: "操作", key: "actions", excel: false },
      { title: "不导出", key: "excluded", excel: { visible: false } },
      { title: "隐藏", dataIndex: "hidden", visible: false },
    ],
    dataSource: [{ name: "甲" }, { name: "乙" }],
  });
}

describe("表格 Excel 导出", () => {
  it("自定义导出失败后提示错误并允许重试", async () => {
    const showError = vi.spyOn(message, "error").mockImplementation(() => {
      const closed = Promise.resolve();
      return Object.assign(vi.fn(), { then: closed.then.bind(closed) });
    });
    const callback = vi
      .fn()
      .mockRejectedValueOnce(new Error("导出异常"))
      .mockResolvedValue(undefined);
    const host = await mountExportTable(callback);
    const button = host.querySelector("button")!;
    button.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(showError).toHaveBeenCalledWith("导出异常");
    button.click();
    await nextTick();
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("默认关闭导出按钮", async () => {
    const host = await mountExportTable();
    expect(host.querySelector("button")).toBeNull();
  });

  it.each([
    { tableTitle: undefined, fileName: "列表导出", sheetName: "Sheet1" },
    { tableTitle: "成员列表", fileName: "成员列表", sheetName: "Sheet1" },
    { tableTitle: "   ", fileName: "列表导出", sheetName: "Sheet1" },
    { tableTitle: "成员/列表", fileName: "成员/列表", sheetName: "Sheet1" },
  ])(
    "复用当前表格配置导出，标题为 $tableTitle",
    async ({ tableTitle, fileName, sheetName }) => {
      const { exportTableExcel } = await import("@/utils/exportExcel");
      const host = await mountExportTable(true, tableTitle);
      host.querySelector("button")?.click();
      await nextTick();
      expect(exportTableExcel).toHaveBeenCalledWith({
        fileName,
        sheets: [
          {
            sheetName,
            columns: renderColumns.mock.lastCall?.[0],
            tableData: [{ name: "乙" }],
          },
        ],
      });
      expect(
        vi.mocked(exportTableExcel).mock.lastCall?.[0].sheets[0].columns,
      ).toBe(renderColumns.mock.lastCall?.[0]);
    },
  );

  it("自定义导出接收三个位置参数并阻止重复点击", async () => {
    let finish!: () => void;
    const callback = vi.fn<(...args: unknown[]) => Promise<void>>(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const host = await mountExportTable(callback);
    const button = host.querySelector("button")!;
    button.click();
    button.click();
    await nextTick();
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0]).toEqual([
      [expect.objectContaining({ dataIndex: "name" })],
      [{ name: "乙" }],
      { filters: {}, sorter: {}, pagination: { current: 2, pageSize: 1 } },
    ]);
    finish();
    await new Promise((resolve) => setTimeout(resolve, 0));
    button.click();
    expect(callback).toHaveBeenCalledTimes(2);
    finish();
  });
});
