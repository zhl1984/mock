import { createApp, nextTick, type Component } from "vue";

import { createPinia, type Pinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelAttribute, LabelTreeNode } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  getLabelPropertyListApi:
    vi.fn<(labelId: number) => Promise<LabelAttribute[]>>(),
  getLabelTreeNodeListApi: vi.fn<() => Promise<LabelTreeNode[]>>(),
}));

vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return {
    ...actual,
    getLabelPropertyListApi: apiMocks.getLabelPropertyListApi,
    getLabelTreeNodeListApi: apiMocks.getLabelTreeNodeListApi,
  };
});

vi.mock("ant-design-vue", () => ({
  message: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
  Modal: { confirm: vi.fn() },
}));

vi.mock("@ant-design/icons-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@ant-design/icons-vue")>();
  const { h } = await import("vue");
  const icon = (name: string) => () => h("span", { "data-icon": name });
  return {
    ...actual,
    ExclamationCircleOutlined: icon("exclamation"),
    FolderOpenOutlined: icon("folder-open"),
    FolderOutlined: icon("folder"),
    PlusOutlined: icon("plus"),
    TagOutlined: icon("tag"),
  };
});

vi.mock("ant-design-vue/es", async () => {
  const { h } = await import("vue");
  const passthrough = (name: string) => ({
    name,
    setup(_: unknown, { slots }: { slots: Record<string, () => unknown> }) {
      return () => h("div", { class: `${name}-stub` }, slots.default?.());
    },
  });

  return {
    Button: {
      name: "AButton",
      props: {
        disabled: Boolean,
        loading: Boolean,
        title: { type: String, default: "" },
      },
      emits: ["click"],
      setup(
        props: { disabled: boolean; loading: boolean; title: string },
        {
          emit,
          slots,
        }: {
          emit: (event: "click", value: MouseEvent) => void;
          slots: Record<string, () => unknown>;
        },
      ) {
        return () =>
          h(
            "button",
            {
              disabled: props.disabled || props.loading,
              title: props.title,
              onClick: (event: MouseEvent) => emit("click", event),
            },
            [slots.icon?.(), slots.default?.()],
          );
      },
    },
    Card: passthrough("ACard"),
    Empty: {
      name: "AEmpty",
      props: { description: { type: String, default: "" } },
      setup(props: { description: string }) {
        return () => h("div", { "data-empty": "true" }, props.description);
      },
    },
    Input: {
      name: "AInput",
      props: {
        placeholder: { type: String, default: "" },
        value: { type: String, default: "" },
      },
      emits: ["input"],
      setup(
        props: { placeholder: string; value: string },
        {
          emit,
          slots,
        }: {
          emit: (event: "input", value: Event) => void;
          slots: Record<string, () => unknown>;
        },
      ) {
        return () =>
          h("label", [
            slots.prefix?.(),
            h("input", {
              placeholder: props.placeholder,
              value: props.value,
              onInput: (event: Event) => emit("input", event),
            }),
          ]);
      },
    },
    Spin: passthrough("ASpin"),
    Tag: passthrough("ATag"),
    Tree: {
      name: "ATree",
      props: {
        expandedKeys: { type: Array, default: () => [] },
        selectedKeys: { type: Array, default: () => [] },
        treeData: { type: Array, default: () => [] },
      },
      emits: ["expand", "select", "update:expandedKeys", "update:selectedKeys"],
      setup(
        props: {
          expandedKeys: Array<string | number>;
          selectedKeys: Array<string | number>;
          treeData: LabelTreeNode[];
        },
        {
          emit,
          slots,
        }: {
          emit: (event: string, ...values: unknown[]) => void;
          slots: Record<
            string,
            (node: LabelTreeNode & { expanded: boolean }) => unknown
          >;
        },
      ) {
        const renderNodes = (nodes: LabelTreeNode[]): unknown[] =>
          nodes.flatMap((node) => [
            h(
              "div",
              {
                "data-select-node": String(node.id),
                onClick: () =>
                  emit("select", [node.id], { node, selected: true }),
              },
              slots.title?.({
                ...node,
                expanded: props.expandedKeys.includes(node.id),
              }),
            ),
            ...renderNodes(node.children ?? []),
          ]);

        return () =>
          h(
            "div",
            {
              "data-selected-keys": JSON.stringify(props.selectedKeys),
              "data-tree": JSON.stringify(props.treeData),
            },
            [
              h(
                "button",
                {
                  "data-clear-selection": "true",
                  onClick: () => emit("select", [], { selected: false }),
                },
                "clear selection",
              ),
              ...renderNodes(props.treeData),
            ],
          );
      },
    },
  };
});

vi.mock("./components/LabelGroupModal.vue", async () => {
  const { h } = await import("vue");
  return {
    default: {
      name: "LabelGroupModal",
      props: { groupVisible: Boolean, mode: String, nodeId: [String, Number] },
      setup(props: { groupVisible: boolean; mode: string; nodeId?: number }) {
        return () =>
          props.groupVisible
            ? h("div", {
                "data-group-modal": "true",
                "data-mode": props.mode,
                "data-node-id": String(props.nodeId ?? ""),
              })
            : null;
      },
    },
  };
});

vi.mock("./components/LabelModal.vue", async () => {
  const { h } = await import("vue");
  return {
    default: {
      name: "LabelModal",
      props: { labelVisible: Boolean, mode: String, nodeId: [String, Number] },
      setup(props: { labelVisible: boolean; mode: string; nodeId?: number }) {
        return () =>
          props.labelVisible
            ? h("div", {
                "data-label-modal": "true",
                "data-mode": props.mode,
                "data-node-id": String(props.nodeId ?? ""),
              })
            : null;
      },
    },
  };
});

vi.mock("./components/LabelPropertyModal.vue", async () => {
  const { h } = await import("vue");
  return {
    default: {
      name: "LabelPropertyModal",
      emits: ["saved"],
      setup(
        _: unknown,
        { emit }: { emit: (event: "saved", detail: unknown) => void },
      ) {
        return () =>
          h(
            "button",
            {
              "data-property-saved": "true",
              onClick: () =>
                emit("saved", {
                  id: 2,
                  labelName: "肺结节",
                  labelDescription: "肺部结节",
                  attributes: [
                    {
                      id: 22,
                      attributeName: "短径",
                      attributeDescription: "保存后返回的属性",
                      sortOrder: 1,
                      toolBindings: [],
                      config: {
                        valueType: "NUMBER",
                        defaultValue: 8,
                        readOnly: false,
                        required: false,
                        constraint: { min: 0, max: 30, unit: "mm" },
                      },
                    },
                  ],
                }),
            },
            "save property",
          );
      },
    },
  };
});
vi.mock("./components/LabelPropertyToolAssociationModal.vue", () => ({
  default: { name: "LabelPropertyToolAssociationModal", render: () => null },
}));

import LabelManagement from "./index.vue";

const nodes: LabelTreeNode[] = [
  {
    id: 1,
    parentId: 0,
    nodeType: "GROUP",
    nodeName: "影像标签",
    nodeDescription: "医学影像标签",
    sortOrder: 1,
    children: [
      {
        id: 2,
        parentId: 1,
        nodeType: "LABEL",
        nodeName: "肺结节",
        nodeDescription: "肺部结节",
        sortOrder: 1,
        children: [],
      },
    ],
  },
  {
    id: 3,
    parentId: 0,
    nodeType: "GROUP",
    nodeName: "点云标签",
    nodeDescription: "自动驾驶点云",
    sortOrder: 2,
    children: [
      {
        id: 4,
        parentId: 3,
        nodeType: "LABEL",
        nodeName: "车辆",
        nodeDescription: "道路车辆",
        sortOrder: 1,
        children: [],
      },
    ],
  },
];

const properties: LabelAttribute[] = [
  {
    id: 21,
    attributeName: "长径",
    attributeDescription: "病灶最长径",
    sortOrder: 1,
    toolBindings: [],
    config: {
      valueType: "NUMBER",
      defaultValue: 12,
      readOnly: false,
      required: true,
      constraint: { min: 0, max: 50, unit: "mm" },
    },
  },
];

const mountedApps: Array<() => void> = [];

/** Mount the real page with its tree and detail components. */
function mountPage(pinia: Pinia = createPinia()): HTMLDivElement {
  const container = document.createElement("div");
  const app = createApp(LabelManagement as Component);
  app.use(pinia);
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": zhCN },
    }),
  );
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

/** Flush API promises and the Vue render queue. */
async function flushView(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

/** Select a rendered tree node through the tree component contract. */
async function selectNode(container: HTMLElement, id: number): Promise<void> {
  container.querySelector<HTMLElement>(`[data-select-node="${id}"]`)?.click();
  await flushView();
}

/** Read the rendered projection supplied to the tree component. */
function readTree(container: HTMLElement): LabelTreeNode[] {
  const tree = container.querySelector<HTMLElement>("[data-tree]");
  return JSON.parse(tree?.dataset.tree ?? "[]") as LabelTreeNode[];
}

beforeEach(() => {
  apiMocks.getLabelPropertyListApi.mockReset();
  apiMocks.getLabelTreeNodeListApi.mockReset();
  apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
  apiMocks.getLabelPropertyListApi.mockResolvedValue(properties);
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
});

describe("label management page", () => {
  it("routes tree search, create actions, and clear selection through the workspace", async () => {
    const container = mountPage();
    await flushView();

    expect(container.textContent).toContain("标签树");
    expect(container.textContent).toContain("选择分组或者标签查看详情");

    container.querySelector<HTMLButtonElement>('button[title="分组"]')?.click();
    await nextTick();
    expect(container.querySelector("[data-group-modal]")).not.toBeNull();

    await selectNode(container, 1);
    const labelButton =
      container.querySelector<HTMLButtonElement>('button[title="标签"]');
    expect(labelButton?.disabled).toBe(false);
    labelButton?.click();
    await nextTick();
    expect(
      container.querySelector<HTMLElement>("[data-label-modal]")?.dataset
        .nodeId,
    ).toBe("1");

    const input = container.querySelector<HTMLInputElement>(
      'input[placeholder="请输入标签或分组"]',
    );
    expect(input).not.toBeNull();
    if (input) {
      input.value = "车辆";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    await new Promise((resolve) => setTimeout(resolve, 320));
    await nextTick();
    expect(readTree(container).map((node) => node.id)).toEqual([3]);

    container.querySelector<HTMLElement>("[data-clear-selection]")?.click();
    await nextTick();
    expect(container.textContent).toContain("选择分组或者标签查看详情");
  });

  it("passes label selection to the detail panel and renders attributes", async () => {
    const container = mountPage();
    await flushView();
    await selectNode(container, 2);

    expect(apiMocks.getLabelPropertyListApi).toHaveBeenCalledWith(2);
    expect(container.textContent).toContain("肺结节");
    expect(container.textContent).toContain("业务属性");
    expect(container.textContent).toContain("1 项");
    expect(container.textContent).toContain("长径");
    expect(container.textContent).toContain("12");
    expect(container.textContent).toContain("mm");
  });

  it("keeps label metadata and renders an explicit retryable detail error", async () => {
    apiMocks.getLabelPropertyListApi.mockRejectedValue(
      new Error("属性服务不可用"),
    );
    const container = mountPage();
    await flushView();
    await selectNode(container, 2);

    expect(container.textContent).toContain("肺结节");
    expect(container.textContent).toContain("属性服务不可用");
    expect(container.textContent).toContain("重新加载");
    expect(container.textContent).not.toContain("暂无属性");
  });

  it("keeps the tree load failure retryable after remounting with the same store", async () => {
    apiMocks.getLabelTreeNodeListApi.mockRejectedValue(
      new Error("标签树服务不可用"),
    );
    const pinia = createPinia();
    const firstContainer = mountPage(pinia);
    await flushView();

    expect(firstContainer.textContent).toContain(
      "标签树加载失败，请稍后重试。",
    );

    mountedApps.pop()?.();
    const remountedContainer = mountPage(pinia);
    await flushView();

    expect(remountedContainer.textContent).toContain(
      "标签树加载失败，请稍后重试。",
    );
    expect(remountedContainer.textContent).toContain("重新加载");
  });

  it("uses saved properties after an error without an older request restoring stale state", async () => {
    let rejectPendingRequest: (error: unknown) => void = () => undefined;
    const pendingRequest = new Promise<LabelAttribute[]>((_, reject) => {
      rejectPendingRequest = reject;
    });
    apiMocks.getLabelPropertyListApi
      .mockRejectedValueOnce(new Error("属性服务不可用"))
      .mockReturnValueOnce(pendingRequest);
    const container = mountPage();
    await flushView();
    await selectNode(container, 2);

    expect(container.textContent).toContain("属性服务不可用");

    const retryButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent?.includes("重新加载"));
    retryButton?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>(".ldp-add-button")
      ?.click();
    await nextTick();
    container
      .querySelector<HTMLButtonElement>("[data-property-saved]")
      ?.click();
    await nextTick();

    expect(container.textContent).toContain("短径");
    expect(container.textContent).not.toContain("属性服务不可用");
    expect(container.querySelector(".ASpin-stub")).toBeNull();

    rejectPendingRequest(new Error("过期请求失败"));
    await flushView();

    expect(container.textContent).toContain("短径");
    expect(container.textContent).not.toContain("过期请求失败");
  });
});
