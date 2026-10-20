import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import type { DmTableRuntimeColumn } from "./types";
import AppTable from "./index.vue";

// 仅替代原生表格的弹层挂载，保留公共表格、字段管理器和筛选控件的真实逻辑。
vi.mock("ant-design-vue/es/table", async () => {
  return {
    default: (await import("./test-utils/FilterTableStub")).default,
  };
});

const unmounts: Array<() => void> = [];
afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("表格异步筛选选项", () => {
  it("启用字段管理后，接口补齐的选项仍显示在筛选弹层", async () => {
    const columns = ref<DmTableRuntimeColumn[]>([
      {
        key: "levels",
        dataIndex: "levelCount",
        title: "节点层级",
        dmFilter: { type: "enum", options: [] },
      },
    ]);
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp({
      render: () =>
        h(AppTable, {
          columns: columns.value,
          mode: "service",
          dataSource: [],
          pagination: false,
        }),
    });
    app.use(i18n).use(Antd).mount(container);
    unmounts.push(() => app.unmount());
    await nextTick();

    columns.value = [
      {
        key: "levels",
        dataIndex: "levelCount",
        title: "节点层级",
        dmFilter: {
          type: "enum",
          options: [
            { label: "1 级", value: 1 },
            { label: "2 级", value: 2 },
          ],
        },
      },
    ];
    await nextTick();
    await nextTick();
    expect(
      [...container.querySelectorAll(".ant-checkbox-wrapper")].map((el) =>
        el.textContent?.trim(),
      ),
    ).toEqual(["1 级", "2 级"]);
  });
});
