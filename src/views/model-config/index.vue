<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import ModelListPanel from "./components/ModelListPanel.vue";
import type { ModelRecord } from "@/views/model-config/types";
import type { DmTableQuery } from "@/components/Table/types";
import { deleteModelConfigApi, getModelConfigPageApi } from "@/api/model-config";
import { mapModelRecord } from "./record";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
/** 接入、详情和编辑作为列表子路由，保留列表实例以恢复原查询状态。 */
const isFormPage = computed(() => route.name !== "model-config");
const modelRecords = ref<ModelRecord[]>([]);
const loading = ref(false);
const pageNo = ref(1);
const pageSize = ref(10);
const total = ref(0);
const searchInput = ref("");
const keyword = ref("");
const selectedSelfIterationEnabled = ref<boolean>();
const accessTimeSortOrder = ref<"ascend" | "descend">();

/** 按当前分页参数加载模型列表，失败时显示空状态。 */
async function loadModels(): Promise<void> {
  loading.value = true;
  try {
    const result = await getModelConfigPageApi({
      keyword: keyword.value || undefined,
      pageNo: pageNo.value,
      pageSize: pageSize.value,
      ...(selectedSelfIterationEnabled.value === undefined
        ? {}
        : {
            selfIterationEnabled: selectedSelfIterationEnabled.value,
          }),
      ...(accessTimeSortOrder.value
        ? {
            sortField: "createdAt" as const,
            ascSort: accessTimeSortOrder.value === "ascend",
          }
        : {}),
    });
    modelRecords.value = result.list.map(mapModelRecord);
    total.value = result.total;
    pageNo.value = result.pageNo;
  } catch (error: unknown) {
    modelRecords.value = [];
    total.value = 0;
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  } finally {
    loading.value = false;
  }
}

/** 提交模型名称关键词并回到第一页，重复提交相同条件时不重复请求。 */
function handleSearchModel(value: string): void {
  const nextKeyword = value.trim();
  searchInput.value = value;
  if (nextKeyword === keyword.value) return;
  keyword.value = nextKeyword;
  pageNo.value = 1;
  void loadModels();
}
/** 同步模型名称搜索框的临时输入值，查询仅在提交或清空时触发。 */
function handleSearchInput(value: string): void {
  searchInput.value = value;
}
/** 进入接入模型页；列表保留挂载，返回时无需重建查询控件。 */
function handleCreateModel(): void {
  void router.push({ name: "model-config-connect" });
}

/** 进入模型详情页，由子页面查询最新详情。 */
function handleViewModel(model: ModelRecord): void {
  void router.push({
    name: "model-config-detail",
    params: { id: model.key },
  });
}

/** 进入编辑模型页，由子页面查询最新详情。 */
function handleEditModel(model: ModelRecord): void {
  void router.push({
    name: "model-config-edit",
    params: { id: model.key },
  });
}

/** 首次直达子页面不请求隐藏列表，返回列表时再刷新真实数据。 */
onMounted(() => {
  if (!isFormPage.value) void loadModels();
});
/** 子路由退出时刷新数据；新建成功后回到第一页，其余条件继续保留。 */
watch(
  () => route.name,
  (name, previousName) => {
    if (
      name !== "model-config" ||
      !previousName ||
      previousName === "model-config"
    ) {
      return;
    }
    if (previousName === "model-config-connect") pageNo.value = 1;
    void loadModels();
  },
);

/** 删除模型后修正空页并重新加载当前页。 */
async function handleDeleteModel(model: ModelRecord): Promise<void> {
  try {
    await deleteModelConfigApi(model.key);
    if (modelRecords.value.length === 1 && pageNo.value > 1) pageNo.value -= 1;
    await loadModels();
    message.success(t("modelConfig.feedback.deleted"));
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  }
}

/** 响应模型列表的过滤、排序和分页变化，并按需刷新服务端数据。 */
function handleTableQuery(query: DmTableQuery): void {
  const filterValue = Array.isArray(query.filters.selfIterationEnabled)
    ? query.filters.selfIterationEnabled[0]
    : query.filters.selfIterationEnabled;
  // 表格枚举值使用字符串传递，接口参数在页面层还原为布尔值。
  const nextEnabled =
    filterValue === "true" ? true : filterValue === "false" ? false : undefined;
  const nextSortOrder =
    query.sorter?.field === "updatedAt" ? query.sorter.order : undefined;
  const filterChanged = nextEnabled !== selectedSelfIterationEnabled.value;
  const sortChanged = nextSortOrder !== accessTimeSortOrder.value;
  const nextPage = query.pagination.current ?? 1;
  const nextPageSize = query.pagination.pageSize ?? pageSize.value;
  const pageChanged =
    nextPage !== pageNo.value || nextPageSize !== pageSize.value;
  selectedSelfIterationEnabled.value = nextEnabled;
  accessTimeSortOrder.value = nextSortOrder;
  pageNo.value = filterChanged || sortChanged ? 1 : nextPage;
  pageSize.value = nextPageSize;
  // 筛选和排序由服务端作用于完整结果集，条件变化时重新查询第一页。
  if (filterChanged || sortChanged || pageChanged) void loadModels();
}
</script>

<template>
  <div class="model-config-route">
    <div v-show="!isFormPage" class="model-config-page">
      <!-- GPU 资源区作为独立职责组件，后续可单独接入调度接口。 -->
      <!-- <GpuComputeResources /> -->
      <ModelListPanel
        :models="modelRecords"
        :loading="loading"
        :page-no="pageNo"
        :page-size="pageSize"
        :search-value="searchInput"
        :total="total"
        @edit="handleEditModel"
        @view="handleViewModel"
        @create="handleCreateModel"
        @delete="handleDeleteModel"
        @query-change="handleTableQuery"
        @search="handleSearchModel"
        @update:search-value="handleSearchInput"
      />
    </div>
    <router-view />
  </div>
</template>

<style scoped lang="less">
.model-config-route {
  width: 100%;
  height: 100%;
  min-height: 0;
}

/* 页面纵向编排与主布局的 24px 内容边距配合。 */
.model-config-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
  height: 100%;
  min-height: 0;
  color: var(--dm-text);
}

.model-config-page :deep(.model-list-table-card) {
  flex: 1;
  height: 100%;
  min-height: 0;
  background: var(--dm-bg-container);
}

/* 标题卡使用与原型一致的水平主次布局。 */
.model-hero {
  border-radius: 0.12rem;
  background: var(--dm-bg-container);
  box-shadow: 0 1px 4px rgb(15 23 42 / 3%);
}
.model-hero :deep(.ant-card-body) {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  align-items: center;
  height: 142px;
  padding: 24px 26px;
}
.model-hero :deep(.ant-card-body)::before,
.model-hero :deep(.ant-card-body)::after {
  display: none;
}
.model-hero__eyebrow {
  color: var(--dm-link);
  font-weight: 600;
}
.model-hero h1 {
  margin: 8px 0 0;
  font-size: 0.28rem;
  line-height: 1.2;
}
.model-hero p {
  margin: 10px 0 0;
  color: var(--dm-text-2);
}

/* 窄屏让主操作换行并铺满，防止说明文字被过度压缩。 */
@media (max-width: 720px) {
  .model-hero :deep(.ant-card-body) {
    align-items: flex-start;
    flex-direction: column;
    height: auto;
  }
  .model-hero .ant-btn {
    width: 100%;
  }
}
</style>
