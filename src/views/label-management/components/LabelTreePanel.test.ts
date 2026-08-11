import { createApp, h, nextTick, type Component } from "vue";

import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelTreeNode } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  getLabelTreeNodeListApi: vi.fn<() => Promise<LabelTreeNode[]>>(),
}));

vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return {
    ...actual,
    getLabelTreeNodeListApi: apiMocks.getLabelTreeNodeListApi,
  };
});

vi.mock("@ant-design/icons-vue", async () => {
  const { h } = await import("vue");

  return {
    FolderOpenOutlined: () => h("span", { "data-icon": "folder-open" }),
    FolderOutlined: () => h("span", { "data-icon": "folder" }),
    TagOutlined: () => h("span", { "data-icon": "tag" }),
  };
});

vi.mock("./CreateLabelGroupModal.vue", async () => {
  const { h } = await import("vue");

  return {
    default: {
      name: "CreateLabelGroupModal",
      props: {
        createGroupVisible: Boolean,
        nodeId: [String, Number],
      },
      emits: ["created", "update:createGroupVisible"],
      setup(props, { emit }) {
        return () =>
          props.createGroupVisible
            ? h("div", {
                "data-create-group-modal": "true",
                "data-node-id": String(props.nodeId ?? ""),
                onClick: () =>
                  emit("created", {
                    description: "新增说明",
                    id: "group-new",
                    name: "新增分组",
                    pid: "group-a",
                    type: "group",
                  }),
              })
            : null;
      },
    },
  };
});

vi.mock("./CreateLabelModal.vue", async () => {
  const { h } = await import("vue");

  return {
    default: {
      name: "CreateLabelModal",
      props: {
        createLabelVisible: Boolean,
        nodeId: [String, Number],
      },
      emits: ["created", "update:createLabelVisible"],
      setup(props, { emit }) {
        return () =>
          props.createLabelVisible
            ? h("div", {
                "data-create-label-modal": "true",
                "data-node-id": String(props.nodeId ?? ""),
                onClick: () =>
                  emit("created", {
                    code: "LABEL_NEW",
                    description: "新增标签说明",
                    id: "label-new",
                    name: "新增标签",
                    pid: "group-a",
                    type: "label",
                  }),
              })
            : null;
      },
    },
  };
});

/** 将 Ant Design Vue 替换为保留组件输入输出契约的轻量测试组件。 */
vi.mock("ant-design-vue/es", async () => {
  const { h } = await import("vue");
  const passthrough = (name: string) => ({
    name,
    setup(_, { slots }) {
      return () => h("div", { class: `${name}-stub` }, slots.default?.());
    },
  });

  return {
    Button: {
      name: "AButton",
      props: {
        disabled: Boolean,
        title: { type: String, default: "" },
      },
      emits: ["click"],
      setup(props, { emit, slots }) {
        return () =>
          h(
            "button",
            {
              disabled: props.disabled,
              title: props.title,
              onClick: () => emit("click"),
            },
            [slots.icon?.(), slots.default?.()],
          );
      },
    },
    Card: passthrough("ACard"),
    Empty: {
      name: "AEmpty",
      props: { description: { type: String, default: "" } },
      setup(props) {
        return () => h("div", { "data-empty": "true" }, props.description);
      },
    },
    Input: {
      name: "AInput",
      props: {
        value: { type: String, default: "" },
        placeholder: { type: String, default: "" },
      },
      emits: ["update:value"],
      setup(props, { emit }) {
        return () =>
          h("input", {
            value: props.value,
            placeholder: props.placeholder,
            onInput: (event: Event) =>
              emit("update:value", (event.target as HTMLInputElement).value),
          });
      },
    },
    Spin: {
      name: "ASpin",
      props: {
        spinning: Boolean,
        tip: { type: String, default: "" },
      },
      setup(props, { slots }) {
        return () =>
          h("div", { "data-spinning": String(props.spinning) }, [
            props.spinning ? props.tip : null,
            slots.default?.(),
          ]);
      },
    },
    Tree: {
      name: "ATree",
      props: {
        expandedKeys: { type: Array, default: () => [] },
        selectedKeys: { type: Array, default: () => [] },
        treeData: { type: Array, default: () => [] },
      },
      emits: ["expand", "select"],
      setup(props, { emit, slots }) {
        const renderTitles = (treeData: LabelTreeNode[]) =>
          treeData.flatMap((node) => [
            slots.title?.({
              ...node,
              expanded: props.expandedKeys.includes(node.id),
            }),
            ...(node.children ? renderTitles(node.children) : []),
          ]);

        return () =>
          h(
            "div",
            {
              "data-expanded-keys": JSON.stringify(props.expandedKeys ?? []),
              "data-selected-keys": JSON.stringify(props.selectedKeys ?? []),
              "data-tree": JSON.stringify(props.treeData ?? []),
              onClick: (event: MouseEvent) => {
                const target = event.target as HTMLElement;
                const id = target.dataset.nodeId;
                const type = target.dataset.nodeType;

                if (target.dataset.action === "expand") {
                  emit("expand", JSON.parse(target.dataset.keys ?? "[]"));
                  return;
                }

                if (id && type) {
                  emit("select", [id], {
                    node: { id, type },
                    selected: true,
                  });
                }
              },
            },
            renderTitles(props.treeData as LabelTreeNode[]),
          );
      },
    },
  };
});

import LabelTreePanel from "./LabelTreePanel.vue";

const nodes: LabelTreeNode[] = [
  {
    pid: null,
    id: "group-a",
    type: "group",
    name: "影像标签",
    code: "GROUP_A",
    description: "",
  },
  {
    pid: "group-a",
    id: "label-a",
    type: "label",
    name: "结节",
    code: "LABEL_A",
    description: "",
  },
  {
    pid: "group-a",
    id: "label-b",
    type: "label",
    name: "甲状腺",
    code: "LABEL_B",
    description: "",
  },
  {
    pid: null,
    id: "group-b",
    type: "group",
    name: "点云标签",
    code: "GROUP_B",
    description: "",
  },
  {
    pid: "group-b",
    id: "label-c",
    type: "label",
    name: "车辆",
    code: "LABEL_C",
    description: "",
  },
];

type MountedPanel = {
  container: HTMLDivElement;
  emitted: Array<string | number | null>;
  unmount: () => void;
};

const mountedPanels: MountedPanel[] = [];

/** 等待 store 请求和 Vue 渲染微任务全部完成。 */
async function flushView(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}

/** 挂载真实面板，并只在应用边界安装 Pinia 与国际化依赖。 */
function mountPanel(): MountedPanel {
  const emitted: Array<string | number | null> = [];
  const container = document.createElement("div");
  const Root = {
    setup() {
      return () =>
        h(LabelTreePanel as Component, {
          onSelect: (id: string | number | null) => emitted.push(id),
        });
    },
  };
  const app = createApp(Root);

  app.use(createPinia());
  app.use(
    createI18n({
      legacy: false,
      locale: "zh-CN",
      messages: { "zh-CN": zhCN },
    }),
  );
  app.mount(container);

  const mounted = { container, emitted, unmount: () => app.unmount() };
  mountedPanels.push(mounted);
  return mounted;
}

/** 读取树桩暴露的树数据，断言实际传给树组件的筛选结果。 */
function readTree(container: HTMLElement): LabelTreeNode[] {
  const tree = container.querySelector<HTMLElement>("[data-tree]");
  return JSON.parse(tree?.dataset.tree ?? "[]") as LabelTreeNode[];
}

/** 模拟搜索输入，驱动组件的双向绑定行为。 */
async function search(container: HTMLElement, keyword: string): Promise<void> {
  const input = container.querySelector("input");

  if (!input) {
    throw new Error("Expected label tree search input");
  }

  input.value = keyword;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 320));
  await nextTick();
}

beforeEach(() => {
  apiMocks.getLabelTreeNodeListApi.mockReset();
});

afterEach(() => {
  mountedPanels.splice(0).forEach(({ unmount }) => unmount());
});

describe("LabelTreePanel", () => {
  it("switches the group icon with its expanded state", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container } = mountPanel();
    await flushView();
    const tree = container.querySelector<HTMLElement>("[data-tree]");

    expect(container.querySelectorAll("[data-icon='folder']")).toHaveLength(2);
    expect(container.querySelector("[data-icon='folder-open']")).toBeNull();
    expect(container.querySelectorAll("[data-icon='tag']")).toHaveLength(3);

    tree?.setAttribute("data-action", "expand");
    tree?.setAttribute("data-keys", '["group-a"]');
    tree?.click();
    await nextTick();

    expect(container.querySelectorAll("[data-icon='folder']")).toHaveLength(1);
    expect(
      container.querySelectorAll("[data-icon='folder-open']"),
    ).toHaveLength(1);
  });

  it("automatically selects the first label after loading", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { emitted } = mountPanel();

    await flushView();

    expect(emitted).toEqual(["label-c"]);
  });

  it("selects groups with a null detail id and labels with their id", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container, emitted } = mountPanel();
    await flushView();
    emitted.length = 0;
    const tree = container.querySelector<HTMLElement>("[data-tree]");

    tree?.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
      }),
    );
    tree?.setAttribute("data-node-id", "group-a");
    tree?.setAttribute("data-node-type", "group");
    tree?.click();
    expect(emitted).toEqual([null]);

    tree?.setAttribute("data-node-id", "label-b");
    tree?.setAttribute("data-node-type", "label");
    tree?.click();
    expect(emitted).toEqual([null, "label-b"]);
  });

  it("opens group creation with the selected node id", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container } = mountPanel();
    await flushView();
    const tree = container.querySelector<HTMLElement>("[data-tree]");

    tree?.setAttribute("data-node-id", "group-a");
    tree?.setAttribute("data-node-type", "group");
    tree?.click();
    const groupButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("分组"),
    );
    groupButton?.click();
    await nextTick();

    const modal = container.querySelector<HTMLElement>(
      "[data-create-group-modal]",
    );
    expect(modal?.dataset.nodeId).toBe("group-a");
  });

  it("enables label creation only for a selected group", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container } = mountPanel();
    await flushView();
    const tree = container.querySelector<HTMLElement>("[data-tree]");
    const labelButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("标签"),
    );

    expect(labelButton?.disabled).toBe(true);
    tree?.setAttribute("data-node-id", "group-a");
    tree?.setAttribute("data-node-type", "group");
    tree?.click();
    await nextTick();
    expect(labelButton?.disabled).toBe(false);

    labelButton?.click();
    await nextTick();
    expect(
      container.querySelector<HTMLElement>("[data-create-label-modal]")?.dataset
        .nodeId,
    ).toBe("group-a");

    tree?.setAttribute("data-node-id", "label-a");
    tree?.setAttribute("data-node-type", "label");
    tree?.click();
    await nextTick();
    expect(labelButton?.disabled).toBe(true);
  });

  it("selects and expands a label after creation", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container, emitted } = mountPanel();
    await flushView();
    const tree = container.querySelector<HTMLElement>("[data-tree]");

    tree?.setAttribute("data-node-id", "group-a");
    tree?.setAttribute("data-node-type", "group");
    tree?.click();
    await nextTick();
    const labelButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("标签"),
    );
    labelButton?.click();
    await nextTick();
    container.querySelector<HTMLElement>("[data-create-label-modal]")?.click();
    await nextTick();

    expect(tree?.dataset.selectedKeys).toBe('["label-new"]');
    expect(tree?.dataset.expandedKeys).toContain("group-a");
    expect(emitted.at(-1)).toBe("label-new");
  });

  it("uses the selected label parent and selects a group after creation", async () => {
    const createdNodes: LabelTreeNode[] = [
      ...nodes,
      {
        description: "新增说明",
        id: "group-new",
        name: "新增分组",
        pid: "group-a",
        type: "group",
      },
    ];
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce(createdNodes);
    const { container, emitted } = mountPanel();
    await flushView();
    const tree = container.querySelector<HTMLElement>("[data-tree]");

    tree?.setAttribute("data-node-id", "label-a");
    tree?.setAttribute("data-node-type", "label");
    tree?.click();
    const groupButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("分组"),
    );
    groupButton?.click();
    await nextTick();
    const modal = container.querySelector<HTMLElement>(
      "[data-create-group-modal]",
    );
    expect(modal?.dataset.nodeId).toBe("label-a");

    modal?.click();
    await flushView();
    await flushView();

    expect(emitted.at(-1)).toBeNull();
    const refreshedTree = container.querySelector<HTMLElement>("[data-tree]");
    expect(refreshedTree?.dataset.selectedKeys).toBe('["group-new"]');
    expect(refreshedTree?.dataset.expandedKeys).toContain("group-a");
  });

  it("retains a matching label and its ancestor group", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container } = mountPanel();
    await flushView();

    await search(container, "结节");

    expect(readTree(container)).toMatchObject([
      {
        id: "group-a",
        children: [{ id: "label-a" }],
      },
    ]);
  });

  it("does not retain unmatched descendants when a group name matches", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container } = mountPanel();
    await flushView();

    await search(container, "影像");

    expect(readTree(container)[0]?.children).toEqual([]);
  });

  it("restores expanded keys after search is cleared", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container } = mountPanel();
    await flushView();
    const tree = container.querySelector<HTMLElement>("[data-tree]");

    tree?.setAttribute("data-action", "expand");
    tree?.setAttribute("data-keys", '["group-b"]');
    tree?.click();
    tree?.removeAttribute("data-action");
    await search(container, "影像");
    await search(container, "");

    expect(tree?.dataset.expandedKeys).toBe('["group-b"]');
  });

  it("renders loading and API error states", async () => {
    let rejectRequest: ((reason: Error) => void) | undefined;
    apiMocks.getLabelTreeNodeListApi.mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectRequest = reject;
        }),
    );
    const { container } = mountPanel();

    expect(container.querySelector("[data-spinning='true']")).not.toBeNull();
    rejectRequest?.(new Error("load failed"));
    await flushView();
    expect(container.textContent).toContain("标签树加载失败");
  });

  it("renders default-empty and search-empty states", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValueOnce([]);
    const emptyPanel = mountPanel();
    await flushView();
    expect(emptyPanel.container.textContent).toContain("暂无标签");
    emptyPanel.unmount();

    apiMocks.getLabelTreeNodeListApi.mockResolvedValueOnce(nodes);
    const searchPanel = mountPanel();
    await flushView();
    await search(searchPanel.container, "不存在");
    expect(searchPanel.container.textContent).toContain(
      "没有找到匹配的分组或标签",
    );
  });
});
