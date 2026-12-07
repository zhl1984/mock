import Antd from "ant-design-vue";
import { createApp, h, nextTick, reactive, ref } from "vue";
import { expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AppTable from "./index.vue";

it.each([true, false])(
  "keeps the client page after deletion (external current: %s)",
  async (controlled) => {
    const rows = ref([
      { id: 1, name: "项目一" },
      { id: 2, name: "项目二" },
      { id: 3, name: "项目三" },
      { id: 4, name: "项目四" },
    ]);
    const pagination = reactive({
      current: controlled ? 1 : undefined,
      pageSize: 2,
      total: 4,
    });
    const search = ref("");
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(AppTable, {
          columns: [{ key: "name", dataIndex: "name", title: "项目名称" }],
          dataSource: rows.value,
          pagination,
          paginationResetKey: search.value,
          rowKey: "id",
          columnManager: false,
        }),
    })
      .use(i18n)
      .use(Antd);
    /** 读取表格当前页的可见记录。 */
    const visibleRows = () =>
      [...container.querySelectorAll(".ant-table-row")].map(
        (row) => row.textContent,
      );
    /** 读取分页控件选中的页码。 */
    const activePage = () =>
      container.querySelector(".ant-pagination-item-active")?.textContent;
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));
    try {
      app.mount(container);
      await nextTick();
      container.querySelector<HTMLElement>(".ant-pagination-item-2")!.click();
      await nextTick();
      expect(activePage()).toBe("2");
      expect(visibleRows()).toEqual(["项目三", "项目四"]);

      rows.value = rows.value.filter((row) => row.id !== 3);
      pagination.total = rows.value.length;
      await nextTick();
      expect(activePage()).toBe("2");
      expect(visibleRows()).toEqual(["项目四"]);

      search.value = "项目";
      await nextTick();
      expect(activePage()).toBe("1");

      container.querySelector<HTMLElement>(".ant-pagination-item-2")!.click();
      await nextTick();
      rows.value = rows.value.filter((row) => row.id !== 4);
      pagination.total = rows.value.length;
      await nextTick();
      expect(activePage()).toBe("1");
      expect(visibleRows()).toEqual(["项目一", "项目二"]);
    } finally {
      app.unmount();
      container.remove();
      vi.unstubAllGlobals();
    }
  },
);
