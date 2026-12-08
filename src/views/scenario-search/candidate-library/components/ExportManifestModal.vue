<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";

export type ExportScope = "selected" | "all";
export type ExportFormat = "csv" | "json";

export interface ExportManifestPayload {
  scope: ExportScope;
  format: ExportFormat;
  inheritAnnotation: boolean;
}

const props = defineProps<{
  open: boolean;
  selectedCount: number;
  totalCount: number;
  submitting: boolean;
}>();

const emit = defineEmits<{
  close: [];
  confirm: [payload: ExportManifestPayload];
}>();

const { t } = useI18n();

/** 将候选库子键映射到场景检索语言包。 */
const libraryLabel = (key: string) =>
  t(`scenarioSearch.candidateLibrary.${key}`);

const scope = ref<ExportScope>("selected");
const format = ref<ExportFormat>("csv");
const inheritAnnotation = ref(false);

const scopeSelectedLabel = computed(() =>
  t("scenarioSearch.candidateLibrary.exportScopeSelected", {
    count: props.selectedCount,
  }),
);
const scopeAllLabel = computed(() =>
  t("scenarioSearch.candidateLibrary.exportScopeAll", {
    count: props.totalCount,
  }),
);

/** 每次重新打开弹窗时重置为初始值，避免残留上次导出选项。 */
watch(
  () => props.open,
  (visible) => {
    if (!visible) return;
    scope.value = "selected";
    format.value = "csv";
    inheritAnnotation.value = false;
  },
);

/** 提交前校验导出范围是否包含有效样本，防止导出空清单。 */
function handleSubmit() {
  if (props.submitting) return;
  if (scope.value === "selected" && props.selectedCount === 0) {
    message.warning(libraryLabel("selectImagesFirst"));
    return;
  }
  if (scope.value === "all" && props.totalCount === 0) {
    message.warning(libraryLabel("empty"));
    return;
  }
  emit("confirm", {
    scope: scope.value,
    format: format.value,
    inheritAnnotation: inheritAnnotation.value,
  });
}

/** 提交期间阻止误关闭弹窗。 */
function handleCancel() {
  if (props.submitting) return;
  emit("close");
}
</script>

<template>
  <a-modal
    :open="open"
    centered
    :width="560"
    :mask-closable="!submitting"
    :closable="!submitting"
    :footer="null"
    class="export-manifest-modal"
    @cancel="handleCancel"
  >
    <template #title>
      <span class="emm-title font-lg">{{
        libraryLabel("exportModalTitle")
      }}</span>
    </template>

    <a-form layout="vertical" size="middle" class="emm-form">
      <a-form-item :label="libraryLabel('exportScope')">
        <a-radio-group v-model:value="scope" class="emm-radio-group">
          <a-radio value="selected">{{ scopeSelectedLabel }}</a-radio>
          <a-radio value="all">{{ scopeAllLabel }}</a-radio>
        </a-radio-group>
      </a-form-item>

      <a-form-item :label="libraryLabel('exportFormat')">
        <a-radio-group v-model:value="format" class="emm-radio-group">
          <a-radio value="csv">{{ libraryLabel("exportFormatCsv") }}</a-radio>
          <a-radio value="json">{{ libraryLabel("exportFormatJson") }}</a-radio>
        </a-radio-group>
      </a-form-item>

      <div class="emm-switch-block flex-column gap-6">
        <div class="emm-switch-row flex items-center">
          <span class="emm-switch-label font-base">{{
            libraryLabel("inheritAnnotation")
          }}</span>
          <a-switch v-model:checked="inheritAnnotation" disabled />
        </div>
        <p class="emm-hint m-0 font-xs">
          {{ libraryLabel("inheritAnnotationHint") }}
        </p>
      </div>
    </a-form>

    <footer class="emm-footer flex justify-end gap-8">
      <a-button
        size="middle"
        class="emm-action-btn"
        :disabled="submitting"
        @click="handleCancel"
      >
        {{ t("common.cancel") }}
      </a-button>
      <a-button
        size="middle"
        type="primary"
        class="emm-action-btn"
        :loading="submitting"
        @click="handleSubmit"
      >
        {{ libraryLabel("exportList") }}
      </a-button>
    </footer>
  </a-modal>
</template>

<style scoped>
.emm-title {
  color: var(--dm-text);
  font-weight: 600;
}
.emm-form {
  padding-top: 12px;
}
.emm-form :deep(.ant-form-item) {
  margin-bottom: 24px;
}
.emm-form :deep(.ant-form-item-label > label) {
  color: var(--dm-text);
  font-weight: 500;
}
.emm-radio-group {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}
.emm-switch-block {
  margin-bottom: 24px;
}
.emm-switch-row {
  gap: 24px;
}
.emm-switch-label {
  min-width: 240px;
  color: var(--dm-text);
  font-weight: 600;
}
.emm-hint {
  color: var(--dm-text-3);
  line-height: 20px;
}
.emm-action-btn {
  min-width: 80px;
}
</style>
