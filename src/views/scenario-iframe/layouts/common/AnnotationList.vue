<template>
  <ul
    v-if="object.annotations.length"
    class="scenario-annotation-list"
    @click.stop
  >
    <li
      v-for="id in object.annotations"
      :key="id"
      class="sal-item"
      :class="{ 'sal-item--active': id === active }"
    >
      <button
        type="button"
        class="sal-select"
        :aria-pressed="id === active"
        :disabled="object.visible === false"
        :title="String(id)"
        @click="handleActive(id)"
      >
        {{ names[String(id)] || String(id) }}
      </button>
      <a-button
        v-if="!disabled"
        type="text"
        size="small"
        :title="$t('scenarioTemplates.deleteAnnotation')"
        :aria-label="$t('scenarioTemplates.deleteAnnotation')"
        @click="handleDelete(id)"
        ><DeleteOutlined
      /></a-button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { DeleteOutlined } from "@ant-design/icons-vue";
import type { ScenarioLabelPanelObject } from "../../type";
import type { ScenarioTemplateItemId } from "../../templates/types";

const props = withDefaults(
  defineProps<{
    object: ScenarioLabelPanelObject;
    active: ScenarioTemplateItemId | null;
    names?: Record<string, string>;
    disabled?: boolean;
  }>(),
  { names: () => ({}), disabled: false },
);
const emit = defineEmits<{
  (
    event: "active",
    value: {
      objectId: ScenarioTemplateItemId;
      annotationId: ScenarioTemplateItemId;
    },
  ): void;
  (
    event: "delete",
    value: {
      objectId: ScenarioTemplateItemId;
      annotationId: ScenarioTemplateItemId;
    },
  ): void;
}>();

/** 使用真实关联身份通知宿主定位；隐藏对象保留关系但不可定位。 */
function handleActive(annotationId: ScenarioTemplateItemId) {
  if (props.object.visible === false) return;
  emit("active", { objectId: props.object.id, annotationId });
}

/** 只发出删除意图，等待宿主成功快照，不在展示组件中删除关联。 */
function handleDelete(annotationId: ScenarioTemplateItemId) {
  if (props.disabled) return;
  emit("delete", { objectId: props.object.id, annotationId });
}
</script>

<style scoped>
/* 对象 suffix 独占末行，不挤压对象名称和已有操作按钮。 */
.scenario-annotation-list {
  order: 1;
  flex-basis: 100%;
  min-width: 0;
  margin: 0;
  padding-left: 16px;
  list-style: none;
}
.sal-item {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  box-sizing: border-box;
  padding: 0 4px;
  border: 1px solid transparent;
  border-radius: 4px;
}
.sal-item--active {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.sal-select {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: inherit;
  font: inherit;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.sal-select[aria-pressed="true"] {
  color: var(--dm-primary);
}
.sal-select:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
