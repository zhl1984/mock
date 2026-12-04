<script setup lang="ts">
import { computed, ref } from "vue";
import {
  DatabaseOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import {
  getDatasetCatalogMock,
  type DatasetCatalogType,
} from "@/api/dataset-catalog";
import { filterDatasetCatalog } from "@/views/dataset/utils";

const { t } = useI18n();
const router = useRouter();
const datasets = getDatasetCatalogMock();
const keyword = ref("");
const selectedType = ref<DatasetCatalogType | "">("");
const selectedOwner = ref("");
const typeKeys: DatasetCatalogType[] = [
  "text",
  "image",
  "audio",
  "video",
  "multimodal",
  "other",
];
const typeColors: Record<DatasetCatalogType, string> = {
  text: "green",
  image: "blue",
  audio: "purple",
  video: "orange",
  multimodal: "magenta",
  other: "default",
};
const typeOptions = computed(() =>
  typeKeys.map((value) => ({
    value,
    label: t(`datasetCatalog.types.${value}`),
  })),
);
const ownerOptions = computed(() => [
  { value: "", label: t("datasetCatalog.allOwners") },
  ...[...new Set(datasets.map((item) => item.owner))].map((owner) => ({
    value: owner,
    label: owner,
  })),
]);
const filteredDatasets = computed(() =>
  filterDatasetCatalog(
    datasets,
    keyword.value,
    selectedType.value,
    selectedOwner.value,
  ),
);

/** 进入独立的模拟导入页面。 */
function handleImportDataset(): void {
  void router.push({ name: "dataset-import" });
}
</script>

<template>
  <section class="dataset-page">
    <header class="dc-header">
      <h1 class="dc-title font-xl">{{ t("datasetCatalog.title") }}</h1>
      <div class="dc-tools">
        <a-input
          v-model:value="keyword"
          class="dc-search"
          :placeholder="t('datasetCatalog.search')"
          allow-clear
          size="large"
        >
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-select
          v-model:value="selectedOwner"
          class="dc-owner"
          :options="ownerOptions"
          size="large"
        />
        <a-button type="primary" size="large" @click="handleImportDataset">
          <template #icon><PlusOutlined /></template
          >{{ t("datasetCatalog.import") }}
        </a-button>
      </div>
    </header>
    <div class="dc-body">
      <nav
        class="dc-categories"
        :aria-label="t('datasetManagement.columns.dataType')"
      >
        <button
          type="button"
          class="dc-category"
          :class="{ 'dc-category--active': !selectedType }"
          :aria-pressed="!selectedType"
          @click="selectedType = ''"
        >
          {{ t("datasetCatalog.allTypes") }}
        </button>
        <button
          v-for="option in typeOptions"
          :key="option.value"
          type="button"
          class="dc-category"
          :class="{ 'dc-category--active': selectedType === option.value }"
          :aria-pressed="selectedType === option.value"
          @click="selectedType = option.value"
        >
          {{ option.label }}
        </button>
      </nav>
      <div class="dc-content">
        <div v-if="filteredDatasets.length" class="dc-grid">
          <article
            v-for="item in filteredDatasets"
            :key="item.id"
            class="dc-card"
          >
            <div class="dc-card-header">
              <div class="dc-card-name" :title="item.name">
                <DatabaseOutlined class="dc-icon" /><span>{{ item.name }}</span>
              </div>
              <a-tag :color="typeColors[item.type]">{{
                t(`datasetCatalog.types.${item.type}`)
              }}</a-tag>
            </div>
            <dl class="dc-fields">
              <div class="dc-field">
                <dt>{{ t("datasetCatalog.id") }}</dt>
                <dd>{{ item.id }}</dd>
              </div>
              <div class="dc-field">
                <dt>{{ t("datasetCatalog.owner") }}</dt>
                <dd>{{ item.owner }}</dd>
              </div>
              <div class="dc-field">
                <dt>{{ t("datasetCatalog.samples") }}</dt>
                <dd>{{ item.sampleCount }}</dd>
              </div>
              <div class="dc-field">
                <dt>{{ t("datasetCatalog.updatedAt") }}</dt>
                <dd :title="item.updatedAt">
                  {{ item.updatedAt }}
                </dd>
              </div>
            </dl>
          </article>
        </div>
        <a-empty v-else :description="t('datasetCatalog.empty')" />
      </div>
    </div>
  </section>
</template>

<style scoped lang="less">
.dataset-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.dc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
}
.dc-title {
  margin: 0;
  color: var(--dm-text);
  font-weight: 600;
}
.dc-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.dc-search {
  width: 240px;
}
.dc-owner {
  display: inline-block;
  width: 164px;
}
.dc-body {
  display: flex;
  flex: 1;
  min-height: 0;
  gap: 16px;
}
.dc-categories {
  flex: 0 0 160px;
  overflow-y: auto;
  padding: 12px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.dc-category {
  display: block;
  width: 100%;
  padding: 10px 24px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dm-text);
  text-align: left;
  cursor: pointer;
}
.dc-category:hover,
.dc-category--active {
  color: var(--dm-link);
  background: var(--dm-primary-bg);
}
.dc-content {
  flex: 1;
  min-width: 0;
  overflow: auto;
}
.dc-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.dc-card {
  min-width: 0;
  min-height: 180px;
  padding: 16px;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
}
.dc-card:hover {
  border-color: var(--dm-link);
}
.dc-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}
.dc-card-header :deep(.ant-tag) {
  flex-shrink: 0;
  max-width: 40%;
  overflow: hidden;
  margin: 0;
  text-overflow: ellipsis;
}
.dc-card-name {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 8px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--dm-text);
  font-weight: 600;
  text-align: left;
}
.dc-card-name span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dc-icon {
  flex-shrink: 0;
  color: var(--dm-link);
}
.dc-fields {
  display: grid;
  gap: 8px;
  margin: 0;
}
.dc-field {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 8px;
}
.dc-field dt {
  color: var(--dm-text-3);
}
.dc-field dd {
  overflow: hidden;
  margin: 0;
  color: var(--dm-text-2);
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 1400px) {
  .dc-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 850px) {
  .dc-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .dc-categories {
    flex-basis: 120px;
  }
  .dc-category {
    padding: 10px 12px;
  }
}
@media (max-width: 560px) {
  .dc-body {
    flex-direction: column;
  }
  .dc-categories {
    display: flex;
    flex: 0 0 auto;
    gap: 4px;
    overflow-x: auto;
  }
  .dc-category {
    width: auto;
    flex: 0 0 auto;
  }
  .dc-tools {
    width: 100%;
  }
  .dc-search {
    flex: 1;
    min-width: 150px;
  }
}
</style>
