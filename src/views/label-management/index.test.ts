import {
  useMockFileStorage,
  readTestMockRecord,
} from "@/test/mock-file-storage";
/* eslint-disable vue/one-component-per-file */
import { createApp, defineComponent, h, nextTick, type PropType } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DmTableColumn } from "@/components/Table/types";
import { i18n } from "@/locales";

const routerPush = vi.hoisted(() => vi.fn());
const confirmModal = vi.hoisted(() => vi.fn());
const successMessage = vi.hoisted(() => vi.fn());
const errorMessage = vi.hoisted(() => vi.fn());

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return { ...actual, useRouter: () => ({ push: routerPush }) };
});
vi.mock("ant-design-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ant-design-vue")>();
  return {
    ...actual,
    message: {
      ...actual.message,
      success: successMessage,
      error: errorMessage,
    },
    Modal: { ...actual.Modal, confirm: confirmModal },
  };
});

vi.mock("./components/LabelTreePanel.vue", () => ({
  default: defineComponent({
    name: "LabelTreePanel",
    setup: () => () => h("div", "旧标签树"),
  }),
}));
vi.mock("./components/LabelDetailPanel.vue", () => ({
  default: defineComponent({
    name: "LabelDetailPanel",
    setup: () => () => h("div", "旧标签详情"),
  }),
}));
vi.mock("@/components/Table/index.vue", () => ({
  default: defineComponent({
    name: "DmAppTable",
    props: {
      tableTitle: { type: String, default: "" },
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
          h("h2", { class: "template-table-title" }, props.tableTitle),
          h("div", { class: "template-table-tools" }, slots.titleTool?.()),
          h(
            "div",
            { class: "template-table-headers" },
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
            { class: "template-table-rows" },
            props.dataSource.map((record) =>
              h("div", { class: "template-table-row" }, [
                h("span", { class: "template-row-id" }, String(record.id)),
                h(
                  "span",
                  { class: "template-row-model-match" },
                  slots.bodyCell?.({
                    column: props.columns.find(
                      (column) => column.key === "modelMatched",
                    ) ?? { key: "modelMatched" },
                    record,
                  }),
                ),
                h(
                  "span",
                  { class: "template-row-description" },
                  String(record.description ?? ""),
                ),
                h(
                  "div",
                  { class: "template-row-actions" },
                  slots.bodyCell?.({
                    column: props.columns.find(
                      (column) => column.key === "actions",
                    ),
                    record,
                  }),
                ),
              ]),
            ),
          ),
        ]);
    },
  }),
}));

import LabelManagement from "./index.vue";
import { createLabelTemplateMock } from "./mock-data";

useMockFileStorage();

const mountedApps: Array<() => void> = [];

async function mountPage(): Promise<HTMLDivElement> {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(LabelManagement);
  app.use(i18n);
  app.component(
    "AButton",
    defineComponent({
      emits: ["click"],
      setup(_, { emit, slots }) {
        return () =>
          h(
            "button",
            { type: "button", onClick: () => emit("click") },
            slots.default?.(),
          );
      },
    }),
  );
  app.component(
    "AInput",
    defineComponent({
      setup(_, { slots }) {
        return () => h("label", [slots.prefix?.(), h("input")]);
      },
    }),
  );
  app.mount(container);
  mountedApps.push(() => {
    app.unmount();
    container.remove();
  });
  await vi.waitFor(() => {
    expect(
      container.querySelector(".template-table-row") ||
        container.querySelector("[role=alert]"),
    ).toBeTruthy();
  });
  return container;
}

beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
  sessionStorage.clear();
  localStorage.clear();
  confirmModal.mockReset();
  routerPush.mockReset();
  successMessage.mockReset();
  errorMessage.mockReset();
  vi.restoreAllMocks();
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
});

describe("label template list", () => {
  it("损坏的列表显示加载错误，保留原数据而不展示默认列表", async () => {
    localStorage.setItem("label-template-mocks", "{");
    const container = await mountPage();
    expect(container.textContent).toContain("本地模拟数据加载失败");
    expect(container.textContent).not.toContain("机动车标签模版");
    expect(await readTestMockRecord("label-template-mocks")).toBe("{");
    expect(localStorage.getItem("label-template-mocks")).toBeNull();
  });
  it("以数据集列表结构展示模版字段和从 0001 开始的 Mock 数据", async () => {
    const container = await mountPage();

    expect(container.querySelector(".template-table-title")?.textContent).toBe(
      "模版列表",
    );
    expect(
      [...container.querySelectorAll<HTMLElement>("[data-column-key]")].map(
        (element) => element.textContent,
      ),
    ).toEqual([
      "模版ID",
      "模版名称",
      "所属类型",
      "模型匹配",
      "创建人",
      "描述",
      "操作",
    ]);
    expect(
      container
        .querySelector('[data-column-key="category"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("图像,点云,文本,大模型,音视频,数据采集");
    expect(
      container
        .querySelector('[data-column-key="modelMatched"]')
        ?.getAttribute("data-filter-options"),
    ).toBe("是,否");
    expect(
      [...container.querySelectorAll(".template-row-id")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0001", "0002", "0003", "0004", "0005", "0006"]);
    expect(
      [...container.querySelectorAll(".template-row-model-match")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["是", "否", "是", "否", "是", "否"]);
    expect(
      [...container.querySelectorAll(".template-row-description")].map(
        (element) => element.textContent,
      ),
    ).toEqual([
      "适用于机动车目标检测与全局属性标注",
      "适用于城市道路三维点云目标标注",
      "适用于客服对话文本分类",
      "适用于大模型回答质量评测",
      "适用于语音内容转录",
      "适用于图片数据采集",
    ]);
    expect(
      [...container.querySelectorAll("button")].some(
        (button) => button.textContent?.trim() === "新增模版",
      ),
    ).toBe(true);
  });

  it("新增和编辑进入各自二级页面且不展示查看操作", async () => {
    const container = await mountPage();
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ];

    expect(
      buttons.some((button) => button.textContent?.trim() === "查看"),
    ).toBe(false);

    buttons.find((button) => button.textContent?.trim() === "编辑")?.click();
    expect(routerPush).toHaveBeenLastCalledWith({
      name: "label-management-edit",
      params: { id: "0001" },
    });

    buttons
      .find((button) => button.textContent?.trim() === "新增模版")
      ?.click();
    await nextTick();
    expect(document.body.querySelector(".ant-modal")).toBeNull();
    expect(routerPush).toHaveBeenLastCalledWith({
      name: "label-management-create",
    });
    expect(routerPush).toHaveBeenCalledTimes(2);
  });

  it("新建页保存后重新进入列表读取项目文件中的新增模版", async () => {
    await createLabelTemplateMock({
      name: "新增图像模版",
      category: "image",
      dataType: "image-2d",
      description: "新增模版描述",
    });
    const container = await mountPage();

    expect(
      [...container.querySelectorAll(".template-row-id")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0001", "0002", "0003", "0004", "0005", "0006", "0007"]);
    const saved = (await readTestMockRecord("label-template-mocks")) as Array<
      Record<string, unknown>
    >;
    expect(saved.at(-1)).toMatchObject({
      id: "0007",
      name: "新增图像模版",
      category: "image",
      dataType: "image-2d",
      modelMatch: "no",
      description: "新增模版描述",
      createdBy: "系统管理员",
    });
  });

  it("复制后生成下一个四位 ID 并进入副本编辑页", async () => {
    const container = await mountPage();
    const copyButton = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((button) => button.textContent?.trim() === "复制");

    copyButton?.click();
    await vi.waitFor(() => expect(routerPush).toHaveBeenCalled());

    expect(
      [...container.querySelectorAll(".template-row-id")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0001", "0002", "0003", "0004", "0005", "0006", "0007"]);
    expect(routerPush).toHaveBeenLastCalledWith({
      name: "label-management-edit",
      params: { id: "0007" },
    });
    const saved = (await readTestMockRecord("label-template-mocks")) as Array<{
      id: string;
      name: string;
    }>;
    expect(saved.at(-1)).toMatchObject({
      id: "0007",
      name: "机动车标签模版副本",
    });
  });

  it("删除保存失败时保留列表且不显示成功", async () => {
    const container = await mountPage();
    const firstRow = container.querySelector(".template-table-row")!;
    [...firstRow.querySelectorAll<HTMLButtonElement>("button")]
      .find((item) => item.textContent?.trim() === "删除")!
      .click();
    const write = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("disk unavailable"));
    await confirmModal.mock.calls[0]![0].onOk();
    await nextTick();
    expect(container.querySelectorAll(".template-table-row")).toHaveLength(6);
    expect(successMessage).not.toHaveBeenCalled();
    expect(errorMessage).toHaveBeenCalled();
    write.mockRestore();
  });

  it("删除需二次确认，确认后同步删除列表和会话 Mock 数据", async () => {
    const container = await mountPage();
    const firstRow = container.querySelector(".template-table-row");
    const deleteButton = [
      ...(firstRow?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ].find((button) => button.textContent?.trim() === "删除");

    expect(deleteButton).toBeDefined();
    deleteButton?.click();
    expect(confirmModal).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "删除模版",
        content: "确认删除“机动车标签模版”吗？",
        okType: "danger",
        okText: "删除",
      }),
    );
    expect(container.querySelectorAll(".template-table-row")).toHaveLength(6);

    const onOk = confirmModal.mock.calls[0]?.[0]?.onOk;
    expect(onOk).toBeTypeOf("function");
    await onOk();
    await nextTick();

    expect(
      [...container.querySelectorAll(".template-row-id")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["0002", "0003", "0004", "0005", "0006"]);
    const saved = (await readTestMockRecord("label-template-mocks")) as Array<{
      id: string;
    }>;
    expect(saved.map((item) => item.id)).toEqual([
      "0002",
      "0003",
      "0004",
      "0005",
      "0006",
    ]);
    expect(successMessage).toHaveBeenCalledWith("删除成功");
  });
});
