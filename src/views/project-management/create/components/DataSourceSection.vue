<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { getDatasetListApi, type Dataset } from "@/api/dataset";
import { useProjectTypeStore } from "@/stores/project-type";

// 创建项目只能使用已完成导入的数据集，避免失败或取消的数据进入表单。
const READY_DATASET_STATUS = "SUCCESS" as const;

const { t } = useI18n();
// 项目类型候选经全局缓存 store 加载：本模块只需读取所选类型的输入格式，不重复请求。
const projectTypeStore = useProjectTypeStore();

const props = defineProps<{
  /** 编辑模式：数据来源创建后不可修改，模块整体禁用回显。 */
  disabled?: boolean;
  /** 所选项目类型（标注设计器）id：其输入格式决定数据集候选的过滤范围。 */
  annotationTypeId?: number;
}>();

// 表单状态经 defineModel 提升到页面草稿：提交流程统一校验与聚合，模块内不再自存副本。
const datasetId = defineModel<number | undefined>("datasetId");
// 每批样本数不设默认值，初始为空，必填校验由提交流程统一执行。
const batchSize = defineModel<number | undefined>("batchSize");

// 数据集候选随所选项目类型变化，属组件本地状态（整体替换），不再复用全局全量缓存。
const datasets = shallowRef<Dataset[]>([]);
// 数据集候选加载失败标记：仅控制本模块内的错误提示与重试入口。
const datasetError = ref(false);
// 数据集候选加载中状态：按当前过滤条件请求期间展示在下拉控件上。
const isLoading = ref(false);
let disposed = false;

/** 在全部页签中查找所选项目类型卡片；未命中（候选未加载或类型已不存在）返回 undefined。 */
function findSelectedOption() {
  if (props.annotationTypeId === undefined) return undefined;
  for (const category of projectTypeStore.data) {
    const option = category.options.find(
      (item) => item.id === props.annotationTypeId,
    );
    if (option) return option;
  }
  return undefined;
}

// 所选项目类型的输入格式编码集合：作为数据集列表接口的 dataType 服务端过滤参数。
const selectedDataTypes = computed<string[]>(
  () => findSelectedOption()?.inputFormats ?? [],
);
// 以拼接键监听格式集合变化：内容不变（如候选数据整体重载但选中类型未变）时不重复请求。
const dataTypeKey = computed(() => selectedDataTypes.value.join(","));

// 未选择项目类型时禁用数据集下拉并提示先选类型：候选依赖类型的输入格式，无法提前加载。
const needProjectType = computed(() => props.annotationTypeId === undefined);
// 数据集下拉禁用态：编辑模式整体禁用；未选项目类型时禁用引导先完成模块 1。
const datasetDisabled = computed(() => props.disabled === true || needProjectType.value);
// 数据集下拉占位：未选项目类型时提示先选类型，已选时恢复常规占位。
const datasetPlaceholder = computed(() =>
  needProjectType.value
    ? t("projectManagement.create.placeholders.datasetNeedProjectType")
    : t("projectManagement.create.placeholders.dataset"),
);

// 下拉选项文案为「名称 · N 样本」，样本数随名称一起参与前端搜索过滤。
const datasetOptions = computed(() =>
  datasets.value.map((item) => ({
    value: item.id,
    label: t("projectManagement.create.datasetOptionLabel", {
      name: item.name,
      count: item.itemCount,
    }),
  })),
);

/** 选择数据集；非数字值（如清空）收敛为 undefined，交由必填校验兜底。 */
function handleDatasetChange(value: unknown): void {
  datasetId.value = typeof value === "number" ? value : undefined;
}

/** 更新每批样本数：仅接受数字，清空时保留 undefined 给必填校验。 */
function handleBatchSizeChange(value: unknown): void {
  batchSize.value = typeof value === "number" ? value : undefined;
}

/**
 * 按当前项目类型的输入格式加载数据集候选。
 * 未选类型（或类型无输入格式）时不发请求并清空候选：空 dataType 会被后端视为
 * 不过滤、退化为全量查询，必须避免；请求失败时进入本模块错误态供重试。
 */
async function loadDatasets(): Promise<void> {
  const dataType = selectedDataTypes.value;
  datasetError.value = false;
  if (dataType.length === 0) {
    datasets.value = [];
    return;
  }
  isLoading.value = true;
  try {
    const result = await getDatasetListApi({ dataType });
    // HTTP 成功不代表业务成功，业务码失败时进入错误态展示后端消息并支持重试。
    if (String(result.code) !== "0") {
      throw new Error(
        result.message || t("projectManagement.create.datasetLoadFailed"),
      );
    }
    // 仅已完成导入的数据集进入候选；列表缺失时兜底为空集合防止运行时异常。
    datasets.value = (result.data?.list ?? []).filter(
      (item) => item.status === READY_DATASET_STATUS,
    );
  } catch {
    // 组件已卸载时不再回写状态，避免过期提示。
    if (!disposed) datasetError.value = true;
  } finally {
    isLoading.value = false;
  }
}

/** 模块重试入口：先确保项目类型候选就绪（输入格式的来源），再按当前类型加载数据集。 */
async function retryLoadDatasets(): Promise<void> {
  datasetError.value = false;
  try {
    await projectTypeStore.initialize();
  } catch {
    // 项目类型候选不可用时无法确定过滤条件，保持错误态等待再次重试。
    if (!disposed) datasetError.value = true;
    return;
  }
  await loadDatasets();
}

// 项目类型变化（含候选加载完成后首次可解析出输入格式）时，按新过滤条件重新拉取候选。
watch(dataTypeKey, () => {
  void loadDatasets();
});

// 候选刷新后校验已选数据集：不再属于新候选说明与新项目类型不匹配，创建模式下自动清空，
// 避免带着旧类型的数据集提交；编辑模式仅回显，不因候选变化改动回显值。
watch(datasets, (list) => {
  if (props.disabled === true) return;
  if (datasetId.value === undefined) return;
  if (!list.some((item) => item.id === datasetId.value)) {
    datasetId.value = undefined;
  }
});

// 挂载时预取项目类型候选（编辑回显类型需要输入格式）；数据集候选由类型变化触发加载。
onMounted(() => {
  void retryLoadDatasets();
});
onBeforeUnmount(() => {
  disposed = true;
});
</script>

<template>
  <!-- 容器不再嵌套 a-form：表单项由页面级 a-form 提供校验上下文（layout 与行内错误提示）。 -->
  <div class="data-source-section">
    <!-- 候选加载失败时不阻断表单其他字段，提供重试入口（同时恢复项目类型候选）。 -->
    <a-alert
      v-if="datasetError"
      class="m-b-16"
      type="error"
      show-icon
      :message="t('projectManagement.create.datasetLoadFailed')"
    >
      <template #action>
        <a-button size="small" @click="retryLoadDatasets">{{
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
          :disabled="datasetDisabled"
          :placeholder="datasetPlaceholder"
          show-search
          option-filter-prop="label"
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
