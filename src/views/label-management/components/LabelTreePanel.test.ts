import { createApp, h, nextTick, type Component } from "vue";

import { createPinia } from "pinia";
import { createI18n } from "vue-i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelTreeNode } from "@/api/label";
import zhCN from "@/locales/messages/zh-CN";

const apiMocks = vi.hoisted(() => ({
  deleteLabelTreeNodeApi: vi.fn<(id: string | number) => Promise<void>>(),
  getLabelTreeNodeListApi: vi.fn<() => Promise<LabelTreeNode[]>>(),
}));
const uiMocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("@/api/label", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/label")>();
  return {
    ...actual,
    deleteLabelTreeNodeApi: apiMocks.deleteLabelTreeNodeApi,
    getLabelTreeNodeListApi: apiMocks.getLabelTreeNodeListApi,
  };
});

vi.mock("ant-design-vue", () => ({
  message: { warning: uiMocks.warning },
  Modal: { confirm: uiMocks.confirm },
}));

vi.mock("@ant-design/icons-vue", async () => {
  const { h } = await import("vue");

  return {
    FolderOpenOutlined: () => h("span", { "data-icon": "folder-open" }),
    FolderOutlined: () => h("span", { "data-icon": "folder" }),
    DeleteOutlined: () => h("span", { "data-icon": "delete" }),
    EditOutlined: () => h("span", { "data-icon": "edit" }),
    ExclamationCircleOutlined: () => h("span", { "data-icon": "exclamation" }),
    TagOutlined: () => h("span", { "data-icon": "tag" }),
  };
});

vi.mock("./LabelGroupModal.vue", async () => {
  const { h } = await import("vue");

  return {
    default: {
      name: "LabelGroupModal",
      props: {
        groupVisible: Boolean,
        mode: String,
        nodeId: [String, Number],
      },
      emits: ["saved", "update:groupVisible"],
      setup(props, { emit }) {
        return () =>
          props.groupVisible
            ? h("div", {
                "data-group-modal": "true",
                "data-mode": String(props.mode),
                "data-node-id": String(props.nodeId ?? ""),
                onClick: () =>
                  emit("saved", {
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

vi.mock("./LabelModal.vue", async () => {
  const { h } = await import("vue");

  return {
    default: {
      name: "LabelModal",
      props: {
        labelVisible: Boolean,
        mode: String,
        nodeId: [String, Number],
      },
      emits: ["saved", "update:labelVisible"],
      setup(props, { emit }) {
        return () =>
          props.labelVisible
            ? h("div", {
                "data-label-modal": "true",
                "data-mode": String(props.mode),
                "data-node-id": String(props.nodeId ?? ""),
                onClick: () =>
                  emit("saved", {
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
  apiMocks.deleteLabelTreeNodeApi.mockReset();
  apiMocks.getLabelTreeNodeListApi.mockReset();
  uiMocks.confirm.mockReset();
  uiMocks.warning.mockReset();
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

  it("keeps the tree unselected after initial loading", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container, emitted } = mountPanel();

    await flushView();

    expect(emitted).toEqual([]);
    expect(
      container.querySelector<HTMLElement>("[data-tree]")?.dataset.selectedKeys,
    ).toBe("[]");
  });

  it("emits node ids for both groups and labels", async () => {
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
    expect(emitted).toEqual(["group-a"]);

    tree?.setAttribute("data-node-id", "label-b");
    tree?.setAttribute("data-node-type", "label");
    tree?.click();
    expect(emitted).toEqual(["group-a", "label-b"]);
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

    const modal = container.querySelector<HTMLElement>("[data-group-modal]");
    expect(modal?.dataset.nodeId).toBe("group-a");
  });

  it("enables label creation for any selected node", async () => {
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
      container.querySelector<HTMLElement>("[data-label-modal]")?.dataset
        .nodeId,
    ).toBe("group-a");

    tree?.setAttribute("data-node-id", "label-a");
    tree?.setAttribute("data-node-type", "label");
    tree?.click();
    await nextTick();
    expect(labelButton?.disabled).toBe(false);

    labelButton?.click();
    await nextTick();
    expect(
      container.querySelector<HTMLElement>("[data-label-modal]")?.dataset
        .nodeId,
    ).toBe("label-a");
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
    container.querySelector<HTMLElement>("[data-label-modal]")?.click();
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
    const modal = container.querySelector<HTMLElement>("[data-group-modal]");
    expect(modal?.dataset.nodeId).toBe("label-a");

    modal?.click();
    await flushView();
    await flushView();

    expect(emitted.at(-1)).toBe("group-new");
    const refreshedTree = container.querySelector<HTMLElement>("[data-tree]");
    expect(refreshedTree?.dataset.selectedKeys).toBe('["group-new"]');
    expect(refreshedTree?.dataset.expandedKeys).toContain("group-a");
  });

  it("opens the matching edit modal without selecting the tree node", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container, emitted } = mountPanel();
    await flushView();
    emitted.length = 0;

    container
      .querySelector<HTMLButtonElement>(
        "[data-node-action='edit'][data-node-id='group-a']",
      )
      ?.click();
    await nextTick();
    const groupModal =
      container.querySelector<HTMLElement>("[data-group-modal]");
    expect(groupModal?.dataset.mode).toBe("edit");
    expect(groupModal?.dataset.nodeId).toBe("group-a");
    expect(emitted).toEqual([]);

    groupModal?.dispatchEvent(new Event("close"));
    container
      .querySelector<HTMLButtonElement>(
        "[data-node-action='edit'][data-node-id='label-a']",
      )
      ?.click();
    await nextTick();
    const labelModal =
      container.querySelector<HTMLElement>("[data-label-modal]");
    expect(labelModal?.dataset.mode).toBe("edit");
    expect(labelModal?.dataset.nodeId).toBe("label-a");
    expect(emitted).toEqual([]);
  });

  it("confirms label deletion and refreshes the tree", async () => {
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce(nodes.filter((node) => node.id !== "label-a"));
    apiMocks.deleteLabelTreeNodeApi.mockResolvedValue();
    const { container, emitted } = mountPanel();
    await flushView();
    const tree = container.querySelector<HTMLElement>("[data-tree]");

    tree?.setAttribute("data-node-id", "label-a");
    tree?.setAttribute("data-node-type", "label");
    tree?.click();

    container
      .querySelector<HTMLButtonElement>(
        "[data-node-action='delete'][data-node-id='label-a']",
      )
      ?.click();

    expect(uiMocks.confirm).toHaveBeenCalledOnce();
    const config = uiMocks.confirm.mock.calls[0]?.[0] as
      | { onOk?: () => Promise<void>; title?: string }
      | undefined;
    expect(config?.title).toBe("删除标签");
    await config?.onOk?.();
    await flushView();

    expect(apiMocks.deleteLabelTreeNodeApi).toHaveBeenCalledWith("label-a");
    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
    expect(
      container.querySelector<HTMLElement>("[data-tree]")?.dataset.selectedKeys,
    ).toBe("[]");
    expect(emitted.at(-1)).toBeNull();
  });

  it("warns instead of deleting a group with descendant labels", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { container } = mountPanel();
    await flushView();

    container
      .querySelector<HTMLButtonElement>(
        "[data-node-action='delete'][data-node-id='group-a']",
      )
      ?.click();

    expect(uiMocks.warning).toHaveBeenCalledWith(
      "影像标签 分组下面有标签，不能删除！",
    );
    expect(uiMocks.confirm).not.toHaveBeenCalled();
    expect(apiMocks.deleteLabelTreeNodeApi).not.toHaveBeenCalled();
  });

  it("confirms deletion for an empty group", async () => {
    const emptyGroupNodes: LabelTreeNode[] = [
      {
        description: "",
        id: "group-empty",
        name: "空分组",
        pid: null,
        type: "group",
      },
    ];
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(emptyGroupNodes);
    const { container } = mountPanel();
    await flushView();

    container
      .querySelector<HTMLButtonElement>(
        "[data-node-action='delete'][data-node-id='group-empty']",
      )
      ?.click();

    const config = uiMocks.confirm.mock.calls[0]?.[0] as
      | { content?: string; title?: string }
      | undefined;
    expect(config?.title).toBe("删除分组");
    expect(config?.content).toBe("确认删除 空分组 吗？");
    expect(apiMocks.deleteLabelTreeNodeApi).not.toHaveBeenCalled();
  });

  it("directly cascades a group-only subtree without confirmation", async () => {
    const groupOnlyNodes: LabelTreeNode[] = [
      {
        description: "",
        id: "group-root",
        name: "空分组树",
        pid: null,
        type: "group",
      },
      {
        description: "",
        id: "group-child",
        name: "空子分组",
        pid: "group-root",
        type: "group",
      },
    ];
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(groupOnlyNodes)
      .mockResolvedValueOnce([]);
    apiMocks.deleteLabelTreeNodeApi.mockResolvedValue();
    const { container } = mountPanel();
    await flushView();

    container
      .querySelector<HTMLButtonElement>(
        "[data-node-action='delete'][data-node-id='group-root']",
      )
      ?.click();
    await flushView();

    expect(uiMocks.confirm).not.toHaveBeenCalled();
    expect(apiMocks.deleteLabelTreeNodeApi).toHaveBeenCalledWith("group-root");
    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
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
