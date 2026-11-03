import { createApp, h, nextTick, ref, type VNode } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AppTable from "./index.vue";
import type { DmTableColumn } from "./types";
import { normalizeCellText } from "./utils/cell-text";

interface TextRow {
  id: number;
  text: string | number | boolean | null | undefined;
  nested: { value: TextRow["text"] };
}

const unmounts: Array<() => void> = [];
beforeEach(() => {
  // jsdom 未提供媒体查询，补齐原生表格监听断点所需的浏览器接口。
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addListener: () => undefined,
    removeListener: () => undefined,
  }));
});
afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

/** 挂载真实 Ant Table，验证 customRender、插槽及最终文本转换的实际先后顺序。 */
async function mountTable(columnManager: boolean) {
  const values = [null, undefined, "", " \t\n", 0, false, "有效说明", "--"];
  const rows = ref<TextRow[]>(
    values.map((text, id) => ({
      id,
      text,
      nested: { value: text },
    })),
  );
  const columns: DmTableColumn<TextRow>[] = [
    { key: "text", dataIndex: "text", title: "普通文本", sorter: true },
    { key: "nested", dataIndex: ["nested", "value"], title: "嵌套文本" },
    {
      key: "render",
      dataIndex: "text",
      title: "自定义渲染",
      customRender: ({ text }) =>
        text === false ? "否" : h("span", String(text ?? "")),
    },
    { key: "slot", dataIndex: "text", title: "文本插槽" },
    {
      key: "actions",
      dataIndex: "actions",
      title: "操作",
      className: "table-actions-cell",
    },
    { key: "emptyActions", title: "空操作" },
  ];
  const container = document.createElement("div");
  document.body.append(container);
  let clicked = 0;
  const app = createApp({
    render: () =>
      h(
        AppTable<TextRow>,
        {
          columns,
          dataSource: rows.value,
          rowKey: "id",
          columnManager,
          pagination: false,
        },
        {
          bodyCell: ({
            column,
            record,
          }: {
            column: { key: string };
            record: TextRow;
          }): VNode[] | undefined => {
            if (column.key === "slot")
              return [
                h(
                  "span",
                  record.text === false ? "否" : String(record.text ?? ""),
                ),
              ];
            if (column.key === "actions")
              return [h("button", { onClick: () => clicked++ }, "编辑")];
            return undefined;
          },
        },
      ),
  });
  app.use(i18n).use(Antd).mount(container);
  unmounts.push(() => app.unmount());
  await nextTick();
  await nextTick();
  return { container, rows, getClicks: () => clicked };
}

describe("列表文本空值", () => {
  for (const columnManager of [false, true]) {
    it(`默认列、嵌套字段及自定义文本统一占位，字段管理=${columnManager}`, async () => {
      const { container, rows, getClicks } = await mountTable(columnManager);
      const tableRows = [...container.querySelectorAll("tr.ant-table-row")];
      expect(tableRows).toHaveLength(8);
      const expected = ["-", "-", "-", "-", "0", "", "有效说明", "-"];
      tableRows.forEach((row, index) => {
        const cells = [...row.querySelectorAll("td")].map((cell) =>
          cell.textContent?.trim(),
        );
        // Ant Table 对原始布尔值的文本显示沿用原生行为，自定义转换的“否”保留。
        expect(cells[0]).toBe(expected[index]);
        expect(cells[1]).toBe(expected[index]);
        expect(cells[2]).toBe(index === 5 ? "否" : expected[index]);
        expect(cells[3]).toBe(index === 5 ? "否" : expected[index]);
        expect(cells[4]).toBe("编辑");
        expect(cells[5]).toBe("");
      });
      tableRows[0]?.querySelector("button")?.click();
      expect(getClicks()).toBe(1);
      // 占位仅影响渲染，原始数据仍用于搜索、排序和接口提交。
      expect(rows.value[0]?.text).toBeNull();
      expect(rows.value[1]?.text).toBeUndefined();
      expect(rows.value[2]?.text).toBe("");
      expect(rows.value[3]?.text).toBe(" \t\n");
      rows.value = [{ id: 9, text: "更新说明", nested: { value: "更新说明" } }];
      await nextTick();
      await nextTick();
      expect(container.querySelector("tr.ant-table-row td")?.textContent).toBe(
        "更新说明",
      );
      // 排序继续比较原始数值，0 仍是有效数据，不参与空文本替换。
      rows.value = [
        { id: 10, text: 2, nested: { value: 2 } },
        { id: 11, text: 0, nested: { value: 0 } },
      ];
      await nextTick();
      container
        .querySelector<HTMLElement>(".ant-table-column-sorters")
        ?.click();
      await nextTick();
      expect(
        [...container.querySelectorAll("tr.ant-table-row")].map(
          (row) => row.querySelector("td")?.textContent,
        ),
      ).toEqual(["0", "2"]);
    });
  }

  it("保留图标、交互元素和 DOM 属性承载的内容", () => {
    const nodes = [
      h("input", { type: "checkbox", checked: false }),
      h("i", { class: "icon" }),
      h("svg", { "aria-label": "状态" }),
      h("span", { innerHTML: "<b>说明</b>" }),
      h("span", { onClick: () => undefined, "aria-label": "打开" }),
    ];
    nodes.forEach((node) => expect(normalizeCellText(node)).toBe(node));
    expect(normalizeCellText(0)).toBe(0);
    expect(normalizeCellText(false)).toBe(false);
  });
});
