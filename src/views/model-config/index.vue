<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import ModelListPanel from "./components/ModelListPanel.vue";
import { mapModelRecord } from "./model-record";
import type { ModelRecord } from "@/views/model-config/types";
import { loadSearchState, saveSettings } from "@/api/semantic-search";
import { useSearchSettingsAccess } from "@/views/search-settings/useSearchSettingsAccess";
import {
  getSearchModel,
  isSearchModelId,
  paginateWithSearchModels,
  searchModelLabels,
  setSearchModelEnabled,
} from "./search-models";
import {
  deleteModelConfigApi,
  getModelConfigPageApi,
} from "@/api/model-config";

const { t } = useI18n();
const router = useRouter();
const modelRecords = ref<ModelRecord[]>([]);
const loading = ref(false);
const pageNo = ref(1);
const pageSize = ref(10);
const total = ref(0);
const keyword = ref("");
const selfIterationEnabled = ref<boolean>();
const pendingSearchModelKey = ref<string>();
const { admin, role, permissions } = useSearchSettingsAccess();
let loadRevision = 0;

/** 固定模型沿用同一列表，按服务用途或实际模型名称匹配搜索。 */
async function loadSearchModels(query: string): Promise<ModelRecord[]> {
  if (!admin.value || selfIterationEnabled.value !== undefined) return [];
  try {
    const { settings } = await loadSearchState();
    return Object.keys(searchModelLabels)
      .filter(isSearchModelId)
      .flatMap((key) => {
        const model = getSearchModel(settings, key);
        const service = t(`semanticSearch.${searchModelLabels[key]}`);
        if (
          ![service, model.model].some((value) =>
            value.toLowerCase().includes(query.toLowerCase()),
          )
        )
          return [];
        return [
          {
            key,
            name: model.model || service,
            description: model.description ?? service,
            endpoint: model.endpoint,
            apiKey: "",
            protocol: "",
            labels: [],
            selfIterationEnabled: false,
            selfIterationSupported: false,
            searchEnabled: model.enabled,
            status: "notReady",
            version: "",
            updatedAt: "-",
            confidence: "-",
          },
        ];
      });
  } catch (error: unknown) {
    // 检索服务故障不阻断常规模型的管理。
    message.error(
      error instanceof Error ? error.message : t("semanticSearch.loadFailed"),
    );
    return [];
  }
}

/** 按当前分页参数加载模型列表，失败时显示空状态。 */
async function loadModels(): Promise<void> {
  const revision = ++loadRevision;
  const query = keyword.value;
  const page = pageNo.value;
  const size = pageSize.value;
  const iteration = selfIterationEnabled.value;
  loading.value = true;
  try {
    const fixed = await loadSearchModels(query);
    const load = (next: number) =>
      getModelConfigPageApi({
        keyword: query || undefined,
        pageNo: next,
        pageSize: size,
        selfIterationEnabled: iteration,
      });
    const result = fixed.length
      ? await paginateWithSearchModels(fixed, page, size, async (next) => {
          const result = await load(next);
          return { ...result, list: result.list.map(mapModelRecord) };
        })
      : await load(page).then((result) => ({
          ...result,
          list: result.list.map(mapModelRecord),
        }));
    if (revision !== loadRevision) return;
    modelRecords.value = result.list;
    total.value = result.total;
    if (
      !fixed.length &&
      "pageNo" in result &&
      typeof result.pageNo === "number"
    )
      pageNo.value = result.pageNo;
  } catch (error: unknown) {
    if (revision !== loadRevision) return;
    modelRecords.value = [];
    total.value = 0;
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  } finally {
    if (revision === loadRevision) loading.value = false;
  }
}
onMounted(loadModels);

/** 进入新增模型二级页面。 */
function handleCreate(): void {
  void router.push({ name: "model-config-create" });
}

/** 进入编辑页，由独立页面加载完整模型详情。 */
function handleEditModel(model: ModelRecord): void {
  void router.push({ name: "model-config-edit", params: { id: model.key } });
}

/** 查看页使用相同表单并保持全部字段只读。 */
function handleViewModel(model: ModelRecord): void {
  void router.push({ name: "model-config-detail", params: { id: model.key } });
}

/** 按列表操作保存单个模型的启停，防止并行保存整份配置时互相覆盖。 */
async function handleToggleSearchModel(model: ModelRecord): Promise<void> {
  const { key, searchEnabled } = model;
  if (
    !admin.value ||
    pendingSearchModelKey.value ||
    !isSearchModelId(key) ||
    searchEnabled === undefined
  )
    return;
  pendingSearchModelKey.value = key;
  try {
    const { settings } = await loadSearchState();
    await saveSettings(
      role.value,
      setSearchModelEnabled(settings, key, !searchEnabled),
      permissions.value,
    );
    await loadModels();
    message.success(t("modelConfig.feedback.updated"));
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  } finally {
    pendingSearchModelKey.value = undefined;
  }
}

/** 删除模型后修正空页并重新加载当前页。 */
async function handleDeleteModel(model: ModelRecord): Promise<void> {
  if (isSearchModelId(model.key)) return;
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

/** 切换模型列表页码或每页条数并重新查询接口。 */
function handlePaginationChange(page: number, size: number): void {
  pageNo.value = page;
  pageSize.value = size;
  void loadModels();
}

/** 按模型名称搜索，并从第一页重新请求服务端列表。 */
function handleSearch(value: string): void {
  keyword.value = value.trim();
  pageNo.value = 1;
  void loadModels();
}

/** 按实际开启状态筛选，并从第一页重新查询匹配模型。 */
function handleIterationFilterChange(value: boolean | undefined): void {
  selfIterationEnabled.value = value;
  pageNo.value = 1;
  void loadModels();
}
</script>

<template>
  <div class="model-config-page">
    <ModelListPanel
      :models="modelRecords"
      :loading="loading"
      :keyword="keyword"
      :page-no="pageNo"
      :page-size="pageSize"
      :pending-search-model-key="pendingSearchModelKey"
      :self-iteration-enabled="selfIterationEnabled"
      :total="total"
      @edit="handleEditModel"
      @view="handleViewModel"
      @create="handleCreate"
      @delete="handleDeleteModel"
      @iteration-filter-change="handleIterationFilterChange"
      @pagination-change="handlePaginationChange"
      @search="handleSearch"
      @toggle-search-model="handleToggleSearchModel"
    />
  </div>
</template>

<style scoped lang="less">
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
