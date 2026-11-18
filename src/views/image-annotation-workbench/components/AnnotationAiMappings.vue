<script setup lang="ts">
import { computed, ref } from "vue";
import { Button, Select } from "ant-design-vue";
import { DeleteOutlined, ArrowRightOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import type { AiLabelMapping } from "@/api/image-annotation-assistance";
import { IMAGE_ANNOTATION_LABELS } from "../labelColors";
import { useAnnotationLabelColors } from "../useAnnotationLabelColors";

const props = defineProps<{
  value: AiLabelMapping[];
  sourceLabels: string[];
  disabled: boolean;
}>();
const emit = defineEmits<{ "update:value": [value: AiLabelMapping[]] }>();
const { t } = useI18n();
const { getColor: getImageAnnotationLabelColor } = useAnnotationLabelColors();
const source = ref<string>();
const target = ref<string>();
const targetOptions = computed(() =>
  IMAGE_ANNOTATION_LABELS.map((value) => ({
    value,
    label: value,
    color: getImageAnnotationLabelColor(value),
  })),
);
const sourceOptions = computed(() =>
  props.sourceLabels
    .filter((label) => !props.value.some((item) => item.sourceLabel === label))
    .map((value) => ({ value, label: value })),
);
const rows = computed(() =>
  props.value.map((item) => ({
    ...item,
    color: getImageAnnotationLabelColor(item.sourceLabel),
  })),
);

/** 仅允许未映射的来源新增一行，避免同一候选重复创建对象。 */
function handleAdd(): void {
  if (
    !source.value ||
    !target.value ||
    !sourceOptions.value.some((item) => item.value === source.value)
  )
    return;
  emit("update:value", [
    ...props.value,
    { sourceLabel: source.value, targetLabel: target.value },
  ]);
  source.value = undefined;
  target.value = undefined;
}
/** 修改映射不改变已有标注，只作用于下次运行。 */
function handleTarget(sourceLabel: string, targetLabel: unknown): void {
  if (typeof targetLabel !== "string") return;
  emit(
    "update:value",
    props.value.map((item) =>
      item.sourceLabel === sourceLabel ? { sourceLabel, targetLabel } : item,
    ),
  );
}
/** 移除后来源重新进入待添加下拉框。 */
function handleDelete(sourceLabel: string): void {
  emit(
    "update:value",
    props.value.filter((item) => item.sourceLabel !== sourceLabel),
  );
}
/** 下拉浮层留在工具卡片内，防止点击选项触发外部关闭。 */
function popupContainer(trigger: HTMLElement): HTMLElement {
  return trigger.closest<HTMLElement>(".annotation-tool-panel") ?? trigger;
}
</script>
<template>
  <div class="annotation-ai-mappings">
    <label class="atp-label font-sm">{{
      t("imageAnnotationAi.mapping")
    }}</label>
    <div v-for="row in rows" :key="row.sourceLabel" class="aim-row">
      <span class="aim-source font-sm"
        ><i :style="{ background: row.color }" />{{ row.sourceLabel }}</span
      >
      <ArrowRightOutlined class="aim-arrow" />
      <Select
        :value="row.targetLabel"
        :options="targetOptions"
        :disabled="disabled"
        :get-popup-container="popupContainer"
        :aria-label="
          t('imageAnnotationAi.targetFor', { label: row.sourceLabel })
        "
        class="font-sm"
        @update:value="handleTarget(row.sourceLabel, $event)"
      />
      <Button
        type="text"
        :disabled="disabled"
        :aria-label="
          t('imageAnnotationAi.deleteMapping', { label: row.sourceLabel })
        "
        @click="handleDelete(row.sourceLabel)"
        ><DeleteOutlined
      /></Button>
    </div>
    <div class="aim-row">
      <Select
        v-model:value="source"
        :options="sourceOptions"
        :disabled="disabled"
        :get-popup-container="popupContainer"
        :placeholder="t('imageAnnotationAi.sourceLabel')"
        :aria-label="t('imageAnnotationAi.sourceLabel')"
        class="font-sm"
      />
      <ArrowRightOutlined class="aim-arrow" />
      <Select
        v-model:value="target"
        :options="targetOptions"
        :disabled="disabled"
        :get-popup-container="popupContainer"
        :placeholder="t('imageAnnotationAi.targetLabel')"
        :aria-label="t('imageAnnotationAi.targetLabel')"
        class="font-sm"
      />
      <Button
        type="text"
        :disabled="disabled || !source || !target"
        :aria-label="t('imageAnnotationAi.addMapping')"
        @click="handleAdd"
        >+</Button
      >
    </div>
  </div>
</template>
<style scoped>
.annotation-ai-mappings {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.aim-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr) 28px;
  align-items: center;
  gap: 8px;
}
.aim-source {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;
}
.aim-source i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.aim-arrow {
  color: inherit;
  opacity: 0.5;
}
.aim-row :deep(.ant-btn) {
  padding: 0;
}
</style>
