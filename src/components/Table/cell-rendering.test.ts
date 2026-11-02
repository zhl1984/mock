import { createApp, h, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppTable from "./index.vue";
import { i18n } from "@/locales";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("原生表格空值渲染", () => {
  it.each([
    { name: "空字符串", value: "", expected: "--" },
    { name: "null", value: null, expected: "--" },
    { name: "undefined", value: undefined, expected: "--" },
    {
      name: "自定义转换保留空值",
      value: "",
      expected: "",
      transformCellText: () => "",
    },
    { name: "显式插槽节点保持空白", value: "", expected: "", renderSlot: true },
  ])(
    "存在 bodyCell 插槽：$name",
    async ({ value, expected, transformCellText, renderSlot }) => {
      // jsdom 不提供媒体查询和伪元素样式，补齐原生表格挂载所需的浏览器边界。
      const getComputedStyle = window.getComputedStyle.bind(window);
      vi.spyOn(window, "getComputedStyle").mockImplementation((element) =>
        getComputedStyle(element),
      );
      vi.stubGlobal(
        "matchMedia",
        vi.fn(() => ({
          matches: false,
          addListener: vi.fn(),
          removeListener: vi.fn(),
        })),
      );
      const host = document.createElement("div");
      const app = createApp({
        render: () =>
          h(
            AppTable,
            {
              columnManager: false,
              pagination: false,
              columns: [
                { dataIndex: "projectDesc", key: "projectDesc", title: "描述" },
              ],
              dataSource: [{ key: 1, projectDesc: value }],
              transformCellText,
            },
            { bodyCell: () => (renderSlot ? h("span") : undefined) },
          ),
      });
      app.use(i18n);
      app.mount(host);
      try {
        await nextTick();
        expect(
          host.querySelector("tbody tr.ant-table-row > td")?.textContent,
        ).toBe(expected);
      } finally {
        app.unmount();
      }
    },
  );
});
