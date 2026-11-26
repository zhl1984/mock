<script setup lang="ts">
import { ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  listDatasetPromptTemplates,
  type DatasetPromptSettings,
} from "@/api/prompt-templates";

const props = defineProps<{
  modelValue: DatasetPromptSettings;
  disabled?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: DatasetPromptSettings];
}>();
const { t } = useI18n();
const options = shallowRef<{ value: string; label: string }[]>([]);
const loading = ref(false);
const failed = ref(false);

/** 读取商户可选模板，出错时保留已保存的选择。 */
async function loadTemplates(): Promise<void> {
  if (loading.value) return;
  loading.value = true;
  try {
    options.value = (await listDatasetPromptTemplates()).map(
      ({ id, name }) => ({ value: id, label: name }),
    );
    failed.value = false;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 关闭标注仍保留模板，解绑由下拉框清空完成。 */
function handleToggle(checked: unknown): void {
  if (typeof checked === "boolean")
    emit("update:modelValue", { ...props.modelValue, enabled: checked });
}

/** 清空后继续保留开关草稿，提交时统一校验必填。 */
function handleTemplateChange(value: unknown): void {
  const templateId = typeof value === "string" ? value : undefined;
  emit("update:modelValue", { ...props.modelValue, templateId });
}

/** 再打开下拉框时同步模板库更新。 */
function handleDropdown(open: boolean): void {
  if (open) void loadTemplates();
}

watch(() => props.modelValue.enabled, handleDropdown, { immediate: true });
</script>

<template>
  <div class="dataset-prompt-fields">
    <div class="dpf-toggle-row flex-between items-center gap-12">
      <div class="flex-wrap items-center gap-8">
        <strong class="font-base">{{
          t("datasetImport.multimodalAnnotation")
        }}</strong>
        <slot name="hint" />
      </div>
      <a-switch
        :aria-label="t('datasetImport.multimodalAnnotation')"
        :checked="modelValue.enabled"
        :disabled="disabled"
        @change="handleToggle"
      />
    </div>
    <div v-if="modelValue.enabled" class="dpf-template-panel">
      <div class="dpf-template-body">
        <a-select
          class="dpf-select m-t-8"
          :aria-label="t('promptTemplates.title')"
          aria-required="true"
          :value="modelValue.templateId"
          :options="options"
          :placeholder="t('promptTemplates.selectRequired')"
          :loading="loading"
          :disabled="disabled || (failed && !modelValue.templateId)"
          allow-clear
          show-search
          option-filter-prop="label"
          @change="handleTemplateChange"
          @dropdown-visible-change="handleDropdown"
        />
        <div v-if="failed" role="alert" class="m-t-8">
          {{ t("datasetImport.annotationSettingsLoadFailed") }}
          <a-button type="link" :disabled="disabled" @click="loadTemplates">{{
            t("semanticSearch.retry")
          }}</a-button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dataset-prompt-fields {
  width: 400px;
  max-width: 100%;
}
.dpf-toggle-row {
  /* 保留 Ant 表单单行的居中空间，展开时标题和开关位置不变。 */
  min-height: 32px;
}
.dpf-toggle-row :deep(.ant-switch) {
  flex-shrink: 0;
}
.dpf-select {
  width: 100%;
}

@media (prefers-reduced-motion: no-preference) {
  .dpf-template-panel {
    display: grid;
    animation: dpf-expand 180ms ease-out;
  }
  .dpf-template-body {
    min-height: 0;
  }
}

@keyframes dpf-expand {
  from {
    grid-template-rows: 0fr;
    overflow: hidden;
    opacity: 0;
  }
  to {
    grid-template-rows: 1fr;
    overflow: hidden;
    opacity: 1;
  }
}
</style>
