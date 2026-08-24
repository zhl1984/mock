<script setup lang="ts">
import { ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { /* deepEach2,  */ deepMap2 } from "@/utils/tree";
import type { DmTableColumnManagerConfig, DmTableRuntimeColumn } from "./types";

type ColumnTreeNode = {
  key: string;
  title: string;
  disabled?: boolean;
  disableCheckbox?: boolean;
  children?: ColumnTreeNode[];
  pid?: string;
  index: number;
  column: DmTableRuntimeColumn;
};
type DropInfo = {
  dragNode: { key: string | number; disabled?: boolean };
  node: { key: string | number; disabled?: boolean };
  dropPosition: number;
  dropToGap: boolean;
};

const props = withDefaults(
  defineProps<{
    columns: DmTableRuntimeColumn[];
    config?: boolean | DmTableColumnManagerConfig;
  }>(),
  { config: false },
);
const emit = defineEmits<{
  (event: "change", columns: DmTableRuntimeColumn[]): void;
  (event: "reset"): void;
}>();
const { t } = useI18n();
const visibleState = ref<Record<string, boolean>>({});
const initialColumns = ref<DmTableRuntimeColumn[]>([]);
const initialTreeData = ref<ColumnTreeNode[]>([]);
const treeData = ref<ColumnTreeNode[]>([]);
const nodeMap = new Map<string, ColumnTreeNode>();
const maxTreeDepth = ref<number>(0);
const checkedKeys = ref<string[]>([]);
// 找到最后一个fixed左边的和第一个fixed右边的
type FixedBoundary = { leftIndex: number; rightIndex: number };
const fixedBoundaries = ref<Record<string, FixedBoundary>>({});

/** 生成稳定列 key，供树节点、勾选状态和拖拽定位共同使用。 */
function getColumnKey(column: DmTableRuntimeColumn): string {
  return String(column.key ?? column.dataIndex ?? "");
}

/** 读取列的显隐值，优先使用用户在当前面板内的修改。 */
function getColumnVisible(column: DmTableRuntimeColumn): boolean {
  const key = getColumnKey(column);
  if (key in visibleState.value) return visibleState.value[key];
  return typeof column.visible === "boolean"
    ? column.visible
    : (column.visible?.value ?? true);
}

/** 更新列显隐，并回写完整列树。 */
function handleCheck(
  keys: Array<string | number> | { checked: Array<string | number> },
) {
  const nextKeys = (Array.isArray(keys) ? keys : keys.checked).map(String);
  checkedKeys.value = nextKeys;
  const selected = new Set(nextKeys);
  const update = (tree: ColumnTreeNode[]): ColumnTreeNode[] =>
    tree.map((node) => ({
      ...node,
      column: {
        ...node.column,
        visible: node.column.fixed
          ? getColumnVisible(node.column)
          : selected.has(node.key),
      },
      children: node.children ? update(node.children) : undefined,
    }));
  treeData.value = update(treeData.value);
  emit("change", treeToColumns(treeData.value));
}

/** 在同一父级数组内移动节点；跨层级或拖到节点内部的操作直接忽略。 */
function handleDrop(info: DropInfo) {
  if (info.dragNode.disabled) return;
  const sourceNode = nodeMap.get(String(info.dragNode.key));
  const targetNode = nodeMap.get(String(info.node.key));
  if (!sourceNode || !targetNode || sourceNode.pid !== targetNode.pid) return;
  if (!info.dropToGap) return;
  const boundary = fixedBoundaries.value[sourceNode.pid ?? "root"];
  if (!boundary) return;
  const boundaryInsertIndex =
    targetNode.index + (info.dropPosition > 0 ? 1 : 0);
  if (
    boundaryInsertIndex <= boundary.leftIndex ||
    boundaryInsertIndex > boundary.rightIndex
  )
    return;
  // TODO 判断是否是要放在最后一个fixed left的节点的后面，或者是第一个fixed right的节点的前面，如果是，可以放置
  // TODO 生成新的树数据
  const siblings = sourceNode.pid
    ? nodeMap.get(sourceNode.pid)?.children
    : treeData.value;
  if (!siblings) return;
  const sourceIndex = sourceNode.index;
  const targetIndex = targetNode.index;
  if (sourceIndex === targetIndex) return;
  const nextSiblings = sourceNode.pid
    ? nodeMap.get(sourceNode.pid)?.children
    : treeData.value;
  if (!nextSiblings) return;
  const [moved] = nextSiblings.splice(sourceIndex, 1);
  const insertIndex =
    targetIndex +
    (info.dropPosition > 0 ? 1 : 0) -
    (sourceIndex < targetIndex && info.dropPosition > 0 ? 1 : 0);
  nextSiblings.splice(insertIndex, 0, moved);
  emit("change", treeToColumns(treeData.value));
}

/** 恢复首次载入的完整树结构、顺序和显隐状态。 */
function reset() {
  visibleState.value = {};
  treeData.value = cloneTree(initialTreeData.value);
  emit("reset");
  emit("change", initialColumns.value);
}

watch(
  () => props.columns,
  (newValue /* , oldValue */) => {
    // 更新树结构数据
    checkedKeys.value = [];
    maxTreeDepth.value = 0;
    fixedBoundaries.value = {};
    nodeMap.clear();
    treeData.value = deepMap2<DmTableRuntimeColumn, ColumnTreeNode>(
      newValue || [],
      (column, index, parent, depth) => {
        // 更新最大深度
        const key = getColumnKey(column);
        maxTreeDepth.value = Math.max(depth, maxTreeDepth.value);
        if (getColumnVisible(column)) {
          checkedKeys.value.push(key);
        }
        if (column.fixed) {
          const fixed = column.fixed === "right" ? "right" : "left";
          const parentKey = parent ? getColumnKey(parent) : "root";
          const boundary = fixedBoundaries.value[parentKey] ?? {
            leftIndex: -1,
            rightIndex: Number.MAX_SAFE_INTEGER,
          };
          if (fixed === "left") boundary.leftIndex = index;
          else boundary.rightIndex = Math.min(boundary.rightIndex, index);
          fixedBoundaries.value[parentKey] = boundary;
        }
        const treeNode = {
          key,
          title: String(column.title ?? ""),
          disabled: Boolean(column.fixed),
          disableCheckbox:
            Boolean(column.fixed) ||
            (typeof column.visible === "object" &&
              !column.visible.configurable),
          pid: parent ? getColumnKey(parent) : undefined,
          index,
          column,
        };
        if (nodeMap.has(key) && import.meta.env.DEV) {
          throw new Error(`Duplicate column key: ${key}`);
        }
        nodeMap.set(key, treeNode);
        return treeNode;
      },
    );
    // 更新初始值
    // const newKeys: string[] = [];
    // const oldKeys: string[] = [];
    // deepEach2(newValue || [], (column) => {
    //   newKeys.push(getColumnKey(column));
    // });
    // deepEach2(oldValue || [], (column) => {
    //   oldKeys.push(getColumnKey(column));
    // });
    // const isSame =
    //   newKeys.length > 0 &&
    //   newKeys.length === oldKeys.length &&
    //   newKeys.every((v, i) => v === oldKeys[i]);
    // if (!isSame) {
    if (!initialColumns.value.length) {
      // 如果列变了，就更新初始数组
      initialColumns.value = deepMap2(newValue || [], (column) => ({
        ...column,
      }));
      initialTreeData.value = cloneTree(treeData.value);
    }
  },
  { immediate: true },
);

function cloneTree(tree: ColumnTreeNode[]): ColumnTreeNode[] {
  return tree.map((node) => ({
    ...node,
    children: node.children ? cloneTree(node.children) : undefined,
  }));
}

function treeToColumns(tree: ColumnTreeNode[]): DmTableRuntimeColumn[] {
  return tree.map((node) => ({
    ...node.column,
    children: node.children ? treeToColumns(node.children) : undefined,
  }));
}
</script>

<template>
  <div
    class="dm-table-column-manager"
    :class="{ 'dm-tcm--flat': maxTreeDepth === 0 }"
  >
    <a-tree
      checkable
      draggable
      :tree-data="treeData"
      :checked-keys="checkedKeys"
      @check="handleCheck"
      @drop="handleDrop"
    />
    <div class="justify-end">
      <a-button
        v-if="
          props.config !== false &&
          (typeof props.config === 'boolean' ||
            props.config.resettable !== false)
        "
        type="link"
        @click="reset"
        >{{ t("components.table.columnManager.reset") }}</a-button
      >
    </div>
  </div>
</template>

<style scoped>
.dm-tcm--flat {
  margin-left: -24px;
}
</style>
