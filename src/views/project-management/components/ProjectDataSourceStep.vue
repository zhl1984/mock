<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import { useDatasetStore } from "@/stores/dataset";
import type {
  ProjectDataSourceForm,
  ProjectDetailDisplay,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectDataSourceForm;
  draft: import("../types").ProjectFormDraft;
  snapshot?: ProjectDetailDisplay;
}>();
const emit = defineEmits<{
  (event: "update:modelValue", value: ProjectDataSourceForm): void;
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

// 数据集切换立即同步父级，试标配置与最终提交共享同一来源。
watch(form, () => emit("update:modelValue", { ...form }));

const datasetOptions = computed(() => {
  // 详情优先使用保存的名称和样本数，不被当前数据集列表覆盖。
  if (props.mode === "view") {
    const snapshot = props.snapshot;
    return snapshot?.datasetId
      ? [
          {
            label: snapshot.datasetName
              ? t("projectManagement.createPage.datasetOption", {
                  name: snapshot.datasetName,
                  count: snapshot.dataCount,
                })
              : `#${snapshot.datasetId}`,
            value: snapshot.datasetId,
          },
        ]
      : [];
  }
  return datasetStore.datasets
    .filter((item) => item.status === "SUCCESS")
    .map((item) => ({
      label: t("projectManagement.createPage.datasetOption", {
        name: item.name,
        count: item.itemCount,
      }),
      value: item.id,
    }));
});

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

/** 同步所选数据集类型，不借用其他数据集的演示样本。 */
function handleDatasetChange(datasetId: unknown): void {
  const dataset = datasetStore.datasets.find((item) => item.id === datasetId);
  form.dataType = dataset?.dataType ?? "";
}

/** 保留数据来源和批次大小的必填校验。 */
async function validate(): Promise<void> {
  await formRef.value?.validate();
}

/** 收集当前已选择的数据源快照。 */
function getForm(): ProjectDataSourceForm {
  return { ...form };
}

/** 保存所选数据集的显示信息，重开详情不依赖候选项是否还存在。 */
function getSnapshot(): Partial<ProjectDetailDisplay> {
  const dataset = datasetStore.datasets.find(
    (item) => item.id === form.datasetId,
  );
  return { datasetName: dataset?.name, dataCount: dataset?.itemCount ?? 0 };
}

defineExpose<ProjectStepExpose<ProjectDataSourceForm>>({
  validate,
  getForm,
  getSnapshot,
});
</script>

<template>
  <a-form
    ref="formRef"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
  >
    <div class="pc-field-row flex flex-wrap gap-16">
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
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.modal.dataSource.datasetPlaceholder',
            )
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
            t(
              mode === 'view'
                ? 'projectManagement.modal.scene.detailEmpty'
                : 'projectManagement.modal.dataSource.batchSizePlaceholder',
            )
          "
        />
      </a-form-item>
    </div>
  </a-form>
</template>

<style scoped>
.pds-full {
  width: 100%;
}
</style>
