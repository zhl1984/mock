<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import ModelListPanel from "./components/ModelListPanel.vue";
import { mapModelRecord } from "./model-record";
import {
  RERANK_TEXT_ID,
  updateRerankValidationModel,
} from "@/api/rerank-workflow";
import type { ModelRecord } from "@/views/model-config/types";
import { loadSearchState, saveSettings } from "@/api/semantic-search";
import { useSearchSettingsAccess } from "@/views/search-settings/useSearchSettingsAccess";
import {
  isSearchModelId,
  paginateWithSearchModels,
  setSearchModelEnabled,
} from "./search-models";
import { loadSupplementalModels } from "./supplemental-models";
import {
  deleteModelConfigApi,
  getModelConfigPageApi,
} from "@/api/model-config";
import {
  loadModelCardOverrides,
  saveModelCardOverride,
} from "@/api/model-card-overrides";

const { t } = useI18n();
const router = useRouter();
const modelRecords = ref<ModelRecord[]>([]);
const loading = ref(false);
const paginationPending = ref(false);
const pageNo = ref(1);
const pageSize = ref(10);
const total = ref(0);
const keyword = ref("");
const selfIterationEnabled = ref<boolean>();
const pendingModelKey = ref<ModelRecord["key"]>();
const { admin, role, permissions } = useSearchSettingsAccess();
let loadRevision = 0;

/** 按当前分页参数加载模型列表，失败时显示空状态。 */
async function loadModels(showEarly = true): Promise<void> {
  const revision = ++loadRevision;
  const query = keyword.value;
  const page = pageNo.value;
  const size = pageSize.value;
  const iteration = selfIterationEnabled.value;
  loading.value = true;
  const isAdmin = admin.value;
  paginationPending.value = isAdmin;
  /** Read each underlying page once, including the page shown before the merge. */
  const pages = new Map<number, ReturnType<typeof getModelConfigPageApi>>();
  function readPage(next: number) {
    const pending = pages.get(next);
    if (pending) return pending;
    const request = getModelConfigPageApi({
      keyword: query || undefined,
      pageNo: next,
      pageSize: size,
      selfIterationEnabled: iteration,
    });
    pages.set(next, request);
    return request;
  }
  try {
    const overridesRequest = loadModelCardOverrides().catch(() => undefined);
    // Only the first merged page is guaranteed to use the first ordinary page.
    const early =
      showEarly && (page === 1 || !isAdmin)
        ? readPage(page).then(
            (result) => {
              if (revision !== loadRevision || !result.list.length) return;
              modelRecords.value = result.list.map((record) => ({
                ...mapModelRecord(record),
                enabled: undefined,
              }));
              loading.value = false;
            },
            () => undefined,
          )
        : undefined;
    const savedOverrides = await overridesRequest;
    if (revision !== loadRevision) return;
    const overrides = savedOverrides ?? {};
    const supplemental = isAdmin
      ? await loadSupplementalModels(true, overrides, query, iteration)
      : undefined;
    await early;
    if (revision !== loadRevision) return;
    const fixed = supplemental?.rows ?? [];
    const supplementalError =
      supplemental?.searchError ?? supplemental?.validationError;
    // A failed supplemental read must not remove the ordinary cards.
    if (supplementalError || !savedOverrides)
      message.error(
        supplementalError instanceof Error
          ? supplementalError.message
          : t("modelConfig.feedback.operationFailed"),
      );
    /** Apply known overrides only after they have been read. */
    const load = async (next: number) => {
      const result = await readPage(next);
      return {
        ...result,
        list: result.list.map((record) => {
          const model = mapModelRecord(record);
          return {
            ...model,
            enabled: savedOverrides
              ? (overrides[model.key] ?? model.enabled)
              : undefined,
          };
        }),
      };
    };
    const result = fixed.length
      ? await paginateWithSearchModels(fixed, page, size, async (next) => {
          try {
            return await load(next);
          } catch (error) {
            if (!supplemental?.hasLocal) throw error;
            message.warning(t("modelConfig.feedback.operationFailed"));
            return { list: [], total: 0 };
          }
        })
      : await load(page);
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
    if (revision === loadRevision) {
      loading.value = false;
      paginationPending.value = false;
    }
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

/** 保存单张卡片的启停，防止并行写入同一份检索配置。 */
async function handleToggleModel(
  model: ModelRecord,
  enabled: boolean,
): Promise<void> {
  const { key } = model;
  if (pendingModelKey.value !== undefined) return;
  pendingModelKey.value = key;
  try {
    if (key === RERANK_TEXT_ID) {
      if (!admin.value) return;
      await updateRerankValidationModel(enabled);
    } else if (isSearchModelId(key)) {
      if (!admin.value) return;
      const { settings } = await loadSearchState();
      await saveSettings(
        role.value,
        setSearchModelEnabled(settings, key, enabled),
        permissions.value,
      );
    } else {
      // 普通模型的启停先由设计 Mock 提供，独立于自迭代。
      await saveModelCardOverride(key, enabled);
    }
    await loadModels(false);
    message.success(t("modelConfig.feedback.updated"));
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("modelConfig.feedback.operationFailed"),
    );
  } finally {
    pendingModelKey.value = undefined;
  }
}

/** 删除模型后修正空页并重新加载当前页。 */
async function handleDeleteModel(model: ModelRecord): Promise<void> {
  try {
    if (model.key === RERANK_TEXT_ID) {
      if (!admin.value) return;
      await updateRerankValidationModel(null);
    } else if (isSearchModelId(model.key)) {
      if (!admin.value) return;
      // 预览删除仅移出模型目录，不改动检索服务接入配置。
      await saveModelCardOverride(model.key, null);
    } else {
      await deleteModelConfigApi(model.key);
    }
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
      :pagination-pending="paginationPending"
      :pending-model-key="pendingModelKey"
      :self-iteration-enabled="selfIterationEnabled"
      :total="total"
      @edit="handleEditModel"
      @view="handleViewModel"
      @create="handleCreate"
      @delete="handleDeleteModel"
      @iteration-filter-change="handleIterationFilterChange"
      @pagination-change="handlePaginationChange"
      @search="handleSearch"
      @toggle-model="handleToggleModel"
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
