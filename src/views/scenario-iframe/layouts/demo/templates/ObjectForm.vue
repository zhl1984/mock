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
        <!-- 对象只保存标注 ID，直接展示已有关系，不推断标注名称或绘制数据。 -->
        <ul
          v-if="allowMultipleAnnotationsPerObject && item.annotations.length"
          class="sof-annotations"
        >
          <li
            v-for="annotationKey in item.annotations"
            :key="annotationKey"
            class="sof-annotation"
            :class="{
              'sof-annotation--active': annotationKey === props.annotationId,
            }"
            @click.stop="
              emit('annotation-active', {
                objectId: item.id,
                annotationId: annotationKey,
              })
            "
          >
            {{ annotationKey }}
            <a-button
              type="text"
              size="small"
              title="删除标注关联"
              class="sof-annotation-delete"
              @click.stop="
                emit('annotation-delete', {
                  objectId: item.id,
                  annotationId: annotationKey,
                })
              "
            >
              <DeleteOutlined />
            </a-button>
          </li>
        </ul>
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

import type { ScenarioLabelPanelObject } from "../../../type";

const props = withDefaults(
  defineProps<{
    items?: ScenarioLabelPanelObject[];
    active?: string | number | null;
    annotationId?: string | number | null;
    /** 与新增策略共用配置；关闭时仅隐藏子层级，不改变历史关系。 */
    allowMultipleAnnotationsPerObject?: boolean;
  }>(),
  {
    items: () => [],
    active: null,
    annotationId: null,
    allowMultipleAnnotationsPerObject: true,
  },
);

const emit = defineEmits<{
  (event: "list-change", value: ScenarioLabelPanelObject[]): void;
  (event: "active-change", value: string | number | null): void;
  (
    event: "annotation-active",
    value: { objectId: string | number; annotationId: string | number },
  ): void;
  (
    event: "annotation-delete",
    value: { objectId: string | number; annotationId: string | number },
  ): void;
  (event: "relate", value: ScenarioLabelPanelObject): void;
  (event: "merge", value: ScenarioLabelPanelObject): void;
  (event: "delete", value: ScenarioLabelPanelObject): void;
}>();

const editingId = ref<string | number | null>(null);
const editingName = ref("");

/** 切换对象激活状态；再次点击当前对象允许取消选择。 */
function handleActiveChange(id: string | number) {
  emit("active-change", props.active === id ? null : id);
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
  // 删除激活对象仅清空选择，不强制激活其他对象，包括列表变空的情况。
  if (props.active === item.id) emit("active-change", null);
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
  flex-wrap: wrap;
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

.sof-annotations {
  flex-basis: 100%;
  min-width: 0;
  margin: 0;
  padding-left: 20px;
}

.sof-annotation {
  overflow-wrap: anywhere;
  cursor: pointer;
}

.sof-annotation--active {
  color: #1677ff;
  font-weight: 600;
}

.sof-annotation-delete {
  margin-left: 4px;
}
</style>
