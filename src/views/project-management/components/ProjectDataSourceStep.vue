<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";
import { useDatasetStore } from "@/stores/dataset";
import type {
  ProjectDataSourceForm,
  ProjectFormDraft,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const READY_DATASET_STATUS = "SUCCESS" as const;

const props = withDefaults(
  defineProps<{
    mode: ProjectModalMode;
    modelValue: ProjectDataSourceForm;
    draft: ProjectFormDraft;
    section?: "all" | "data" | "iteration";
  }>(),
  { section: "all" },
);
const emit = defineEmits<{
  "update:modelValue": [value: ProjectDataSourceForm];
}>();
const { t } = useI18n();
const datasetStore = useDatasetStore();
const formRef = ref<FormInstance>();
const datasetError = ref(false);
let disposed = false;
const form = reactive({
  ...props.modelValue,
  iterationConfig: { ...props.modelValue.iterationConfig },
});
// 外层草稿同步时复制嵌套配置，任何输入都不会直接修改 props。
watch(
  () => props.modelValue,
  (value) => {
    Object.assign(form, value);
    form.iterationConfig = { ...value.iterationConfig };
  },
  { deep: true },
);
const showData = computed(() => props.section !== "iteration");
const showIteration = computed(() => props.section !== "data");
// 创建项目只能使用已完成导入的数据集，避免失败或取消的数据进入草稿。
const availableDatasets = computed(() =>
  datasetStore.datasets.filter((item) => item.status === READY_DATASET_STATUS),
);
const datasetOptions = computed(() =>
  availableDatasets.value.map((item) => ({
    label: item.name,
    value: item.id,
  })),
);
const selectedDataset = computed(() =>
  availableDatasets.value.find((item) => item.id === form.datasetId),
);
const selectedDataType = computed(() => selectedDataset.value?.dataType ?? "");
// 批次详情随真实样本数和有效批次大小更新，不填造任务数量。
const batchDetail = computed(() => {
  const batchSize = form.batchSize;
  const total = selectedDataset.value?.itemCount;
  if (
    total === undefined ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    batchSize === undefined ||
    !Number.isInteger(batchSize) ||
    batchSize < 1
  )
    return "";
  return t("projectManagement.modal.dataSource.batchDetail", {
    total,
    tasks: Math.ceil(total / batchSize),
  });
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
  targetAccuracy: [
    {
      required: true,
      type: "integer",
      min: 1,
      max: 99,
      message: t("projectManagement.modal.dataSource.accuracyRequired"),
    },
  ],
  maxRounds: [
    {
      required: true,
      type: "integer",
      min: 1,
      message: t("projectManagement.modal.dataSource.roundsRequired"),
    },
  ],
};

/** 选择数据集后同步其数据类型，避免用户提交不匹配的组合。 */
function handleDatasetChange(datasetId: unknown): void {
  form.datasetId = typeof datasetId === "number" ? datasetId : undefined;
  const dataset = availableDatasets.value.find((item) => item.id === datasetId);
  form.dataType = dataset?.dataType ?? "";
  emit("update:modelValue", getForm());
}
/** 更新批次大小，空值保留给表单必填校验。 */
function handleBatchSizeChange(value: unknown): void {
  form.batchSize = typeof value === "number" ? value : undefined;
  emit("update:modelValue", getForm());
}
/** 关闭迭代时保留已填配置，再开启可继续编辑。 */
function handleIterationChange(value: boolean | string | number): void {
  form.iterationEnabled = value === true;
  emit("update:modelValue", getForm());
}
/** 更新达标准确度，仅接受数字；控件允许输入 100，提交仍由 1～99 校验控制。 */
function handleAccuracyChange(value: unknown): void {
  form.iterationConfig.targetAccuracy =
    typeof value === "number" ? value : undefined;
  emit("update:modelValue", getForm());
}
/** 更新轮数上限，保持正整数校验的原有规则。 */
function handleRoundsChange(value: unknown): void {
  form.iterationConfig.maxRounds =
    typeof value === "number" ? value : undefined;
  emit("update:modelValue", getForm());
}
/** 等待原数据集 Store 初始化，状态过滤在本组件的候选集合中完成。 */
async function loadDatasets(): Promise<void> {
  datasetError.value = false;
  try {
    await datasetStore.initialize();
  } catch {
    if (!disposed) datasetError.value = true;
  }
}
/** 校验数据集、拆分数量及启用状态下的迭代参数。 */
async function validate(): Promise<void> {
  await formRef.value?.validate();
  // 独立迭代分区不依赖数据集加载；数据分区不能提交过期候选。
  if (showData.value && datasetStore.status !== "initialized") {
    throw new Error(t("projectManagement.modal.dependenciesNotReady"));
  }
  // 数据类型不再展示为表单项，仍保留创建请求依赖的必填校验。
  if (showData.value && !form.dataType) {
    throw new Error(t("projectManagement.modal.dataSource.dataTypeRequired"));
  }
  if (
    showData.value &&
    (!selectedDataset.value || selectedDataset.value.dataType !== form.dataType)
  ) {
    throw new Error(t("projectManagement.modal.selectionUnavailable"));
  }
}
/** 返回数据来源步骤的独立快照。 */
function getForm(): ProjectDataSourceForm {
  return { ...form, iterationConfig: { ...form.iterationConfig } };
}
defineExpose<ProjectStepExpose<ProjectDataSourceForm>>({ validate, getForm });
// 两个分区共用 Store，只有数据分区显式等待初始化并展示失败状态。
onMounted(() => {
  if (showData.value) void loadDatasets();
});
onBeforeUnmount(() => {
  disposed = true;
});
</script>
<template>
  <a-form
    ref="formRef"
    class="project-data-source-step"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
    size="middle"
  >
    <template v-if="showData">
      <a-alert
        v-if="datasetError"
        class="m-b-16"
        type="error"
        show-icon
        :message="t('projectManagement.modal.dataSource.datasetLoadFailed')"
      >
        <template #action
          ><a-button size="small" @click="loadDatasets">{{
            t("projectManagement.modal.retry")
          }}</a-button></template
        >
      </a-alert>
      <div class="pds-row">
        <a-form-item
          :label="t('projectManagement.modal.dataSource.dataset')"
          name="datasetId"
          required
        >
          <a-select
            :value="form.datasetId"
            :options="datasetOptions"
            :loading="datasetStore.status === 'loading'"
            show-search
            option-filter-prop="label"
            :placeholder="
              t('projectManagement.modal.dataSource.datasetPlaceholder')
            "
            @update:value="handleDatasetChange"
          />
        </a-form-item>
        <a-form-item
          :label="t('projectManagement.modal.dataSource.dataType')"
          required
        >
          <span class="pds-value">{{
            selectedDataType ||
            t("projectManagement.modal.dataSource.dataTypePlaceholder")
          }}</span>
        </a-form-item>
      </div>
      <div class="pds-row">
        <a-form-item
          :label="t('projectManagement.modal.dataSource.batchSize')"
          name="batchSize"
          required
        >
          <a-input-number
            :value="form.batchSize"
            :min="1"
            :precision="0"
            class="w-full"
            :placeholder="
              t('projectManagement.modal.dataSource.batchSizePlaceholder')
            "
            @update:value="handleBatchSizeChange"
          />
        </a-form-item>
        <a-form-item
          :label="t('projectManagement.modal.dataSource.batchDetailLabel')"
        >
          <span class="pds-value">{{ batchDetail }}</span>
        </a-form-item>
      </div>
    </template>
    <div v-if="showIteration" class="pds-iteration">
      <div class="pds-switch items-center gap-16 m-b-24">
        <span>{{ t("projectManagement.modal.dataSource.iteration") }}</span>
        <a-switch
          :checked="form.iterationEnabled"
          :disabled="mode === 'view'"
          @update:checked="handleIterationChange"
        />
      </div>
      <div v-if="form.iterationEnabled" class="pds-row">
        <a-form-item
          :label="t('projectManagement.modal.dataSource.accuracy')"
          :name="['iterationConfig', 'targetAccuracy']"
          :rules="rules.targetAccuracy"
          required
        >
          <a-input-number
            :value="form.iterationConfig.targetAccuracy"
            :min="1"
            :max="100"
            :precision="0"
            class="w-full"
            addon-after="%"
            @update:value="handleAccuracyChange"
          />
        </a-form-item>
        <a-form-item
          :label="t('projectManagement.modal.dataSource.rounds')"
          :name="['iterationConfig', 'maxRounds']"
          :rules="rules.maxRounds"
          required
        >
          <a-input-number
            :value="form.iterationConfig.maxRounds"
            :min="1"
            :precision="0"
            class="w-full"
            @update:value="handleRoundsChange"
          />
        </a-form-item>
      </div>
    </div>
  </a-form>
</template>
<style scoped>
.pds-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
.pds-value {
  display: flex;
  align-items: center;
  min-height: 32px;
  color: var(--dm-text-2);
}
.pds-switch {
  font-weight: 600;
}
@media (max-width: 640px) {
  .pds-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
