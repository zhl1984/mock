<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  getScenarioDatasetsApi,
  type ScenarioDataset,
  type ScenarioDatasets,
} from "@/api/scenario";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";
import { formatDateTime } from "@/utils/format";
import { useI18n } from "vue-i18n";
import { theme } from "ant-design-vue";
import {
  AppstoreFilled,
  CheckCircleFilled,
  DatabaseFilled,
  DatabaseOutlined,
  FileTextFilled,
  SearchOutlined,
  ThunderboltFilled,
} from "@ant-design/icons-vue";
const route = useRoute();
const result = ref<ScenarioDatasets | null>(null);
const loading = ref(false);
const page = ref(1);
const pageSize = ref(10);
let requestId = 0;

/** Load the server page and keep statistics independent from the current search. */
async function loadDatasets(): Promise<void> {
  const currentRequest = ++requestId;
  const id = Number(route.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    // 无效场景 ID 会使之前的请求失效，同时结束加载状态。
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const data = await getScenarioDatasetsApi(id, {
      pageNo: page.value,
      pageSize: pageSize.value,
      keyword: search.value,
    });
    if (currentRequest === requestId) result.value = data;
  } catch {
    // 接口层已提示请求错误，保留上次成功加载的数据。
    return;
  } finally {
    if (currentRequest === requestId) loading.value = false;
  }
}

/** Start a new server search from the first page. */
function handleSearch(): void {
  page.value = 1;
  void loadDatasets();
}
/** Keep the current page when the page size is unchanged. */
function handlePage(next: number, size: number): void {
  page.value = next;
  pageSize.value = size;
  void loadDatasets();
}

const { t } = useI18n();

/** 与项目列表使用同一套分页计数文案。 */
function showPaginationTotal(
  total: number,
  [start, end]: [number, number],
): string {
  return t("ruleCenter.pagination", { start, end, total });
}
const { token } = theme.useToken();
const search = ref("");
const selectedDataset = ref<ScenarioDataset | null>(null);
// 空描述包括空字符串及纯空白文本，统一使用页面空值占位。
const detailDescription = computed(() =>
  selectedDataset.value?.description?.trim()
    ? selectedDataset.value.description
    : DEFAULT_EMPTY_TEXT,
);
watch(
  () => route.params.id,
  () => {
    result.value = null;
    selectedDataset.value = null;
    page.value = 1;
    void loadDatasets();
  },
  { immediate: true },
);
/** 统计及单条记录按 1 TB = 1024**4 字节换算并保留两位小数，未知容量保留为空值。 */
function formatStorage(
  bytes: number | null | undefined,
  includeUnit = true,
): string {
  if (bytes == null) return DEFAULT_EMPTY_TEXT;
  const amount = (bytes / 1024 ** 4).toFixed(2);
  return includeUnit ? `${amount} TB` : amount;
}
const metrics = computed(() => [
  {
    key: "total",
    label: t("scenarioDetail.datasetsPage.metrics.total"),
    value: formatStorage(result.value?.statistics.storageBytes, false),
    unit: result.value?.statistics.storageBytes == null ? undefined : "TB",
    icon: DatabaseFilled,
  },
  {
    key: "linked",
    label: t("scenarioDetail.datasetsPage.metrics.linked"),
    value: result.value?.statistics.datasetCount ?? 0,
    icon: AppstoreFilled,
  },
  {
    key: "ready",
    label: t("scenarioDetail.datasetsPage.metrics.ready"),
    value: result.value?.statistics.availableCount ?? 0,
    icon: ThunderboltFilled,
  },
  {
    key: "parsing",
    label: t("scenarioDetail.datasetsPage.metrics.parsing"),
    value: result.value?.statistics.parsingCount ?? 0,
    icon: FileTextFilled,
  },
  {
    key: "pending",
    label: t("scenarioDetail.datasetsPage.metrics.pending"),
    value: result.value?.statistics.pendingCount ?? 0,
    icon: CheckCircleFilled,
  },
]);

const datasets = computed(() => result.value?.page.list ?? []);

/** 展示当前接口记录的详情。 */
function handleViewDataset(dataset: ScenarioDataset): void {
  selectedDataset.value = dataset;
}

/** 关闭详情时清除所选记录。 */
function handleCloseDataset(): void {
  selectedDataset.value = null;
}
</script>

<template>
  <section class="scenario-datasets">
    <a-spin :spinning="loading">
      <h2 class="sd-section-title font-xl font-bold">
        {{ t("scenarioDetail.datasetsPage.overviewTitle") }}
      </h2>
      <a-card
        class="sd-overview"
        :bordered="false"
        :style="{ boxShadow: token.boxShadowTertiary }"
      >
        <div class="sd-metrics">
          <div
            v-for="metric in metrics"
            :key="metric.key"
            class="sd-metric flex-center gap-16"
          >
            <span class="sd-metric-icon flex-center font-xl" aria-hidden="true"
              ><component :is="metric.icon"
            /></span>
            <div class="sd-metric-copy">
              <div class="sd-metric-label font-xs m-b-4">
                {{ metric.label }}
              </div>
              <div class="sd-metric-value-row items-end gap-4">
                <span class="sd-metric-value font-xxl">{{ metric.value }}</span>
                <span v-if="metric.unit" class="sd-metric-unit font-xs">{{
                  metric.unit
                }}</span>
              </div>
            </div>
          </div>
        </div>
      </a-card>

      <section
        class="sd-list-section"
        :style="{ boxShadow: token.boxShadowTertiary }"
      >
        <div class="sd-list-header">
          <div class="sd-list-heading items-end gap-8">
            <h2 class="font-xl font-bold m-0">
              {{ t("scenarioDetail.datasetsPage.listTitle") }}
            </h2>
            <span class="sd-record-count font-xs">{{
              t("scenarioDetail.datasetsPage.recordCount", {
                count: result?.page.total ?? 0,
              })
            }}</span>
          </div>
          <a-input
            v-model:value="search"
            class="sd-search"
            size="large"
            allow-clear
            :placeholder="t('scenarioDetail.datasetsPage.searchPlaceholder')"
            @press-enter="handleSearch"
            @change="handleSearch"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
        </div>
        <div
          class="sd-list-body"
          :class="{ 'flex-center': datasets.length === 0 }"
        >
          <div v-if="datasets.length" class="sd-grid">
            <a-card
              v-for="dataset in datasets"
              :key="dataset.id"
              class="sd-dataset-card"
              :style="{ boxShadow: token.boxShadowTertiary }"
            >
              <span
                class="sd-dataset-icon flex-center font-xl"
                aria-hidden="true"
                ><DatabaseOutlined
              /></span>
              <h3 class="sd-dataset-name font-md font-bold">
                {{ dataset.name }}
              </h3>
              <p class="sd-description font-xs">
                {{ dataset.description ?? DEFAULT_EMPTY_TEXT }}
              </p>
              <div class="sd-dataset-stats">
                <div>
                  <strong class="font-md">{{
                    formatStorage(dataset.storageBytes)
                  }}</strong
                  ><span class="font-xs">{{
                    t("scenarioDetail.datasetsPage.size")
                  }}</span>
                </div>
                <div>
                  <strong class="font-md">{{
                    dataset.itemCount ?? DEFAULT_EMPTY_TEXT
                  }}</strong
                  ><span class="font-xs">{{
                    t("scenarioDetail.datasetsPage.samples")
                  }}</span>
                </div>
              </div>
              <a-button
                type="link"
                class="sd-view"
                @click="handleViewDataset(dataset)"
                >{{ t("scenarioDetail.datasetsPage.view") }}</a-button
              >
            </a-card>
          </div>
          <a-empty
            v-else
            :description="t('scenarioDetail.datasetsPage.empty')"
          />
        </div>
        <div class="sd-pagination justify-end">
          <a-pagination
            :current="page"
            :page-size="pageSize"
            :page-size-options="TABLE_PAGE_SIZE_OPTIONS"
            :total="result?.page.total ?? 0"
            :show-total="showPaginationTotal"
            show-size-changer
            @change="handlePage"
          />
        </div>
      </section>
      <a-drawer
        :open="selectedDataset !== null"
        :title="t('scenarioDetail.datasetsPage.detailTitle')"
        placement="right"
        width="min(520px, 100vw)"
        :body-style="{ padding: '24px' }"
        @close="handleCloseDataset"
      >
        <a-descriptions
          v-if="selectedDataset"
          class="sd-detail-fields"
          bordered
          :column="1"
        >
          <a-descriptions-item
            :label="t('scenarioDetail.datasetsPage.listTitle')"
            >{{ selectedDataset.name }}</a-descriptions-item
          >
          <a-descriptions-item
            :label="t('scenarioDetail.datasetsPage.description')"
            >{{ detailDescription }}</a-descriptions-item
          >
          <a-descriptions-item
            :label="t('scenarioDetail.datasetsPage.samples')"
            >{{
              selectedDataset.itemCount ?? DEFAULT_EMPTY_TEXT
            }}</a-descriptions-item
          >
          <a-descriptions-item :label="t('scenarioDetail.datasetsPage.size')">{{
            formatStorage(selectedDataset.storageBytes)
          }}</a-descriptions-item>
          <a-descriptions-item
            :label="t('scenarioDetail.datasetsPage.projectCount')"
            >{{
              selectedDataset.projectReferenceCount ?? DEFAULT_EMPTY_TEXT
            }}</a-descriptions-item
          >
          <a-descriptions-item
            :label="t('scenarioDetail.datasetsPage.createdAt')"
            >{{
              formatDateTime(selectedDataset.createdAt)
            }}</a-descriptions-item
          >
          <a-descriptions-item
            :label="t('scenarioDetail.datasetsPage.updatedAt')"
            >{{
              formatDateTime(selectedDataset.updatedAt)
            }}</a-descriptions-item
          >
        </a-descriptions>
      </a-drawer>
    </a-spin>
  </section>
</template>

<style scoped lang="less">
.sd-pagination {
  flex-shrink: 0;
  margin-top: 8px;
}

/* 撑满页签剩余高度，把纵向滚动限制在列表区，分页留在模块底部。 */
.scenario-datasets {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
}

.scenario-datasets :deep(.ant-spin-nested-loading),
.scenario-datasets :deep(.ant-spin-container) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.sd-section-title {
  flex-shrink: 0;
  margin: 0 0 24px;
}
.sd-overview,
.sd-list-section {
  background: var(--dm-bg-container);
}
.sd-overview :deep(.ant-card-body) {
  padding: 20px;
}
.sd-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;
  min-height: 96px;
}
.sd-metric {
  min-width: 0;
  min-height: 56px;
}
.sd-metric + .sd-metric {
  border-left: 1px solid var(--dm-border-2);
}
.sd-metric-icon {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 7px solid var(--dm-bg-layout);
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.sd-metric-copy {
  min-width: 0;
}
.sd-metric-label {
  color: var(--dm-text);
}
.sd-metric-value-row {
  display: flex;
}
.sd-metric-value {
  line-height: 1;
  font-weight: 400;
}
.sd-metric-unit {
  padding-bottom: 1px;
  color: var(--dm-text-3);
  line-height: 1;
  font-weight: 600;
}
.sd-overview {
  flex-shrink: 0;
}

.sd-list-section {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  margin-top: 24px;
  padding: 20px;
  border-radius: 8px;
}

/* 卡片超出时只滚动列表；内边距留给卡片阴影，避免被滚动容器裁切。 */
.sd-list-body {
  flex: 1;
  min-height: 0;
  margin: 0 -8px;
  padding: 4px 8px 8px;
  overflow-y: auto;
}

/* 去掉 Empty 默认上下外边距，空状态才能对齐列表区的垂直中线。 */
.sd-list-body.flex-center :deep(.ant-empty) {
  margin: 0;
}
.sd-list-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.sd-list-heading {
  display: flex;
  flex-wrap: wrap;
  min-width: 0;
}
.sd-record-count,
.sd-description,
.sd-dataset-stats span {
  color: var(--dm-text-3);
}
.sd-search {
  width: 240px;
  height: 40px;
  max-width: 100%;
}
.sd-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
}
.sd-dataset-card {
  min-width: 0;
}
.sd-dataset-card :deep(.ant-card-body) {
  display: flex;
  flex-direction: column;
  min-height: 288px;
  padding: 20px;
}
.sd-dataset-icon {
  width: 42px;
  height: 42px;
  margin-bottom: 24px;
  border-radius: 4px;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.sd-dataset-name {
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}
.sd-description {
  margin: 0 0 20px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.sd-dataset-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 24px;
}
.sd-dataset-stats div {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 4px;
}
.sd-dataset-stats strong {
  overflow-wrap: anywhere;
}
.sd-view {
  align-self: flex-start;
  height: auto;
  padding: 0;
  margin-top: 16px;
}
/* 固定标签宽度，背景与分隔线沿用描述列表的主题样式。 */
.sd-detail-fields :deep(.ant-descriptions-view table) {
  table-layout: fixed;
}
.sd-detail-fields :deep(.ant-descriptions-item-label) {
  width: 120px;
}
.sd-detail-fields :deep(.ant-descriptions-item-content) {
  overflow-wrap: anywhere;
}
@media (max-width: 1300px) {
  .sd-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sd-metrics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 0;
  }
  .sd-metric:nth-child(4) {
    border-left: none;
  }
}
@media (max-width: 700px) {
  .sd-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sd-metric:nth-child(3),
  .sd-metric:nth-child(5) {
    border-left: none;
  }
  .sd-metric:nth-child(4) {
    border-left: 1px solid var(--dm-border-2);
  }
  .sd-list-header {
    align-items: stretch;
    flex-direction: column;
  }
  .sd-search {
    width: 100%;
  }
  .sd-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 420px) {
  .sd-metrics {
    grid-template-columns: minmax(0, 1fr);
  }
  .sd-metric + .sd-metric {
    border-left: none;
  }
}
</style>
