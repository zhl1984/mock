<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";

import type { TreeProps } from "ant-design-vue";
import {
  FolderOpenOutlined,
  FolderOutlined,
  TagOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

import type { LabelGroupTreeNode, LabelTreeLeafNode } from "@/api/label";
import { useLabelStore } from "@/stores/label";
import { throttle } from "@/utils/lodash";
import { deepFilter } from "@/utils/tree";

import CreateLabelGroupModal from "./CreateLabelGroupModal.vue";
import CreateLabelModal from "./CreateLabelModal.vue";

type LabelNodeId = string | number;

const emit = defineEmits<{
  select: [id: LabelNodeId | null];
}>();

const { t } = useI18n();
const labelStore = useLabelStore();
const keyword = ref("");
const expandedKeys = ref<LabelNodeId[]>([]);
const selectedKeys = ref<LabelNodeId[]>([]);
const expandedKeysBeforeSearch = ref<LabelNodeId[]>([]);
const loadFailed = ref(false);
const currentTreeData = shallowRef(labelStore.tree);
const createGroupVisible = ref(false);
const createLabelVisible = ref(false);
const canCreateLabel = computed(() => {
  const selectedId = selectedKeys.value[0];
  return (
    selectedId !== undefined &&
    labelStore.mapping.get(selectedId)?.type === "group"
  );
});

/** 节流过滤标签树，并在过滤回调中同步收集需要展开的分组。 */
const updateTreeData = throttle((value: string) => {
  const text = value.trim().toLocaleLowerCase("zh-CN");

  if (!text) {
    currentTreeData.value = labelStore.tree;
    expandedKeys.value = [...expandedKeysBeforeSearch.value];
    return;
  }

  const nextExpandedKeys: LabelNodeId[] = [];
  currentTreeData.value = deepFilter(labelStore.tree, (item) => {
    const matches = item.name.toLocaleLowerCase("zh-CN").includes(text);
    const keepNode =
      item.type === "label"
        ? matches
        : (item.children?.length ?? 0) > 0 || matches;

    if (keepNode && item.type === "group") {
      nextExpandedKeys.push(item.id);
    }

    return keepNode;
  });
  expandedKeys.value = nextExpandedKeys;
}, 300);

/** 在输入边界提取文本，首次搜索前保存用户的分组展开状态。 */
function handleSearchInput(event: Event): void {
  const value = (event.target as HTMLInputElement).value;

  if (value.trim() && !keyword.value.trim()) {
    expandedKeysBeforeSearch.value = [...expandedKeys.value];
  }

  keyword.value = value;
  updateTreeData(value);
}

/** 初始化标签树并保留可重试的失败状态。 */
async function initializePanel(): Promise<void> {
  loadFailed.value = false;

  try {
    await labelStore.initialize();
  } catch {
    loadFailed.value = true;
  }
}

/** 在只读树中按当前排序查找首个标签，不修改 store 数据。 */
function findFirstLabelId(nodes: typeof labelStore.tree): LabelNodeId | null {
  for (const node of nodes) {
    if (node.type === "label") {
      return node.id;
    }

    const childId = findFirstLabelId(node.children ?? []);

    if (childId !== null) {
      return childId;
    }
  }

  return null;
}

/** 同步用户展开的分组；搜索期间的自动展开不覆盖原始展开快照。 */
function handleExpand(keys: LabelNodeId[]): void {
  expandedKeys.value = keys;
}

/** 同步树选择；分组仅保留树内上下文，右侧详情通过 null 清空。 */
const handleSelect: NonNullable<TreeProps["onSelect"]> = (keys, info) => {
  const id = keys[0];
  const node = id === undefined ? undefined : labelStore.mapping.get(id);

  if (!info.selected || !node) {
    return;
  }

  selectedKeys.value = [node.id];
  emit("select", node.type === "label" ? node.id : null);
};

/** 打开新增分组弹窗，当前选中节点由弹窗用于推导默认父级。 */
function handleOpenCreateGroup(): void {
  createGroupVisible.value = true;
}

/** 仅允许从当前选中的分组打开新增标签弹窗。 */
function handleOpenCreateLabel(): void {
  if (!canCreateLabel.value) {
    return;
  }

  createLabelVisible.value = true;
}

/** 弹窗刷新 store 后，同步树面板自身的搜索、展开与选择状态。 */
function handleGroupCreated(node: LabelGroupTreeNode): void {
  keyword.value = "";
  currentTreeData.value = labelStore.tree;
  const createdPath = labelStore.mapping.get(node.id)?.path;
  const parentPath = createdPath
    ? createdPath.slice(0, -1)
    : node.pid === null
      ? []
      : (labelStore.mapping.get(node.pid)?.path ?? []);

  expandedKeys.value = Array.from(
    new Set([...expandedKeys.value, ...parentPath]),
  );
  selectedKeys.value = [node.id];
  emit("select", null);
}

/** 弹窗刷新 store 后，展开所属分组并选中新创建的标签。 */
function handleLabelCreated(node: LabelTreeLeafNode): void {
  keyword.value = "";
  currentTreeData.value = labelStore.tree;
  const createdPath = labelStore.mapping.get(node.id)?.path;
  const parentPath = createdPath
    ? createdPath.slice(0, -1)
    : node.pid === null
      ? []
      : (labelStore.mapping.get(node.pid)?.path ?? []);

  expandedKeys.value = Array.from(
    new Set([...expandedKeys.value, ...parentPath]),
  );
  selectedKeys.value = [node.id];
  emit("select", node.id);
}

watch(
  () => labelStore.tree,
  (tree) => {
    if (!keyword.value.trim()) {
      currentTreeData.value = tree;
    }

    const currentId = selectedKeys.value[0];
    const currentNode =
      currentId === undefined ? undefined : labelStore.mapping.get(currentId);

    // 刷新后分组和标签只要仍存在，都应保留当前树选择。
    if (currentNode) {
      return;
    }

    const firstLabelId = findFirstLabelId(tree);

    selectedKeys.value = firstLabelId === null ? [] : [firstLabelId];

    if (firstLabelId !== null) {
      emit("select", firstLabelId);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => updateTreeData.cancel());

void initializePanel();
</script>

<template>
  <a-card :bordered="false" class="label-tree-panel">
    <div class="ltp-header flex-between gap-12">
      <div class="ltp-heading">
        <h2 class="ltp-title font-lg">{{ t("labelManagement.tree.title") }}</h2>
      </div>

      <div class="ltp-actions flex gap-8">
        <a-button
          class="ltp-group-action"
          :title="t('labelManagement.tree.actions.createGroup')"
          @click="handleOpenCreateGroup"
        >
          <span class="ltp-action-icon" aria-hidden="true">+</span>
          {{ t("labelManagement.tree.actions.createGroup") }}
        </a-button>
        <a-button
          class="ltp-label-action"
          :disabled="!canCreateLabel"
          :title="t('labelManagement.tree.actions.createLabel')"
          @click="handleOpenCreateLabel"
        >
          <span class="ltp-action-icon" aria-hidden="true">+</span>
          {{ t("labelManagement.tree.actions.createLabel") }}
        </a-button>
      </div>
    </div>

    <div class="ltp-search-row">
      <a-input
        class="ltp-search"
        :placeholder="t('labelManagement.tree.searchPlaceholder')"
        :value="keyword"
        @input="handleSearchInput"
      >
        <template #prefix>
          <span class="ltp-search-icon" aria-hidden="true" />
        </template>
      </a-input>
    </div>

    <div class="ltp-content">
      <a-spin
        v-if="labelStore.status === 'loading'"
        class="ltp-state"
        :spinning="true"
        :tip="t('components.loading.tip')"
      />

      <div v-else-if="loadFailed" class="ltp-state">
        <p class="ltp-error font-sm">
          {{ t("labelManagement.tree.error.description") }}
        </p>
        <a-button size="small" @click="initializePanel">
          {{ t("labelManagement.tree.actions.retry") }}
        </a-button>
      </div>

      <a-empty
        v-else-if="labelStore.tree.length === 0"
        class="ltp-state"
        :description="t('labelManagement.tree.empty.default')"
      />

      <a-empty
        v-else-if="currentTreeData.length === 0"
        class="ltp-state"
        :description="t('labelManagement.tree.empty.search')"
      />

      <a-tree
        v-else
        v-model:expanded-keys="expandedKeys"
        v-model:selected-keys="selectedKeys"
        block-node
        class="ltp-tree"
        :field-names="{ key: 'id', title: 'name', children: 'children' }"
        :tree-data="currentTreeData"
        @expand="handleExpand"
        @select="handleSelect"
      >
        <template #title="node">
          <div class="ltp-node">
            <template v-if="node.type === 'group'">
              <FolderOpenOutlined
                v-if="node.expanded"
                class="ltp-folder"
                aria-hidden="true"
              />
              <FolderOutlined v-else class="ltp-folder" aria-hidden="true" />
            </template>
            <TagOutlined v-else class="ltp-tag" aria-hidden="true" />
            <div class="ltp-node-name pd-y-6">
              <div class="font-base font-bold">{{ node.name }}</div>
              <div class="ltp-node-desc font-xs">
                {{ node.description }}
              </div>
            </div>
          </div>
        </template>
      </a-tree>
    </div>

    <CreateLabelGroupModal
      v-model:create-group-visible="createGroupVisible"
      :node-id="selectedKeys[0] ?? null"
      @created="handleGroupCreated"
    />
    <CreateLabelModal
      v-model:create-label-visible="createLabelVisible"
      :node-id="selectedKeys[0] ?? null"
      @created="handleLabelCreated"
    />
  </a-card>
</template>

<style scoped lang="less">
.label-tree-panel {
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);

  :deep(.ant-card-body) {
    display: flex;
    height: 100%;
    min-height: 0;
    flex-direction: column;
    padding: 20px;
    overflow: hidden;
  }

  .ltp-header {
    min-height: 48px;
  }

  .ltp-heading {
    min-width: 0;
  }

  .ltp-title {
    margin: 0;
    color: var(--dm-text);
    font-weight: 600;
    line-height: 1.4;
  }

  .ltp-total {
    display: block;
    margin-top: 4px;
    color: var(--dm-text-3);
  }

  .ltp-actions {
    flex-shrink: 0;

    :deep(.ant-btn) {
      width: 42px;
      padding: 0;
    }

    :deep(.ltp-group-action) {
      width: auto;
      padding: 0 14px;
    }

    :deep(.ltp-label-action) {
      width: auto;
      padding: 0 14px;
    }
  }

  .ltp-action-icon {
    font-size: 18px;
    line-height: 1;
  }

  .ltp-search {
    width: 100%;
  }

  .ltp-search-icon {
    display: inline-block;
    width: 12px;
    height: 12px;
    border: 2px solid var(--dm-text-3);
    border-radius: 50%;
    opacity: 0.7;
    position: relative;

    &::after {
      position: absolute;
      right: -5px;
      bottom: -3px;
      width: 6px;
      height: 2px;
      border-radius: 1px;
      background: var(--dm-text-3);
      content: "";
      transform: rotate(45deg);
    }
  }

  .ltp-content {
    min-height: 0;
    flex: 1;
    margin-top: 16px;
    overflow: hidden;
  }

  .ltp-state {
    display: flex;
    height: 100%;
    align-items: center;
    justify-content: center;
    flex-direction: column;
    gap: 12px;
    overflow: hidden;
  }

  .ltp-error {
    max-width: 280px;
    margin: 0;
    color: var(--dm-text-2);
    text-align: center;
  }

  @node-height: 60px;
  :deep(.ltp-tree) {
    height: 100%;
    overflow: hidden;
    background: transparent;

    .ant-tree-treenode {
      height: @node-height;
      align-items: center;
    }

    .ant-tree-switcher {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .ant-tree-node-content-wrapper {
      height: @node-height;
      min-width: 0;
      padding-left: 10px;
    }
  }

  .ltp-node {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 8px;
  }

  .ltp-folder,
  .ltp-tag {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    color: var(--dm-primary);
    background-color: var(--dm-primary-bg);
    font-size: 16px;
    border-radius: 6px;
  }

  .ltp-node-name {
    height: @node-height;
    min-width: 0;
    overflow: hidden;
    color: var(--dm-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ltp-node-desc {
    color: var(--dm-text-3);
  }
}
</style>
