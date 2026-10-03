/* eslint-disable vue/one-component-per-file */
import { createApp, defineComponent, h, type PropType } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DmTableColumn } from "@/components/Table/types";
import { i18n } from "@/locales";

const routerPush = vi.hoisted(() => vi.fn());
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return { ...actual, useRouter: () => ({ push: routerPush }) };
});

vi.mock("@/components/Table/index.vue", () => ({
  default: defineComponent({
    name: "DmAppTable",
    props: {
      tableTitle: {
        type: String,
        default: "",
      },
      columns: {
        type: Array as PropType<DmTableColumn<Record<string, unknown>>[]>,
        default: () => [],
      },
      dataSource: {
        type: Array as PropType<Array<Record<string, unknown>>>,
        default: () => [],
      },
    },
    setup(props, { slots }) {
      return () =>
        h("section", [
          h("div", { class: "task-table-title" }, props.tableTitle),
          h(
            "div",
            { class: "task-table-headers" },
            props.columns.map((column) =>
              h(
                "span",
                {
                  "data-column-key": String(column.key),
                  "data-filter-options":
                    column.dmFilter?.options
                      ?.map((option) => option.label)
                      .join(",") ?? "",
                },
                String(column.title),
              ),
            ),
          ),
          h(
            "div",
            { class: "task-table-actions" },
            props.dataSource.map((item) =>
              slots.bodyCell?.({
                column: props.columns.find(
                  (column) => column.key === "actions",
                ),
                record: item,
              }),
            ),
          ),
          h(
            "div",
            { class: "task-table-localized-cells" },
            props.dataSource.flatMap((item) =>
              ["projectType", "status"].map((columnKey) =>
                h(
                  "span",
                  { "data-rendered-cell": `${item.id}-${columnKey}` },
                  slots.bodyCell?.({
                    column: props.columns.find(
                      (column) => column.key === columnKey,
                    ),
                    record: item,
                  }),
                ),
              ),
            ),
          ),
          h(
            "div",
            {
              class: "task-table-rows",
              "data-row-count": String(props.dataSource.length),
              "data-running-count": String(
                props.dataSource.filter((item) => item.status === "running")
                  .length,
              ),
              "data-completed-count": String(
                props.dataSource.filter((item) => item.status === "completed")
                  .length,
              ),
              "data-pending-count": String(
                props.dataSource.filter((item) => item.status === "pending")
                  .length,
              ),
              "data-abnormal-count": String(
                props.dataSource.filter((item) => item.status === "abnormal")
                  .length,
              ),
            },
            props.dataSource.map((item) => String(item.projectName)),
          ),
          slots.emptyText?.(),
        ]);
    },
  }),
}));

import TaskManagement from "./index.vue";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  routerPush.mockReset();
});

describe("task management", () => {
  it("按指定顺序配置字段、类型筛选和进入项目操作", () => {
    const container = document.createElement("div");
    const app = createApp(TaskManagement);
    app.use(i18n);
    app.component(
      "AButton",
      defineComponent({
        props: {
          disabled: Boolean,
        },
        emits: ["click"],
        setup(props, { emit, slots }) {
          return () =>
            h(
              "button",
              {
                type: "button",
                disabled: props.disabled,
                onClick: () => emit("click"),
              },
              slots.default?.(),
            );
        },
      }),
    );
    app.mount(container);
    mountedApps.push(() => app.unmount());

    const headers = [
      ...container.querySelectorAll<HTMLElement>("[data-column-key]"),
    ].map((element) => element.textContent);
    expect(headers).toEqual([
      "项目名称",
      "类型",
      "状态",
      "样本总数",
      "描述",
      "截止时间",
      "操作",
    ]);
    expect(container.querySelector(".task-table-title")?.textContent).toBe(
      "项目列表",
    );
    expect(
      container
        .querySelector('[data-column-key="projectType"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("图像,点云,文本,大模型,音视频,数据采集");
    expect(
      container
        .querySelector('[data-column-key="status"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("待开始,进行中,已完成,异常");
    expect(
      container
        .querySelector(".task-table-rows")
        ?.getAttribute("data-row-count"),
    ).toBe("7");
    expect(
      container
        .querySelector(".task-table-rows")
        ?.getAttribute("data-running-count"),
    ).toBe("2");
    expect(
      container
        .querySelector(".task-table-rows")
        ?.getAttribute("data-completed-count"),
    ).toBe("3");
    expect(
      container
        .querySelector(".task-table-rows")
        ?.getAttribute("data-pending-count"),
    ).toBe("1");
    expect(
      container
        .querySelector(".task-table-rows")
        ?.getAttribute("data-abnormal-count"),
    ).toBe("1");
    expect(
      [
        ...container.querySelectorAll<HTMLElement>(
          ".task-management-stat-label",
        ),
      ].map((element) => element.textContent),
    ).toEqual(["全部", "进行中", "已完成", "异常"]);
    expect(
      [
        ...container.querySelectorAll('[data-rendered-cell$="-projectType"]'),
      ].map((element) => element.textContent),
    ).toEqual([
      "图像",
      "点云",
      "文本",
      "大模型",
      "音视频",
      "数据采集",
      "大模型",
    ]);
    expect(
      [...container.querySelectorAll('[data-rendered-cell$="-status"]')].map(
        (element) => element.textContent,
      ),
    ).toEqual([
      "进行中",
      "进行中",
      "异常",
      "已完成",
      "已完成",
      "已完成",
      "待开始",
    ]);

    const enterButtons = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].filter((button) => button.textContent?.trim() === "进入项目");
    expect(enterButtons).toHaveLength(7);
    expect(enterButtons.map((button) => button.disabled)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
    enterButtons[0]?.click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "project-tasks",
      params: { id: "PJ202609220001" },
    });
  });
});
