import { isReactive } from "vue";

import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LabelTreeNode } from "@/api/label";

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

const nodes: LabelTreeNode[] = [
  {
    parentId: 0,
    id: 1,
    nodeType: "GROUP",
    nodeName: "测试分组",
    nodeDescription: "测试数据",
    sortOrder: 1,
    children: [
      {
        parentId: 1,
        id: 2,
        nodeType: "LABEL",
        nodeName: "测试标签",
        nodeDescription: "测试标签数据",
        sortOrder: 1,
        children: [],
      },
    ],
  },
];

beforeEach(() => {
  vi.resetModules();
  apiMocks.getLabelTreeNodeListApi.mockReset();
  setActivePinia(createPinia());
});

/** 等待自动初始化 Promise 完成其微任务链。 */
async function flushInitialization(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("useLabelStore", () => {
  it("keeps the backend tree order", async () => {
    const unsortedNodes: LabelTreeNode[] = [
      {
        parentId: 0,
        id: 1,
        nodeType: "LABEL",
        nodeName: "Z 标签",
        nodeDescription: "",
        sortOrder: 3,
        children: [],
      },
      {
        parentId: 0,
        id: 2,
        nodeType: "GROUP",
        nodeName: "B 分组",
        nodeDescription: "",
        sortOrder: 2,
        children: [
          {
            parentId: 2,
            id: 4,
            nodeType: "LABEL",
            nodeName: "B 标签",
            nodeDescription: "",
            sortOrder: 3,
            children: [],
          },
          {
            parentId: 2,
            id: 5,
            nodeType: "GROUP",
            nodeName: "C 子分组",
            nodeDescription: "",
            sortOrder: 1,
            children: [],
          },
          {
            parentId: 2,
            id: 6,
            nodeType: "LABEL",
            nodeName: "A 标签",
            nodeDescription: "",
            sortOrder: 2,
            children: [],
          },
        ],
      },
      {
        parentId: 0,
        id: 3,
        nodeType: "GROUP",
        nodeName: "A 分组",
        nodeDescription: "",
        sortOrder: 1,
        children: [],
      },
    ];
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(unsortedNodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await flushInitialization();

    expect(store.list.map((node) => node.nodeName)).toEqual([
      "Z 标签",
      "B 分组",
      "B 标签",
      "C 子分组",
      "A 标签",
      "A 分组",
    ]);
    expect(store.tree.map((node) => node.nodeName)).toEqual([
      "Z 标签",
      "B 分组",
      "A 分组",
    ]);
    expect(store.tree[1]?.children.map((node) => node.nodeName)).toEqual([
      "B 标签",
      "C 子分组",
      "A 标签",
    ]);
    expect(store.simpleTree.map((node) => node.label)).toEqual([
      "Z 标签",
      "B 分组",
      "A 分组",
    ]);
  });

  it("loads nodes automatically when the store is first used", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await flushInitialization();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(1);
    expect(store.status).toBe("initialized");
    expect(store.list.map((node) => node.id)).toEqual([1, 2]);
    expect(store.tree).toEqual([
      {
        ...nodes[0],
        key: 1,
        path: [1],
        children: [
          {
            ...nodes[0]!.children[0],
            key: 2,
            path: [1, 2],
          },
        ],
      },
    ]);
    expect(store.simpleTree).toEqual([
      {
        value: 1,
        label: "测试分组",
        children: [
          {
            value: 2,
            label: "测试标签",
            children: [],
          },
        ],
      },
    ]);
    expect(store.mapping.get(2)).toEqual({
      ...nodes[0]!.children[0],
      key: 2,
      path: [1, 2],
    });
  });

  it("keeps collection contents unproxied and mapping mutable", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await flushInitialization();

    expect(Object.isFrozen(store.list)).toBe(false);
    expect(Object.isFrozen(store.tree)).toBe(false);
    expect(Object.isFrozen(store.simpleTree)).toBe(false);
    expect(isReactive(store.list)).toBe(false);
    expect(isReactive(store.tree)).toBe(false);
    expect(isReactive(store.mapping)).toBe(false);

    store.mapping.set(999, nodes[0]);
    expect(store.mapping.get(999)).toEqual(nodes[0]);
  });

  it("shares the automatically initialized request", async () => {
    let resolveRequest: ((value: LabelTreeNode[]) => void) | undefined;
    apiMocks.getLabelTreeNodeListApi.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(1);

    if (!resolveRequest) {
      throw new Error("Expected label request resolver");
    }

    resolveRequest(nodes);
    await flushInitialization();
    expect(store.list.map((node) => node.id)).toEqual([1, 2]);
  });

  it("refreshes nodes with a new request", async () => {
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce([{ ...nodes[0]!, nodeName: "刷新后的分组" }]);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();
    await flushInitialization();

    await store.refresh();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
    expect(store.list[0]?.nodeName).toBe("刷新后的分组");
    expect(store.tree[0]?.nodeName).toBe("刷新后的分组");
    expect(store.simpleTree[0]?.label).toBe("刷新后的分组");
    expect(store.mapping.get(1)?.nodeName).toBe("刷新后的分组");
  });

  it("returns to uninitialized after failure and allows retry", async () => {
    apiMocks.getLabelTreeNodeListApi
      .mockRejectedValueOnce(new Error("load failed"))
      .mockResolvedValueOnce(nodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await flushInitialization();
    expect(store.status).toBe("uninitialized");

    await store.refresh();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
    expect(store.status).toBe("initialized");
    expect(store.list.map((node) => node.id)).toEqual([1, 2]);
  });
});
