<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button, Select } from "ant-design-vue";
import {
  DeleteOutlined,
  ArrowRightOutlined,
  PlusOutlined,
} from "@ant-design/icons-vue";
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
interface MappingDraft {
  id: number;
  sourceLabel?: string;
  targetLabel?: string;
}
const drafts = ref<MappingDraft[]>([]);
let nextDraftId = 0;
const targetOptions = computed(() =>
  IMAGE_ANNOTATION_LABELS.map((value) => ({
    value,
    label: value,
    color: getImageAnnotationLabelColor(value),
  })),
);
const draftRows = computed(() =>
  drafts.value.map((draft) => ({
    ...draft,
    options: props.sourceLabels
      .filter(
        (label) =>
          !props.value.some((item) => item.sourceLabel === label) &&
          !drafts.value.some(
            (item) => item.id !== draft.id && item.sourceLabel === label,
          ),
      )
      .map((value) => ({ value, label: value })),
  })),
);
const rows = computed(() =>
  props.value.map((item) => ({
    ...item,
    color: getImageAnnotationLabelColor(item.sourceLabel),
  })),
);

/** 只有主动点击添加才展示空白行，草稿不写入运行配置。 */
function handleAdd(): void {
  if (props.disabled) return;
  drafts.value.push({ id: nextDraftId++ });
}
/** 两项选择完整才提交，来源在所有已有映射和草稿中保持唯一。 */
function handleDraftChange(
  id: number,
  field: "sourceLabel" | "targetLabel",
  value: unknown,
): void {
  if (props.disabled || typeof value !== "string") return;
  const draft = drafts.value.find((item) => item.id === id);
  if (!draft) return;
  if (
    field === "sourceLabel" &&
    !draftRows.value
      .find((item) => item.id === id)
      ?.options.some((option) => option.value === value)
  )
    return;
  draft[field] = value;
  if (!draft.sourceLabel || !draft.targetLabel) return;
  emit("update:value", [
    ...props.value,
    { sourceLabel: draft.sourceLabel, targetLabel: draft.targetLabel },
  ]);
  drafts.value = drafts.value.filter((item) => item.id !== id);
}
/** 空白及未完成行可直接删除，不影响已配置的映射。 */
function handleDeleteDraft(id: number): void {
  if (props.disabled) return;
  drafts.value = drafts.value.filter((item) => item.id !== id);
}
/** 修改映射不改变已有标注，只作用于下次运行。 */
function handleTarget(sourceLabel: string, targetLabel: unknown): void {
  if (props.disabled || typeof targetLabel !== "string") return;
  emit(
    "update:value",
    props.value.map((item) =>
      item.sourceLabel === sourceLabel ? { sourceLabel, targetLabel } : item,
    ),
  );
}
/** 移除后来源重新进入待添加下拉框。 */
function handleDelete(sourceLabel: string): void {
  if (props.disabled) return;
  emit(
    "update:value",
    props.value.filter((item) => item.sourceLabel !== sourceLabel),
  );
}
// 模型目录变化后，旧模型未完成的草稿不能进入新模型配置。
watch(
  () => props.sourceLabels,
  () => {
    drafts.value = [];
  },
);
/** 下拉浮层留在工具卡片内，防止点击选项触发外部关闭。 */
function popupContainer(trigger: HTMLElement): HTMLElement {
  return trigger.closest<HTMLElement>(".annotation-tool-panel") ?? trigger;
}
</script>
<template>
  <div class="annotation-ai-mappings">
    <div class="aim-heading">
      <label class="atp-label font-sm">{{
        t("imageAnnotationAi.mapping")
      }}</label>
      <Button
        type="text"
        :disabled="disabled"
        :aria-label="t('imageAnnotationAi.addMapping')"
        :title="t('imageAnnotationAi.addMapping')"
        @click="handleAdd"
        ><PlusOutlined
      /></Button>
    </div>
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
    <div v-for="draft in draftRows" :key="draft.id" class="aim-row">
      <Select
        :value="draft.sourceLabel"
        :options="draft.options"
        :disabled="disabled"
        :get-popup-container="popupContainer"
        :placeholder="t('imageAnnotationAi.sourceLabel')"
        :aria-label="t('imageAnnotationAi.sourceLabel')"
        class="font-sm"
        @update:value="handleDraftChange(draft.id, 'sourceLabel', $event)"
      />
      <ArrowRightOutlined class="aim-arrow" />
      <Select
        :value="draft.targetLabel"
        :options="targetOptions"
        :disabled="disabled"
        :get-popup-container="popupContainer"
        :placeholder="t('imageAnnotationAi.targetLabel')"
        :aria-label="t('imageAnnotationAi.targetLabel')"
        class="font-sm"
        @update:value="handleDraftChange(draft.id, 'targetLabel', $event)"
      />
      <Button
        type="text"
        :disabled="disabled"
        :aria-label="
          t('imageAnnotationAi.deleteMapping', {
            label: draft.sourceLabel ?? '',
          })
        "
        @click="handleDeleteDraft(draft.id)"
        ><DeleteOutlined
      /></Button>
    </div>
  </div>
</template>
<style scoped>
.annotation-ai-mappings {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.aim-heading {
  display: flex;
  align-items: center;
  gap: 4px;
}
.aim-heading :deep(.ant-btn) {
  width: 24px;
  height: 24px;
  padding: 0;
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
