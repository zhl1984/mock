<template>
  <a-card :bordered="false" class="platform-datasets management-list-card">
    <DmAppTable
      class="pdc-list-header"
      :columns="[]"
      :table-title="t('platformDatasets.title')"
      :pagination="false"
      :column-manager="false"
    >
      <template #titleTool>
        <DmInput
          v-model:value="keyword"
          class="management-list-search"
          allow-clear
          size="large"
          :placeholder="t('platformDatasets.search')"
        >
          <template #prefix><SearchOutlined /></template>
        </DmInput>
        <a-select
          v-model:value="owner"
          class="pdc-owner-filter"
          size="large"
          :options="ownerOptions"
          :aria-label="t('platformDatasets.owner')"
        />
        <a-button type="primary" size="large" @click="handleImport">
          <template #icon><PlusOutlined /></template>
          {{ t("platformDatasets.importTitle") }}
        </a-button>
      </template>
    </DmAppTable>
    <a-alert v-if="error" :message="error" type="error" show-icon>
      <template #action
        ><a-button size="small" @click="load">{{
          t("platformDatasets.retry")
        }}</a-button></template
      >
    </a-alert>
    <div v-else class="pdc-body">
      <a-card size="small" class="pdc-filter" :body-style="filterStyle">
        <a-menu
          v-model:selected-keys="selectedModalities"
          mode="inline"
          :items="filterItems"
        />
      </a-card>
      <a-spin :spinning="loading">
        <a-empty
          v-if="!results.items.length && !loading"
          :description="t('platformDatasets.empty')"
        />
        <div v-else class="pdc-grid">
          <RouterLink
            v-for="dataset in results.items"
            :key="dataset.id"
            :to="{
              name: 'platform-datasets-detail',
              params: { id: dataset.id },
            }"
            class="pdc-link"
          >
            <a-card hoverable class="pdc-dataset">
              <div class="pdc-card-heading">
                <DatabaseOutlined class="pdc-card-icon" />
                <strong class="font-md" :title="dataset.name">{{
                  dataset.name
                }}</strong>
                <a-tag>{{
                  t(`platformDatasets.modalities.${dataset.modality}`)
                }}</a-tag>
              </div>
              <div class="pdc-card-meta font-sm">
                <span :title="dataset.id"
                  >{{ t("platformDatasets.id") }} {{ dataset.id }}</span
                >
                <span :title="getOwnerName(dataset)">{{
                  getOwnerName(dataset)
                }}</span>
              </div>
              <div class="pdc-card-footer font-xs">
                <span
                  >{{ t("platformDatasets.count") }}
                  {{ dataset.sampleCount }}</span
                >
                <time :datetime="dataset.updatedAt">{{
                  formatDateTime(dataset.updatedAt)
                }}</time>
              </div>
            </a-card>
          </RouterLink>
        </div>
        <a-pagination
          v-if="results.total > pageSize"
          v-model:current="page"
          :page-size="pageSize"
          :total="results.total"
          :show-size-changer="false"
          class="pdc-pagination"
        />
      </a-spin>
    </div>
  </a-card>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import {
  DatabaseOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons-vue";
import { loadPlatformCatalog } from "@/api/platform-datasets";
import {
  modalities,
  platformOwnerId,
  queryCatalog,
  type CatalogDataset,
  type Modality,
} from "@/api/platform-datasets/catalog";
import { formatDateTime } from "@/utils/format";

const { t } = useI18n();
const router = useRouter();
const datasets = shallowRef<CatalogDataset[]>([]);
const loading = ref(true);
const error = ref("");
const keyword = ref("");
const owner = ref("");
const selectedModalities = ref<string[]>(["all"]);
const page = ref(1);
const pageSize = 12;
const filterStyle = { padding: "8px" };
const filterItems = computed(() => [
  { key: "all", label: t("platformDatasets.all") },
  ...modalities.map((value) => ({
    key: value,
    label: t(`platformDatasets.modalities.${value}`),
  })),
]);
const modality = computed(() =>
  modalities.find(
    (value): value is Modality => value === selectedModalities.value[0],
  ),
);
const ownerOptions = computed(() => [
  { value: "", label: t("platformDatasets.allOwners") },
  ...Array.from(
    new Map(
      datasets.value.map((dataset) => [dataset.ownerId, getOwnerName(dataset)]),
    ),
    ([value, label]) => ({ value, label }),
  ),
]);
const results = computed(() =>
  queryCatalog(datasets.value, {
    ownerId: owner.value,
    keyword: keyword.value,
    modality: modality.value,
    page: page.value,
    pageSize,
  }),
);
watch([keyword, owner, modality], () => {
  page.value = 1;
});

/** 平台归属统一由语言包展示。 */
function getOwnerName(dataset: CatalogDataset): string {
  return dataset.ownerId === platformOwnerId
    ? t("platformDatasets.platform")
    : dataset.ownerName;
}

/** 查询失败保留重试入口，避免显示无数据的误导状态。 */
async function load(): Promise<void> {
  error.value = "";
  loading.value = true;
  try {
    datasets.value = (await loadPlatformCatalog()).datasets;
  } catch {
    error.value = t("platformDatasets.loadFailed");
  } finally {
    loading.value = false;
  }
}

/** 进入平台自有数据的导入二级页面。 */
function handleImport(): void {
  void router.push({ name: "platform-datasets-import" });
}
onMounted(load);
</script>

<style scoped>
.platform-datasets {
  height: 100%;
  background: var(--dm-bg-container);
}
.pdc-list-header {
  height: auto;
}
.pdc-owner-filter {
  width: 164px;
}
.pdc-card-heading,
.pdc-card-meta,
.pdc-card-footer {
  display: flex;
  align-items: center;
  gap: 12px;
}
.pdc-body {
  display: grid;
  grid-template-columns: 160px minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}
.pdc-filter :deep(.ant-menu) {
  border-inline-end: 0;
}
.pdc-grid {
  display: grid;
  /* 大屏最多四列，保留数据集名称和归属的阅读空间。 */
  grid-template-columns: repeat(
    auto-fill,
    minmax(min(100%, max(300px, calc((100% - 48px) / 4))), 1fr)
  );
  gap: 16px;
}
.pdc-link {
  display: block;
  min-width: 0;
  color: inherit;
}
.pdc-dataset {
  height: 100%;
}
.pdc-dataset > :deep(.ant-card-body) {
  padding: 16px;
}
.pdc-card-heading {
  gap: 8px;
}
.pdc-card-heading strong,
.pdc-card-meta span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pdc-card-heading .ant-tag {
  margin-inline-start: auto;
  margin-inline-end: 0;
}
.pdc-card-icon {
  color: var(--dm-primary, currentColor);
}
.pdc-card-meta,
.pdc-card-footer {
  color: var(--dm-text-3);
  margin-top: 8px;
  justify-content: space-between;
}
.pdc-card-meta span:last-child {
  flex-shrink: 0;
  max-width: 48%;
}
.pdc-pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
@media (max-width: 740px) {
  .pdc-body {
    grid-template-columns: 108px minmax(0, 1fr);
    gap: 8px;
  }
}
</style>
