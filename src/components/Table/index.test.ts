import { createApp, nextTick } from "vue";
import { createI18n } from "vue-i18n";
import { afterEach, describe, expect, it, vi } from "vitest";

import zhCN from "@/locales/messages/zh-CN";
import AppTable from "./index.vue";
import PaginationHarness, {
  paginationHarnessData,
} from "./test-utils/PaginationHarness";

vi.mock("ant-design-vue/es/table", async () => {
  const { default: ATableStub } = await import("./test-utils/ATableStub");

  return {
    default: ATableStub,
  };
});

const mountedApps: Array<() => void> = [];

/** 挂载包装表格，验证平台默认值不会覆盖 a-table 的原生表头默认值。 */
function mountTable(tableProps: Record<string, unknown> = {}): HTMLElement {
  const app = createApp(AppTable, {
    columns: [{ key: "name", dataIndex: "name", title: "名称" }],
    dataSource: [],
    pagination: false,
    ...tableProps,
  });
  const container = document.createElement("div");

  app.use(
    createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN } }),
  );
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

describe("AppTable", () => {
  it("shows the native table header when showHeader is omitted", () => {
    const container = mountTable({ dataSource: [{ name: "规则一" }] });

    expect(container.querySelector("thead")).not.toBeNull();
    expect(container.textContent).toContain("名称");
  });

  it("renders a centered platform empty state instead of a-table placeholder", () => {
    const container = mountTable();

    expect(container.querySelector(".dm-table__empty")).not.toBeNull();
    expect(container.textContent).toContain("暂无数据");
    expect(container.textContent).not.toContain("() => null");
    expect(container.querySelector("[data-scroll-y]")).not.toBeNull();
    expect(container.querySelector("thead")).not.toBeNull();
  });

  it("adds container-height scrolling and keeps caller horizontal scrolling", () => {
    const container = mountTable({
      dataSource: [{ name: "规则一" }],
      pagination: {},
      scroll: { x: 1040 },
    });
    const table = container.querySelector("[data-scroll-y]");

    expect(table?.getAttribute("data-scroll-x")).toBe("1040");
    expect(table?.getAttribute("data-scroll-y")).toBe("100%");
    expect(container.querySelector("[data-pagination]")).not.toBeNull();
  });

  it("resets uncontrolled pagination when dataSource changes", async () => {
    paginationHarnessData.value = [{ name: "规则一" }, { name: "规则二" }];
    const app = createApp(PaginationHarness);
    const container = document.createElement("div");

    app.use(
      createI18n({
        legacy: false,
        locale: "zh-CN",
        messages: { "zh-CN": zhCN },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());
    container
      .querySelector<HTMLButtonElement>("[data-go-second-page]")
      ?.click();
    await nextTick();
    expect(
      container.querySelector("[data-current]")?.getAttribute("data-current"),
    ).toBe("2");

    paginationHarnessData.value = [{ name: "过滤后的规则" }];
    await nextTick();

    expect(
      container.querySelector("[data-current]")?.getAttribute("data-current"),
    ).toBe("1");
  });
});
