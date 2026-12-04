<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Checkbox, Modal } from "ant-design-vue";
import { CloseCircleOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { IMAGE_ANNOTATION_LABELS } from "../labelColors";
import {
  cloneLabelDisplaySelection,
  COMMON_LABEL_FIELDS,
  DEFAULT_LABEL_DISPLAY_FIELDS,
  DEFAULT_COMMON_LABEL_FIELDS,
  getLabelDisplayFields,
  type LabelDisplayField,
  type LabelDisplaySelection,
} from "../labelDisplay";
import "@/styles/components/designer-modal.less";

const props = defineProps<{
  open: boolean;
  light: boolean;
  selection?: LabelDisplaySelection;
  showAttributeNames?: boolean;
  commonFields?: LabelDisplayField[];
  showTrackId?: boolean;
}>();
const emit = defineEmits<{
  cancel: [];
  confirm: [
    selection: LabelDisplaySelection,
    showAttributeNames: boolean,
    commonFields: LabelDisplayField[],
  ];
}>();
const { t } = useI18n();
const selectedLabel = ref("general");
const draftShowAttributeNames = ref(false);
const draftCommonFields = ref<LabelDisplayField[]>([]);
const tabs = computed(() => [
  { key: "general", name: t("imageAnnotationSettings.general") },
  ...IMAGE_ANNOTATION_LABELS.map((label) => ({ key: label, name: label })),
]);
const draft = ref<LabelDisplaySelection>({});
const commonOptions = computed(() =>
  COMMON_LABEL_FIELDS.filter((field) => field !== "trackId" || props.showTrackId),
);
const fields = computed(() =>
  getLabelDisplayFields(selectedLabel.value).filter(
    (field) => !DEFAULT_LABEL_DISPLAY_FIELDS.includes(field),
  ),
);
const selectedFields = computed(() =>
  (draft.value[selectedLabel.value] ?? []).filter(
    (field) => !DEFAULT_LABEL_DISPLAY_FIELDS.includes(field),
  ),
);
const modalClass = computed(
  () =>
    `designer-modal alds-modal${props.light ? " designer-modal--light" : ""}`,
);

// 每次打开都从已确认状态初始化；跨标签切换只改变右侧选项，不清除草稿。
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    selectedLabel.value = "general";
    draftShowAttributeNames.value = props.showAttributeNames ?? false;
    draftCommonFields.value = [
      ...(props.commonFields ?? DEFAULT_COMMON_LABEL_FIELDS),
    ];
    draft.value = cloneLabelDisplaySelection(props.selection);
  },
  { immediate: true },
);

/** 左侧选择仅影响当前编辑的标签，保留其他标签的复选状态。 */
function handleLabelSelect(label: string): void {
  selectedLabel.value = label;
}

/** 按字段名更新独立草稿，全部取消允许作为该类标签文字的隐藏配置。 */
function handleFieldToggle(field: LabelDisplayField): void {
  const current = selectedFields.value;
  draft.value[selectedLabel.value] = current.includes(field)
    ? current.filter((item) => item !== field)
    : [...current, field];
}

/** 通用字段统一影响所有类别，草稿确认前不改变画布。 */
function handleCommonFieldToggle(field: LabelDisplayField): void {
  draftCommonFields.value = draftCommonFields.value.includes(field)
    ? draftCommonFields.value.filter((item) => item !== field)
    : [...draftCommonFields.value, field];
}

/** 确认时整体回传配置副本，父级一次性应用到画布。 */
function handleConfirm(): void {
  emit(
    "confirm",
    cloneLabelDisplaySelection(draft.value),
    draftShowAttributeNames.value,
    [...draftCommonFields.value],
  );
}
</script>

<template>
  <Modal
    :open="open"
    :title="t('imageAnnotationSettings.labelSettings')"
    :wrap-class-name="modalClass"
    :width="640"
    centered
    :mask-closable="false"
    :cancel-text="t('imageAnnotationSettings.cancel')"
    :ok-text="t('imageAnnotationSettings.confirm')"
    @cancel="emit('cancel')"
    @ok="handleConfirm"
  >
    <template #closeIcon><CloseCircleOutlined /></template>
    <div class="annotation-label-display-settings">
      <div
        class="alds-labels"
        role="tablist"
        aria-orientation="vertical"
        :aria-label="t('imageAnnotationSettings.labelList')"
      >
        <button
          v-for="tab in tabs"
          :id="`alds-label-${tab.key}`"
          :key="tab.key"
          type="button"
          role="tab"
          class="alds-label"
          :class="{ 'alds-label--selected': selectedLabel === tab.key }"
          :aria-selected="selectedLabel === tab.key"
          aria-controls="alds-properties"
          @click="handleLabelSelect(tab.key)"
        >
          {{ tab.name }}
        </button>
      </div>
      <div
        id="alds-properties"
        class="alds-properties"
        role="tabpanel"
        :aria-labelledby="`alds-label-${selectedLabel}`"
      >
        <template v-if="selectedLabel === 'general'">
          <Checkbox v-model:checked="draftShowAttributeNames">{{
            t("imageAnnotationSettings.showAttributeNames")
          }}</Checkbox>
          <Checkbox
            v-for="field in commonOptions"
            :key="field"
            :checked="draftCommonFields.includes(field)"
            @change="handleCommonFieldToggle(field)"
            >{{ t(`imageAnnotationSettings.fields.${field}`) }}</Checkbox
          >
        </template>
        <template v-else>
          <Checkbox
            v-for="field in fields"
            :key="field"
            :checked="selectedFields.includes(field)"
            @change="handleFieldToggle(field)"
          >
            {{ t(`imageAnnotationSettings.fields.${field}`) }}
          </Checkbox>
        </template>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
.annotation-label-display-settings {
  display: grid;
  grid-template-columns: minmax(120px, 180px) minmax(0, 1fr);
  min-height: 260px;
  color: var(--wdm-text);
}
.alds-labels {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 16px;
  border-right: 1px solid var(--wdm-border);
}
.alds-label {
  min-height: 36px;
  padding: 6px 12px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--wdm-secondary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.alds-label:hover,
.alds-label--selected {
  background: color-mix(in srgb, var(--wdm-primary) 16%, transparent);
  color: var(--wdm-hover);
}
.alds-label:focus-visible {
  outline: 1px solid var(--wdm-primary);
}
.alds-properties {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
  padding: 8px 0 8px 24px;
  overflow-wrap: anywhere;
}
.alds-properties :deep(.ant-checkbox-wrapper) {
  margin-inline-start: 0;
  color: var(--wdm-secondary);
  font-family: inherit;
}
.alds-properties :deep(.ant-checkbox-inner) {
  border-color: var(--wdm-control);
  background: var(--wdm-input);
}
.alds-properties :deep(.ant-checkbox-checked .ant-checkbox-inner) {
  border-color: var(--wdm-primary);
  background: var(--wdm-primary);
}
@media (max-width: 480px) {
  .annotation-label-display-settings {
    grid-template-columns: 100px minmax(0, 1fr);
  }
  .alds-labels {
    padding-right: 8px;
  }
  .alds-properties {
    padding-left: 16px;
  }
}
</style>
