<script setup lang="ts">
import { computed, ref } from "vue";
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
import { scenarioDatasetMock, type ScenarioDatasetMock } from "../mock";

const { t } = useI18n();
const { token } = theme.useToken();
const search = ref("");
const selectedDataset = ref<ScenarioDatasetMock | null>(null);
// 详情展示无千分位整数，卡片继续保留原有格式。
const detailSamples = computed(
  () => selectedDataset.value?.samples.replaceAll(",", "") ?? "",
);
const metrics = computed(() => [
  {
    key: "total",
    label: t("scenarioDetail.datasetsPage.metrics.total"),
    value: "26.4",
    unit: "TB",
    icon: DatabaseFilled,
  },
  {
    key: "linked",
    label: t("scenarioDetail.datasetsPage.metrics.linked"),
    value: "38",
    icon: AppstoreFilled,
  },
  {
    key: "ready",
    label: t("scenarioDetail.datasetsPage.metrics.ready"),
    value: "31",
    icon: ThunderboltFilled,
  },
  {
    key: "parsing",
    label: t("scenarioDetail.datasetsPage.metrics.parsing"),
    value: "4",
    icon: FileTextFilled,
  },
  {
    key: "pending",
    label: t("scenarioDetail.datasetsPage.metrics.pending"),
    value: "3",
    icon: CheckCircleFilled,
  },
]);

/** 搜索演示记录的名称、类型和关联场景。 */
const filteredDatasets = computed(() => {
  const keyword = search.value.trim().toLocaleLowerCase();
  if (!keyword) return scenarioDatasetMock;
  return scenarioDatasetMock.filter((dataset) =>
    [dataset.name, dataset.type, dataset.association].some((value) =>
      value.toLocaleLowerCase().includes(keyword),
    ),
  );
});

/** 展示当前演示记录的详情。 */
function handleViewDataset(dataset: ScenarioDatasetMock): void {
  selectedDataset.value = dataset;
}

/** 关闭详情时清除所选记录。 */
function handleCloseDataset(): void {
  selectedDataset.value = null;
}
</script>

<template>
  <section class="scenario-datasets">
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
            <div class="sd-metric-label font-xs m-b-4">{{ metric.label }}</div>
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
        <div class="sd-list-heading items-center gap-8">
          <h2 class="font-xl font-bold m-0">
            {{ t("scenarioDetail.datasetsPage.listTitle") }}
          </h2>
          <span class="sd-record-count font-xs">{{
            t("scenarioDetail.datasetsPage.recordCount", {
              count: filteredDatasets.length,
            })
          }}</span>
        </div>
        <a-input
          v-model:value="search"
          class="sd-search"
          size="large"
          allow-clear
          :placeholder="t('scenarioDetail.datasetsPage.searchPlaceholder')"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
      </div>
      <div v-if="filteredDatasets.length" class="sd-grid">
        <a-card
          v-for="dataset in filteredDatasets"
          :key="dataset.id"
          class="sd-dataset-card"
          :style="{ boxShadow: token.boxShadowTertiary }"
        >
          <span class="sd-dataset-icon flex-center font-xl" aria-hidden="true"
            ><DatabaseOutlined
          /></span>
          <h3 class="sd-dataset-name font-md font-bold">
            {{ dataset.name }}
          </h3>
          <p class="sd-description font-xs">{{ dataset.description }}</p>
          <div class="sd-dataset-stats">
            <div>
              <strong class="font-base">{{ dataset.size }}</strong
              ><span class="font-xs">{{
                t("scenarioDetail.datasetsPage.size")
              }}</span>
            </div>
            <div>
              <strong class="font-base">{{ dataset.samples }}</strong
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
      <a-empty v-else :description="t('scenarioDetail.datasetsPage.empty')" />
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
          >{{ selectedDataset.description }}</a-descriptions-item
        >
        <a-descriptions-item
          :label="t('scenarioDetail.datasetsPage.samples')"
          >{{ detailSamples }}</a-descriptions-item
        >
        <a-descriptions-item :label="t('scenarioDetail.datasetsPage.size')">{{
          selectedDataset.size
        }}</a-descriptions-item>
        <a-descriptions-item
          :label="t('scenarioDetail.datasetsPage.projectCount')"
          >{{ selectedDataset.projectCount }}</a-descriptions-item
        >
        <a-descriptions-item
          :label="t('scenarioDetail.datasetsPage.createdAt')"
          >{{ selectedDataset.createdAt }}</a-descriptions-item
        >
        <a-descriptions-item
          :label="t('scenarioDetail.datasetsPage.updatedAt')"
          >{{ selectedDataset.updatedAt }}</a-descriptions-item
        >
      </a-descriptions>
    </a-drawer>
  </section>
</template>

<style scoped lang="less">
.scenario-datasets {
  min-width: 0;
}
.sd-section-title {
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
.sd-list-section {
  margin-top: 24px;
  padding: 20px;
  border-radius: 8px;
}
.sd-list-header {
  display: flex;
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
  min-height: 298px;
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
  margin-top: auto;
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
