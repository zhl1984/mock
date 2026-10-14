import { createApp, nextTick, type PropType } from "vue";
import type { TableProps } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import DmAppTable from "./index.vue";

const { renderColumns, changeFilters } = vi.hoisted(() => ({
  renderColumns: vi.fn<(columns: TableProps["columns"]) => void>(),
  changeFilters: vi.fn<(filters: Record<string, unknown>) => void>(),
}));

// 仅替换原生渲染层，验证公共表格收到 change 后实际传给 a-table 的受控状态。
vi.mock("ant-design-vue/es/table", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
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
  vi.clearAllMocks();
});

/** 使用真实包装组件完成查询转换，关闭字段管理以隔离筛选行为。 */
async function mountTable() {
  const tableProps = {
    mode: "service",
    columnManager: false,
    dataSource: [],
    columns: [
      { key: "categoryId", filters: [{ text: "图像", value: "image" }] },
      { key: "modelMatched", filters: [{ text: "否", value: "false" }] },
      { key: "name", dmFilter: { type: "text" } },
    ],
  };
  const app = createApp(DmAppTable, tableProps);
  app.use(i18n);
  app.mount(document.createElement("div"));
  unmount = () => app.unmount();
  await nextTick();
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
