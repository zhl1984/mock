<template>
  <div class="scenario-object-form">
    <div v-if="items.length === 0" class="sof-item">
      当前暂无对象，可以通过标注来创建对象
    </div>
    <div v-else class="sof-list">
      <div
        v-for="item in items"
        :key="item.id"
        class="sof-item"
        :class="{ 'sof-item--active': item.id === active }"
        @click="handleActiveChange(item.id)"
      >
        <a-input
          v-if="editingId === item.id"
          v-model:value="editingName"
          class="sof-name-input"
          @click.stop
          @press-enter.stop="handleSaveRename(item)"
        />
        <span v-else class="sof-name">{{ item.label }}</span>
        <span class="sof-actions" @click.stop>
          <template v-if="editingId === item.id">
            <a-button
              type="text"
              size="small"
              title="保存名称"
              @click="handleSaveRename(item)"
            >
              <CheckOutlined />
            </a-button>
            <a-button
              type="text"
              size="small"
              title="撤销重命名"
              @click="handleCancelRename"
            >
              <CloseOutlined />
            </a-button>
          </template>
          <template v-else>
            <a-button
              type="text"
              size="small"
              title="重命名"
              @click="handleStartRename(item)"
            >
              <EditOutlined />
            </a-button>
            <a-button
              type="text"
              size="small"
              title="关联标签"
              @click="emit('relate', item)"
            >
              <LinkOutlined />
            </a-button>
            <a-button
              type="text"
              size="small"
              title="合并对象"
              @click="emit('merge', item)"
            >
              <MergeCellsOutlined />
            </a-button>
            <a-button
              type="text"
              size="small"
              title="删除对象"
              @click="handleDelete(item)"
            >
              <DeleteOutlined />
            </a-button>
          </template>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  LinkOutlined,
  MergeCellsOutlined,
} from "@ant-design/icons-vue";

import type { ScenarioLabelPanelObject } from "../type";

const props = withDefaults(
  defineProps<{
    items?: ScenarioLabelPanelObject[];
    active?: string | number | null;
  }>(),
  { items: () => [], active: null },
);

const emit = defineEmits<{
  (event: "list-change", value: ScenarioLabelPanelObject[]): void;
  (event: "active-change", value: string | number): void;
  (event: "relate", value: ScenarioLabelPanelObject): void;
  (event: "merge", value: ScenarioLabelPanelObject): void;
  (event: "delete", value: ScenarioLabelPanelObject): void;
}>();

const editingId = ref<string | number | null>(null);
const editingName = ref("");

/** 激活当前对象并通知面板切换属性表单。 */
function handleActiveChange(id: string | number) {
  emit("active-change", id);
}

/** 进入当前对象的重命名编辑态。 */
function handleStartRename(item: ScenarioLabelPanelObject) {
  editingId.value = item.id;
  editingName.value = item.label;
}

/** 保存名称并同步对象列表，空名称保留原名称。 */
function handleSaveRename(item: ScenarioLabelPanelObject) {
  const label = editingName.value.trim() || item.label;
  const list = props.items.map((current) =>
    current.id === item.id ? { ...current, label } : current,
  );
  editingId.value = null;
  editingName.value = "";
  emit("list-change", list);
}

/** 撤销当前重命名，不修改对象列表。 */
function handleCancelRename() {
  editingId.value = null;
  editingName.value = "";
}

/** 删除对象并同步剩余列表，同时避免继续选中已删除对象。 */
function handleDelete(item: ScenarioLabelPanelObject) {
  const list = props.items.filter((current) => current.id !== item.id);
  emit("list-change", list);
  emit("delete", item);
  if (props.active === item.id && list[0]) emit("active-change", list[0].id);
}
</script>

<style scoped>
.scenario-object-form {
  width: 100%;
  height: 100%;
}

.sof-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sof-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  line-height: 32px;
  padding: 6px 8px;
  border: 1px solid transparent;
  cursor: pointer;
}

.sof-item--active {
  border-color: #1677ff;
  background: #e6f4ff;
}

.sof-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sof-name-input {
  flex: 1;
  min-width: 0;
}

.sof-label {
  color: #8c8c8c;
  font-size: 12px;
}

.sof-actions {
  display: inline-flex;
  flex-shrink: 0;
}
</style>
