<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import { useDatasetStore } from "@/stores/dataset";
import type {
  ProjectDataSourceForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectDataSourceForm;
  draft: import("../types").ProjectFormDraft;
}>();
const { t } = useI18n();
const datasetStore = useDatasetStore();
const formRef = ref<FormInstance>();
const form = reactive({ ...props.modelValue });

watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

const datasetOptions = computed(() =>
  datasetStore.datasets
    .filter((item) => item.status === "SUCCESS")
    .map((item) => ({
      label: t("projectManagement.createPage.datasetOption", {
        name: item.name,
        count: item.itemCount,
      }),
      value: item.id,
    })),
);

const rules: Record<string, Rule[]> = {
  datasetId: [
    {
      required: true,
      message: t("projectManagement.modal.dataSource.datasetRequired"),
    },
  ],
  batchSize: [
    {
      required: true,
      type: "integer",
      min: 1,
      message: t("projectManagement.modal.dataSource.batchSizeRequired"),
    },
  ],
};

function handleDatasetChange(datasetId: unknown): void {
  const dataset = datasetStore.datasets.find((item) => item.id === datasetId);
  form.dataType = dataset?.dataType ?? "";
}

async function validate(): Promise<void> {
  await formRef.value?.validate();
}

function getForm(): ProjectDataSourceForm {
  return { ...form };
}

defineExpose<ProjectStepExpose<ProjectDataSourceForm>>({ validate, getForm });
</script>

<template>
  <a-form
    ref="formRef"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
  >
    <div class="pds-row">
      <a-form-item
        :label="t('projectManagement.modal.dataSource.dataset')"
        name="datasetId"
        required
      >
        <a-select
          v-model:value="form.datasetId"
          :options="datasetOptions"
          :loading="datasetStore.status === 'loading'"
          show-search
          option-filter-prop="label"
          :placeholder="
            t('projectManagement.modal.dataSource.datasetPlaceholder')
          "
          @change="handleDatasetChange"
        />
      </a-form-item>
      <a-form-item
        :label="t('projectManagement.modal.dataSource.batchSize')"
        name="batchSize"
        required
      >
        <a-input-number
          v-model:value="form.batchSize"
          :min="1"
          :precision="0"
          class="pds-full"
          :placeholder="
            t('projectManagement.modal.dataSource.batchSizePlaceholder')
          "
        />
      </a-form-item>
    </div>
  </a-form>
</template>

<style scoped>
.pds-row {
  display: flex;
  flex-direction: column;
}
.pds-full {
  width: 100%;
}
</style>
