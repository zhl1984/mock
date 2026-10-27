<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useDatasetStore } from "@/stores/dataset";

// 创建项目只能使用已完成导入的数据集，避免失败或取消的数据进入表单。
const READY_DATASET_STATUS = "SUCCESS" as const;

const { t } = useI18n();
const datasetStore = useDatasetStore();

// 编辑模式：数据来源创建后不可修改，模块整体禁用回显。
defineProps<{ disabled?: boolean }>();

// 表单状态经 defineModel 提升到页面草稿：提交流程统一校验与聚合，模块内不再自存副本。
const datasetId = defineModel<number | undefined>("datasetId");
// 每批样本数不设默认值，初始为空，必填校验由提交流程统一执行。
const batchSize = defineModel<number | undefined>("batchSize");

// 数据集加载失败标记：仅控制本模块内的错误提示与重试入口。
const datasetError = ref(false);
let disposed = false;

// 可选数据集候选：沿用旧数据来源步骤的状态过滤规则。
const availableDatasets = computed(() =>
  datasetStore.datasets.filter((item) => item.status === READY_DATASET_STATUS),
);

// 下拉选项文案为「名称 · N 样本」，样本数随名称一起参与前端搜索过滤。
const datasetOptions = computed(() =>
  availableDatasets.value.map((item) => ({
    value: item.id,
    label: t("projectManagement.create.datasetOptionLabel", {
      name: item.name,
      count: item.itemCount,
    }),
  })),
);

// 数据集候选加载中状态，直接映射全局 store 的加载阶段。
const isLoading = computed(() => datasetStore.status === "loading");

/** 选择数据集；非数字值（如清空）收敛为 undefined，交由必填校验兜底。 */
function handleDatasetChange(value: unknown): void {
  datasetId.value = typeof value === "number" ? value : undefined;
}

/** 更新每批样本数：仅接受数字，清空时保留 undefined 给必填校验。 */
function handleBatchSizeChange(value: unknown): void {
  batchSize.value = typeof value === "number" ? value : undefined;
}

/** 等待数据集 Store 初始化；失败时在本模块展示提示，支持手动重试。 */
async function loadDatasets(): Promise<void> {
  datasetError.value = false;
  try {
    await datasetStore.initialize();
  } catch {
    // 组件已卸载时不再回写状态，避免过期提示。
    if (!disposed) datasetError.value = true;
  }
}

// Store 获取时已自动懒加载，这里再等待一次以捕获失败状态供提示与重试。
onMounted(() => {
  void loadDatasets();
});
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <!-- 容器不再嵌套 a-form：表单项由页面级 a-form 提供校验上下文（layout 与行内错误提示）。 -->
  <div class="data-source-section">
    <!-- 数据集候选加载失败时不阻断表单其他字段，提供重试入口。 -->
    <a-alert
      v-if="datasetError"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.datasetLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="loadDatasets">{{
          t("projectManagement.create.retry")
        }}</a-button>
      </template>
    </a-alert>
    <div class="dss-row">
      <a-form-item
        :label="t('projectManagement.create.fields.dataset')"
        name="datasetId"
        required
      >
        <a-select
          :value="datasetId"
          size="middle"
          :options="datasetOptions"
          :loading="isLoading"
          :disabled="disabled"
          show-search
          option-filter-prop="label"
          :placeholder="t('projectManagement.create.placeholders.dataset')"
          @update:value="handleDatasetChange"
        />
      </a-form-item>
      <a-form-item
        :label="t('projectManagement.create.fields.batchSize')"
        name="batchSize"
        required
      >
        <a-input-number
          :value="batchSize"
          size="middle"
          :min="1"
          :precision="0"
          :disabled="disabled"
          :placeholder="t('projectManagement.create.placeholders.batchSize')"
          class="w-full"
          @update:value="handleBatchSizeChange"
        />
      </a-form-item>
    </div>
  </div>
</template>

<style scoped>
/* 数据来源表单：选择数据集与每批样本数同排两列。 */
.dss-row {
  display: grid;
  width: min(816px, 100%);
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

.data-source-section :deep(.ant-form-item) {
  width: 400px;
  max-width: 100%;
}

.data-source-section :deep(.ant-form-item-control-input-content > *) {
  width: 100%;
}

/* 窄屏时两列退化为单列。 */
@media (width <= 640px) {
  .dss-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
