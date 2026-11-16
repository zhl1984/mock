<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import ModelListPanel from "./components/ModelListPanel.vue";
import { mapModelRecord } from "./model-record";
import type { ModelRecord } from "@/views/model-config/types";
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

/** 按当前分页参数加载模型列表，失败时显示空状态。 */
async function loadModels(): Promise<void> {
  loading.value = true;
  try {
    const result = await getModelConfigPageApi({
      keyword: keyword.value || undefined,
      pageNo: pageNo.value,
      pageSize: pageSize.value,
      selfIterationEnabled: selfIterationEnabled.value,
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
/** 设计能力样例独立于生产模型配置，不改变现有接入接口。 */
function handleModelCapabilities(): void {
  void router.push({ name: "multimodal-design", query: { tab: "config" } });
}
</script>

<template>
  <div class="model-config-page">
    <div class="flex justify-end">
      <a-button
        v-if="router.hasRoute('multimodal-design')"
        @click="handleModelCapabilities"
        >{{ t("multimodal.modelEntry") }}</a-button
      >
    </div>
    <ModelListPanel
      :models="modelRecords"
      :loading="loading"
      :keyword="keyword"
      :page-no="pageNo"
      :page-size="pageSize"
      :self-iteration-enabled="selfIterationEnabled"
      :total="total"
      @edit="handleEditModel"
      @view="handleViewModel"
      @create="handleCreate"
      @delete="handleDeleteModel"
      @iteration-filter-change="handleIterationFilterChange"
      @pagination-change="handlePaginationChange"
      @search="handleSearch"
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
