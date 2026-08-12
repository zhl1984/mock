import { ref, shallowRef } from "vue";

import { defineStore } from "pinia";

import { getLabelTreeNodeListApi, type LabelTreeNode } from "@/api/label";
import {
  deepEach,
  deepMap,
  deepMap2,
  deepSort,
  flatToTree,
  type TreeMapResult,
} from "@/utils/tree";

export type LabelLoadStatus = "uninitialized" | "loading" | "initialized";

type SimpleLabelTreeNodeData = {
  value: string | number;
  label: string;
};

export type SimpleLabelTreeNode = TreeMapResult<SimpleLabelTreeNodeData>;

export type LabelTreeDataNode = LabelTreeNode & {
  key: string | number;
  path: Array<string | number>;
};

/** 递归保留分组/标签联合类型，避免 Omit 联合后丢失标签 code 字段。 */
type LabelTreeStoreNodeResult<T> = T extends object
  ? Omit<T, "children"> & {
      children?: LabelTreeStoreNodeResult<T>[];
    }
  : never;

export type LabelTreeStoreNode = LabelTreeStoreNodeResult<LabelTreeDataNode>;

type ComparableLabelTreeNode = {
  type: LabelTreeNode["type"];
  name: string;
};

/** 将同层分组排在标签前，并在相同类型内按名称升序排列。 */
function compareLabelTreeNodes(
  left: ComparableLabelTreeNode,
  right: ComparableLabelTreeNode,
): number {
  if (left.type !== right.type) {
    return left.type === "group" ? -1 : 1;
  }

  return left.name.localeCompare(right.name, "zh-CN");
}

export const useLabelStore = defineStore("label", () => {
  const list = shallowRef<LabelTreeNode[]>([]);
  const tree = shallowRef<LabelTreeStoreNode[]>([]);
  const simpleTree = shallowRef<SimpleLabelTreeNode[]>([]);
  const mapping = shallowRef<Map<string | number, LabelTreeStoreNode>>(
    new Map(),
  );
  const status = ref<LabelLoadStatus>("uninitialized");
  let loadingPromise: Promise<void> | null = null;

  /** 首次使用时加载标签节点，并合并并发初始化请求。 */
  function initialize(): Promise<void> {
    if (status.value === "initialized") {
      return Promise.resolve();
    }

    if (loadingPromise) {
      return loadingPromise;
    }

    status.value = "loading";
    loadingPromise = getLabelTreeNodeListApi()
      .then((data) => {
        const sourceTree = flatToTree(data, "id", "pid");
        const nextTree = deepSort(
          deepMap2<(typeof sourceTree)[number], LabelTreeDataNode>(
            sourceTree,
            (node, _index, parent) => ({
              ...node,
              key: node.id,
              path: parent ? parent.path.concat(node.id) : [node.id],
            }),
          ),
          compareLabelTreeNodes,
        );

        // 同一批接口数据同步生成所有派生结构，避免刷新后出现版本不一致。
        const nextSimpleTree = deepMap(nextTree, (node) => ({
          value: node.id,
          label: node.name,
        }));
        const nextMapping = new Map<string | number, LabelTreeStoreNode>();

        // 映射增强后的树节点，使调用方可通过 ID 直接读取节点路径。
        deepEach(nextTree, (node) => {
          nextMapping.set(node.id, node);
        });
        tree.value = nextTree;
        simpleTree.value = nextSimpleTree;
        list.value = data;
        mapping.value = nextMapping;
        status.value = "initialized";
      })
      .catch((error: unknown) => {
        // 加载失败后恢复初始状态，使页面或后续调用能够重新尝试。
        status.value = "uninitialized";
        throw error;
      })
      .finally(() => {
        loadingPromise = null;
      });

    return loadingPromise;
  }

  /** 强制重新读取标签节点，用于 CRUD 操作后同步所有调用方。 */
  async function refresh(): Promise<void> {
    status.value = "uninitialized";
    await initialize();
  }

  // 获取 store 即开始懒加载，调用方仍可通过 initialize 等待同一请求完成。
  void initialize().catch(() => undefined);

  return {
    initialize,
    list,
    mapping,
    refresh,
    simpleTree,
    status,
    tree,
  };
});
