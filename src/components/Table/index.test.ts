import { nextTick, reactive, type PropType } from "vue";
import type { TableProps } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { createTableTestApp } from "./test-utils/createTableTestApp";
import message from "ant-design-vue/es/message";
import type { DmTableQuery } from "./types";

// 组件验证数据编排，下载边界由工具函数测试覆盖。
vi.mock("@/utils/exportExcel", async () => ({
  filterExcelColumns: (await import("@/utils/exportExcel/table"))
    .filterExcelColumns,
  exportTableExcel: vi.fn(),
  exportExcel: vi.fn(),
}));

const { renderColumns, changeFilters, changeQuery, renderState } = vi.hoisted(
  () => ({
    changeQuery: vi.fn<(query: DmTableQuery) => void>(),
    renderState: vi.fn<(attrs: Record<string, unknown>) => void>(),
    renderColumns: vi.fn<(columns: TableProps["columns"]) => void>(),
    changeFilters: vi.fn<(filters: Record<string, unknown>) => void>(),
  }),
);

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
      setup(props, { emit, attrs }) {
        changeQuery.mockImplementation((query) =>
          emit("change", query.pagination, query.filters, query.sorter),
        );
        changeFilters.mockImplementation((filters) =>
          emit("change", { current: 1, pageSize: 10 }, filters, {}),
        );
        return () => {
          renderColumns(props.columns);
          renderState({ ...attrs });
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
  const app = createTableTestApp(tableProps);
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

describe("表格全局空值规则", () => {
  it("字段管理开启时，首次异步加载及刷新同步枚举候选", async () => {
    const state = reactive({
      columns: [
        {
          key: "role",
          dataIndex: "roleId",
          dmFilter: {
            type: "enum",
            options: [] as { value: number; label: string }[],
          },
        },
        {
          key: "group",
          dataIndex: "workGroupId",
          dmFilter: {
            type: "enum",
            options: [] as { value: number; label: string }[],
          },
        },
      ],
      dataSource: [] as { roleId: number; workGroupId: number }[],
    });
    await mountTable(state);
    // 模拟成员 Store 将角色、分组与列表作为同一批接口结果整体替换。
    state.columns = state.columns.map((column, index) => ({
      ...column,
      dmFilter: {
        type: "enum",
        options: [{ value: index + 1, label: index === 0 ? "标注员" : "一组" }],
      },
    }));
    state.dataSource = [{ roleId: 1, workGroupId: 2 }];
    await nextTick();
    const columns = renderColumns.mock.lastCall?.[0];
    expect(columns).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: "role",
          dmFilter: { type: "enum", options: [{ value: 1, label: "标注员" }] },
        }),
        expect.objectContaining({
          key: "group",
          dmFilter: { type: "enum", options: [{ value: 2, label: "一组" }] },
        }),
      ]),
    );
    // 弹窗渲染函数也必须更新，不能仅更新列上的元数据而保留旧闭包。
    const dropdown = columns?.[0]?.filterDropdown;
    expect(typeof dropdown).toBe("function");
    if (typeof dropdown === "function") {
      expect(dropdown({} as Parameters<typeof dropdown>[0])).toMatchObject({
        props: { config: { options: [{ value: 1, label: "标注员" }] } },
      });
    }
    state.columns = state.columns.map((column) => ({
      ...column,
      dmFilter: {
        ...column.dmFilter,
        options: [{ value: 3, label: "更新候选" }],
      },
    }));
    await nextTick();
    expect(renderColumns.mock.lastCall?.[0]?.[0]).toMatchObject({
      dmFilter: { options: [{ value: 3, label: "更新候选" }] },
    });
  });
  it("完全使用自定义转换结果，并保留原始数据", async () => {
    const record = { name: null };
    const transform = vi.fn(() => " ");
    await mountTable({
      columnManager: false,
      columns: [{ dataIndex: "name" }],
      dataSource: [record],
      transformCellText: transform,
    });
    const resolve = renderState.mock.lastCall?.[0]
      .transformCellText as NonNullable<TableProps["transformCellText"]>;
    const context = {
      text: "原值",
      column: { dataIndex: "name" },
      record,
      index: 0,
    };
    expect(resolve(context)).toBe(" ");
    expect(transform).toHaveBeenCalledWith(context);
    expect(record.name).toBeNull();
  });

  it("默认空值规则不依赖列的字段或操作列标记", async () => {
    await mountTable();
    const resolve = renderState.mock.lastCall?.[0]
      .transformCellText as NonNullable<TableProps["transformCellText"]>;
    const context = { text: null, record: {}, index: 0 };
    expect(resolve({ ...context, column: { dataIndex: "name" } })).toBe("--");
    expect(resolve({ ...context, column: { key: "actions" } })).toBe("--");
    expect(
      resolve({
        ...context,
        column: { dataIndex: "actions", className: "table-actions-cell" },
      }),
    ).toBe("--");
  });
});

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

describe("表格刷新", () => {
  // 刷新仅发送查询，随后替换数据仍执行原有的非受控分页重置。
  it("刷新不改变数据更新时的原有分页规则", async () => {
    const props = reactive({
      columnManager: false,
      columns: [{ key: "name", dataIndex: "name" }],
      dataSource: [{ name: "甲" }, { name: "乙" }],
      onRefresh: vi.fn(),
    });
    const host = await mountTable(props);
    changeQuery({
      filters: {},
      sorter: {},
      pagination: { current: 2, pageSize: 1 },
    });
    await nextTick();
    host.querySelector<HTMLButtonElement>('button[aria-label="刷新"]')!.click();
    expect(props.onRefresh).toHaveBeenCalledWith({
      filters: {},
      sorter: {},
      pagination: { current: 2, pageSize: 1 },
    });
    props.dataSource = [{ name: "丙" }, { name: "丁" }];
    await nextTick();
    expect(renderState.mock.lastCall?.[0].pagination).toMatchObject({
      current: 1,
    });
  });
  // 回调由 undefined 切换为函数时也必须更新入口，不依赖属性键增删触发更新。
  it("仅在存在回调时显示独立刷新入口，支持动态切换", async () => {
    const props = reactive<Record<string, unknown>>({
      columnManager: false,
      columns: [],
      dataSource: [],
      onRefresh: undefined,
    });
    const host = await mountTable(props);
    expect(host.querySelector("header")).toBeNull();
    props.onRefresh = vi.fn();
    await nextTick();
    expect(host.querySelector('button[aria-label="刷新"]')).not.toBeNull();
    props.onRefresh = undefined;
    await nextTick();
    expect(host.querySelector("header")).toBeNull();
  });

  // 同一个加载函数可接收两个事件；修改刷新参数不得修改内部查询。
  it("发送独立查询快照且不重复触发 filter", async () => {
    const onFilter = vi.fn();
    const onRefresh = vi.fn<(query: DmTableQuery) => void>();
    const host = await mountTable({
      mode: "service",
      columnManager: false,
      onFilter,
      onRefresh,
      columns: [{ key: "name", dataIndex: "name" }],
      dataSource: [],
    });
    const query: DmTableQuery = {
      filters: { name: ["甲"] },
      sorter: { field: "name", order: "descend" },
      pagination: { current: 3, pageSize: 10 },
    };
    changeQuery(query);
    await nextTick();
    onFilter.mockClear();
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-label="刷新"]',
    )!;
    expect(button).not.toBeNull();
    button.click();
    expect(onRefresh).toHaveBeenCalledExactlyOnceWith(query);
    expect(onFilter).not.toHaveBeenCalled();
    onRefresh.mock.calls[0]![0].filters.name = ["篡改"];
    onRefresh.mock.calls[0]![0].pagination.current = 1;
    button.click();
    expect(onRefresh.mock.lastCall?.[0]).toEqual(query);
    expect(renderState.mock.lastCall?.[0].onRefresh).toBeUndefined();
  });

  it.each([true, { spinning: true }, {}, { delay: 200 }])(
    "加载时禁止刷新：%j",
    async (loading) => {
      const onRefresh = vi.fn();
      const host = await mountTable({
        columnManager: false,
        columns: [],
        loading,
        onRefresh,
      });
      const button = host.querySelector<HTMLButtonElement>(
        'button[aria-label="刷新"]',
      )!;
      expect(button).not.toBeNull();
      expect(button.disabled).toBe(true);
      button.click();
      expect(onRefresh).not.toHaveBeenCalled();
    },
  );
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

describe("列宽平分集成", () => {
  it("默认平分剩余宽度，关闭后恢复列上的 width", async () => {
    const props = reactive({
      columnManager: false,
      equalColumnWidth: true,
      columns: [
        { key: "a", fixed: "left", width: 100 },
        { key: "b", width: 200 },
      ],
      dataSource: [],
    });
    await mountTable(props);
    expect(renderState.mock.lastCall?.[0].tableLayout).toBe("fixed");
    expect(renderState.mock.lastCall?.[0].scroll).toMatchObject({
      x: "max(100%, 220px)",
    });
    expect(renderColumns.mock.lastCall?.[0]?.[1]?.width).toBe(
      "calc((100% - 100px) / 1)",
    );
    props.equalColumnWidth = false;
    await nextTick();
    expect(renderState.mock.lastCall?.[0].tableLayout).toBeUndefined();
    expect(renderColumns.mock.lastCall?.[0]?.[1]?.width).toBe(200);
    expect(renderState.mock.lastCall?.[0]).not.toHaveProperty(
      "equalColumnWidth",
    );
    expect(renderState.mock.lastCall?.[0]).not.toHaveProperty("columnMinWidth");
  });
});
