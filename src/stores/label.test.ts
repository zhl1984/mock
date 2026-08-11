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
    pid: null,
    id: "group-1",
    type: "group",
    name: "测试分组",
    code: "TEST_GROUP",
    description: "测试数据",
  },
  {
    pid: "group-1",
    id: "label-1",
    type: "label",
    name: "测试标签",
    code: "TEST_LABEL",
    description: "测试标签数据",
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
  it("sorts every tree level with groups first and names ascending", async () => {
    const unsortedNodes: LabelTreeNode[] = [
      {
        pid: null,
        id: "root-label",
        type: "label",
        name: "Z 标签",
        code: "ROOT_LABEL",
        description: "",
      },
      {
        pid: null,
        id: "group-b",
        type: "group",
        name: "B 分组",
        code: "GROUP_B",
        description: "",
      },
      {
        pid: null,
        id: "group-a",
        type: "group",
        name: "A 分组",
        code: "GROUP_A",
        description: "",
      },
      {
        pid: "group-b",
        id: "label-b",
        type: "label",
        name: "B 标签",
        code: "LABEL_B",
        description: "",
      },
      {
        pid: "group-b",
        id: "child-group",
        type: "group",
        name: "C 子分组",
        code: "CHILD_GROUP",
        description: "",
      },
      {
        pid: "group-b",
        id: "label-a",
        type: "label",
        name: "A 标签",
        code: "LABEL_A",
        description: "",
      },
    ];
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(unsortedNodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await store.initialize();

    expect(store.list).toEqual(unsortedNodes);
    expect(store.tree.map((node) => node.name)).toEqual([
      "A 分组",
      "B 分组",
      "Z 标签",
    ]);
    expect(store.tree[1]?.children.map((node) => node.name)).toEqual([
      "C 子分组",
      "A 标签",
      "B 标签",
    ]);
    expect(store.simpleTree.map((node) => node.label)).toEqual([
      "A 分组",
      "B 分组",
      "Z 标签",
    ]);
  });

  it("loads nodes automatically when the store is first used", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await store.initialize();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(1);
    expect(store.status).toBe("initialized");
    expect(store.list).toEqual(nodes);
    expect(store.tree).toEqual([
      {
        ...nodes[0],
        key: "group-1",
        path: ["group-1"],
        children: [
          {
            ...nodes[1],
            key: "label-1",
            path: ["group-1", "label-1"],
            children: [],
          },
        ],
      },
    ]);
    expect(store.simpleTree).toEqual([
      {
        value: "group-1",
        label: "测试分组",
        children: [
          {
            value: "label-1",
            label: "测试标签",
            children: [],
          },
        ],
      },
    ]);
    expect(store.mapping.get("label-1")).toEqual({
      ...nodes[1],
      key: "label-1",
      path: ["group-1", "label-1"],
      children: [],
    });
  });

  it("keeps collection contents unproxied and mapping mutable", async () => {
    apiMocks.getLabelTreeNodeListApi.mockResolvedValue(nodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await store.initialize();

    expect(Object.isFrozen(store.list)).toBe(false);
    expect(Object.isFrozen(store.tree)).toBe(false);
    expect(Object.isFrozen(store.simpleTree)).toBe(false);
    expect(isReactive(store.list)).toBe(false);
    expect(isReactive(store.tree)).toBe(false);
    expect(isReactive(store.mapping)).toBe(false);

    store.mapping.set("custom", nodes[0]);
    expect(store.mapping.get("custom")).toEqual(nodes[0]);
  });

  it("shares the in-flight request between concurrent initialization calls", async () => {
    let resolveRequest: ((value: LabelTreeNode[]) => void) | undefined;
    apiMocks.getLabelTreeNodeListApi.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    const firstPromise = store.initialize();
    const secondPromise = store.initialize();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(1);

    if (!resolveRequest) {
      throw new Error("Expected label request resolver");
    }

    resolveRequest(nodes);
    await Promise.all([firstPromise, secondPromise]);
    expect(store.list).toEqual(nodes);
  });

  it("refreshes nodes with a new request", async () => {
    apiMocks.getLabelTreeNodeListApi
      .mockResolvedValueOnce(nodes)
      .mockResolvedValueOnce([{ ...nodes[0], name: "刷新后的分组" }, nodes[1]]);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();
    await store.initialize();

    await store.refresh();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
    expect(store.list[0]?.name).toBe("刷新后的分组");
    expect(store.tree[0]?.name).toBe("刷新后的分组");
    expect(store.simpleTree[0]?.label).toBe("刷新后的分组");
    expect(store.mapping.get("group-1")?.name).toBe("刷新后的分组");
  });

  it("returns to uninitialized after failure and allows retry", async () => {
    apiMocks.getLabelTreeNodeListApi
      .mockRejectedValueOnce(new Error("load failed"))
      .mockResolvedValueOnce(nodes);
    const { useLabelStore } = await import("@/stores/label");
    const store = useLabelStore();

    await flushInitialization();
    expect(store.status).toBe("uninitialized");

    await store.initialize();

    expect(apiMocks.getLabelTreeNodeListApi).toHaveBeenCalledTimes(2);
    expect(store.status).toBe("initialized");
    expect(store.list).toEqual(nodes);
  });
});
