<template>
  <a-card :bordered="false" class="platform-dataset-detail">
    <template v-if="dataset && catalog && snapshot && !error" #title>
      <div class="pdd-header">
        <div class="pdd-identity">
          <h1 class="pdd-title font-xxl font-bold">{{ dataset.name }}</h1>
          <a-tag>{{ ownerName }}</a-tag>
        </div>
        <a-space wrap>
          <a-select
            v-model:value="versionId"
            :options="versionOptions"
            :aria-label="t('platformDatasets.version')"
            class="pdd-version-select"
          />
          <a-button
            :disabled="!availableFiles.length || unavailableCount > 0"
            :loading="downloading"
            @click="handleOriginalDownload"
          >
            <template #icon><DownloadOutlined /></template
            >{{ t("platformDatasets.originalFiles") }}
          </a-button>
          <a-button
            :disabled="!snapshot.annotations.length"
            @click="handleAnnotationDownload"
          >
            <template #icon><DownloadOutlined /></template
            >{{ t("platformDatasets.downloadAnnotations") }}
          </a-button>
        </a-space>
      </div>
    </template>
    <a-spin :spinning="loading">
      <a-alert v-if="error" type="error" :message="error" show-icon>
        <template #action
          ><a-button size="small" @click="load">{{
            t("platformDatasets.retry")
          }}</a-button></template
        >
      </a-alert>
      <template v-else-if="dataset && catalog && snapshot">
        <a-alert
          v-if="unavailableCount"
          class="pdd-warning"
          type="warning"
          show-icon
          :message="
            t('platformDatasets.versionUnavailable', {
              count: unavailableCount,
            })
          "
        />
        <a-tabs v-model:active-key="tab">
          <a-tab-pane key="overview" :tab="t('platformDatasets.tabs.overview')">
            <div class="pdd-overview">
              <section>
                <h2 class="font-md font-bold m-0 m-b-16">
                  {{ t("platformDatasets.description") }}
                </h2>
                <p class="pdd-description m-0">
                  {{ dataset.description || "—" }}
                </p>
              </section>
              <section class="pdd-overview-meta">
                <h2 class="font-md font-bold m-0 m-b-16">
                  {{ t("datasetManagement.detail.basicInfo") }}
                </h2>
                <a-descriptions :column="1" size="small">
                  <a-descriptions-item
                    v-for="field in overview"
                    :key="field.label"
                    :label="field.label"
                    >{{ field.value }}</a-descriptions-item
                  >
                </a-descriptions>
              </section>
            </div>
          </a-tab-pane>
          <a-tab-pane key="samples" :tab="t('platformDatasets.tabs.samples')">
            <div class="pdd-toolbar pdd-toolbar--samples">
              <span class="pdd-muted">{{
                t("platformDatasets.sampleTotal", {
                  count: filteredSamples.length,
                })
              }}</span>

              <DmInput
                v-model:value="keyword"
                class="pdd-sample-search"
                allow-clear
                size="large"
                :placeholder="t('platformDatasets.searchSamples')"
              >
                <template #prefix><SearchOutlined /></template>
              </DmInput>
            </div>
            <a-empty
              v-if="!filteredSamples.length"
              :description="t('platformDatasets.noSamples')"
            />
            <div v-else class="pdd-samples">
              <div class="pdd-sample-list">
                <a-menu
                  v-model:selected-keys="selectedSample"
                  mode="inline"
                  :items="sampleOptions"
                />
                <a-pagination
                  v-if="filteredSamples.length > pageSize"
                  v-model:current="page"
                  size="small"
                  :page-size="pageSize"
                  :total="filteredSamples.length"
                  :show-size-changer="false"
                />
              </div>
              <SamplePreview
                v-if="activeSample"
                :key="activeSample.id"
                :sample="activeSample"
                :catalog="catalog"
              />
            </div>
          </a-tab-pane>
          <a-tab-pane
            key="annotations"
            :tab="t('platformDatasets.tabs.annotations')"
          >
            <div class="pdd-toolbar">
              <a-select
                v-model:value="annotationSample"
                show-search
                option-filter-prop="label"
                :options="annotationSampleOptions"
                :aria-label="t('platformDatasets.sample')"
              />
              <a-select
                v-model:value="annotationSource"
                :options="annotationSourceOptions"
                :aria-label="t('platformDatasets.source')"
              />
            </div>
            <a-empty
              v-if="!annotations.length"
              :description="t('platformDatasets.noAnnotations')"
            />
            <a-collapse v-else>
              <a-collapse-panel
                v-for="(record, index) in annotations"
                :key="index"
                :header="annotationTitle(record)"
              >
                <pre class="pdd-json">{{ printResult(record.result) }}</pre>
              </a-collapse-panel>
            </a-collapse>
          </a-tab-pane>
          <a-tab-pane key="history" :tab="t('platformDatasets.tabs.history')">
            <a-empty
              v-if="!dataset.versions.length"
              :description="t('platformDatasets.noVersions')"
            />
            <a-list
              v-else
              item-layout="horizontal"
              :data-source="dataset.versions"
            >
              <template #renderItem="{ item }">
                <a-list-item>
                  <a-list-item-meta
                    :title="versionTitle(item)"
                    :description="versionDescription(item)"
                  />
                  <template #actions
                    ><a-button
                      type="link"
                      :disabled="versionId === item.id"
                      @click="openVersion(item.id)"
                      >{{ t("platformDatasets.viewVersion") }}</a-button
                    ></template
                  >
                </a-list-item>
              </template>
            </a-list>
          </a-tab-pane>
        </a-tabs>
      </template>
    </a-spin>
  </a-card>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { assetUrl } from "@/api/platform-datasets/assets";
import { DownloadOutlined, SearchOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import {
  loadPlatformCatalog,
  type CatalogStore,
} from "@/api/platform-datasets";
import {
  platformOwnerId,
  type CatalogVersion,
  type PublishedAnnotation,
} from "@/api/platform-datasets/catalog";
import {
  packOriginalFiles,
  saveDownload,
  uniqueFiles,
} from "@/api/platform-datasets/download";
import { importFormats } from "@/api/platform-datasets/prepare-import";
import { formatDateTime } from "@/utils/format";
import SamplePreview from "./components/SamplePreview.vue";

import { useCatalogBreadcrumb } from "../useCatalogBreadcrumb";

useCatalogBreadcrumb("platformDatasets.detailTitle");
const { t } = useI18n();
const route = useRoute();
const catalog = shallowRef<CatalogStore>();
const dataset = computed(() =>
  catalog.value?.datasets.find(({ id }) => id === route.params.id),
);
const loading = ref(true),
  error = ref(""),
  downloading = ref(false);
const tab = ref("overview"),
  versionId = ref("current");
const keyword = ref(""),
  page = ref(1),
  selectedSample = ref<string[]>([]);
const annotationSample = ref(""),
  annotationSource = ref("");
const pageSize = 10;
const ownerName = computed(() =>
  dataset.value?.ownerId === platformOwnerId
    ? t("platformDatasets.platform")
    : dataset.value?.ownerName,
);
const activeVersion = computed(() =>
  versionId.value === "current"
    ? dataset.value?.versions[0]
    : dataset.value?.versions.find(({ id }) => id === versionId.value),
);
const snapshot = computed(() => activeVersion.value ?? dataset.value?.current);
const versionOptions = computed(() => [
  { value: "current", label: t("platformDatasets.latest") },
  ...(dataset.value?.versions ?? []).map(({ id }) => ({
    value: id,
    label: id,
  })),
]);
const files = computed(() =>
  uniqueFiles(snapshot.value?.samples.flatMap((sample) => sample.files) ?? []),
);
const availableFiles = computed(() =>
  catalog.value
    ? files.value.filter((file) => !!assetUrl(catalog.value!, file))
    : [],
);
const unavailableCount = computed(
  () => files.value.length - availableFiles.value.length,
);
const sampleNames = computed(
  () =>
    new Map(snapshot.value?.samples.map(({ id, name }) => [id, name]) ?? []),
);
const overview = computed(() => {
  const item = dataset.value;
  if (!item) return [];
  const knownFormat = importFormats.some((format) => format === item.format);
  return [
    { label: t("platformDatasets.id"), value: item.id },
    {
      label: t("platformDatasets.modality"),
      value: t(`platformDatasets.modalities.${item.modality}`),
    },
    {
      label: t("platformDatasets.source"),
      value: activeVersion.value?.source ?? item.source,
    },
    {
      label: t("platformDatasets.businessType"),
      value: item.businessType,
    },
    {
      label: t("platformDatasets.format"),
      value: knownFormat
        ? t(`platformDatasets.formats.${item.format}`)
        : item.format,
    },
    {
      label: t("platformDatasets.count"),
      value: snapshot.value?.samples.length ?? 0,
    },
    {
      label: t("platformDatasets.version"),
      value: activeVersion.value?.id ?? t("platformDatasets.noVersions"),
    },
  ];
});
const filteredSamples = computed(() => {
  const value = keyword.value.trim().toLowerCase();
  return (
    snapshot.value?.samples.filter(
      (sample) =>
        sample.name.toLowerCase().includes(value) ||
        sample.id.toLowerCase().includes(value),
    ) ?? []
  );
});
const pageSamples = computed(() =>
  filteredSamples.value.slice(
    (page.value - 1) * pageSize,
    page.value * pageSize,
  ),
);
const sampleOptions = computed(() =>
  pageSamples.value.map(({ id, name }) => ({
    key: id,
    label: name,
    title: name,
  })),
);
const activeSample = computed(
  () =>
    pageSamples.value.find(({ id }) => id === selectedSample.value[0]) ??
    pageSamples.value[0],
);
const annotationSampleOptions = computed(() => [
  { value: "", label: t("platformDatasets.allSamples") },
  ...[
    ...new Set(snapshot.value?.annotations.map(({ sampleId }) => sampleId)),
  ].map((id) => ({ value: id, label: sampleNames.value.get(id) ?? id })),
]);
const annotationSourceOptions = computed(() => [
  { value: "", label: t("platformDatasets.allSources") },
  ...[...new Set(snapshot.value?.annotations.map(({ source }) => source))].map(
    (source) => ({
      value: source,
      label: t(`platformDatasets.annotationSources.${source}`),
    }),
  ),
]);
const annotations = computed(
  () =>
    snapshot.value?.annotations.filter(
      (item) =>
        (!annotationSample.value || item.sampleId === annotationSample.value) &&
        (!annotationSource.value || item.source === annotationSource.value),
    ) ?? [],
);
watch([keyword, versionId], () => {
  page.value = 1;
});
watch(
  pageSamples,
  (samples) => {
    selectedSample.value = samples[0] ? [samples[0].id] : [];
  },
  { immediate: true },
);
watch(versionId, () => {
  annotationSample.value = "";
  annotationSource.value = "";
});
watch(() => route.params.id, load, { immediate: true });

/** 切换数据集时回到概览并重新装载当前记录。 */
async function load(): Promise<void> {
  const id = route.params.id;
  loading.value = true;
  error.value = "";
  catalog.value = undefined;
  tab.value = "overview";
  versionId.value = "current";
  keyword.value = "";
  try {
    const result = await loadPlatformCatalog();
    if (route.params.id !== id) return;
    catalog.value = result;
    if (!dataset.value) error.value = t("platformDatasets.missingDataset");
  } catch {
    if (route.params.id === id) error.value = t("platformDatasets.loadFailed");
  } finally {
    if (route.params.id === id) loading.value = false;
  }
}

/** 标题同时包含样本、标注来源和已发布版本。 */
function annotationTitle(record: PublishedAnnotation): string {
  return `${sampleNames.value.get(record.sampleId) ?? record.sampleId} · ${t(`platformDatasets.annotationSources.${record.source}`)} · ${record.version}`;
}

/** 展开时原样展示结构化标注内容。 */
function printResult(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? "—";
}

/** 同一行说明版本及产生版本的业务事件。 */
function versionTitle(item: CatalogVersion): string {
  return `${item.id} · ${t(`platformDatasets.reasons.${item.reason}`)}`;
}

/** 通过时间、来源和数量快速定位版本。 */
function versionDescription(item: CatalogVersion): string {
  return [
    formatDateTime(item.createdAt),
    item.source,
    t("platformDatasets.versionSamples", { count: item.samples.length }),
    t("platformDatasets.versionAnnotations", {
      count: item.annotations.length,
    }),
  ].join(" · ");
}

/** 打开选中的历史快照。 */
function openVersion(id: string): void {
  versionId.value = id;
  tab.value = "overview";
}

/** 打包完整版本原文件；任一文件读取失败时提示用户。 */
async function handleOriginalDownload(): Promise<void> {
  if (
    !catalog.value ||
    !dataset.value ||
    downloading.value ||
    unavailableCount.value ||
    !availableFiles.value.length
  )
    return;
  const name = `${dataset.value.name}-${activeVersion.value?.id ?? "current"}.zip`;
  downloading.value = true;
  try {
    saveDownload(
      await packOriginalFiles(catalog.value, availableFiles.value),
      name,
    );
  } catch {
    void message.error(t("platformDatasets.downloadFailed"));
  } finally {
    downloading.value = false;
  }
}

/** 标注导出与样本素材分开，包含数据集身份及选中的版本。 */
function handleAnnotationDownload(): void {
  if (!dataset.value || !snapshot.value?.annotations.length) return;
  const version = activeVersion.value?.id ?? null;
  const payload = {
    datasetId: dataset.value.id,
    version,
    annotations: snapshot.value.annotations,
  };
  saveDownload(
    new Blob([printResult(payload)], { type: "application/json" }),
    `${dataset.value.name}-${version ?? "current"}-annotations.json`,
  );
}
</script>

<style scoped>
.platform-dataset-detail {
  height: 100%;
  background: var(--dm-bg-container);
}
.platform-dataset-detail > :deep(.ant-card-head) {
  min-height: 0;
  padding: 0 20px;
  border-bottom: 0;
}
.platform-dataset-detail :deep(.ant-card-head-title) {
  padding: 20px 0 16px;
  white-space: normal;
}
.platform-dataset-detail > :deep(.ant-card-body) {
  padding: 0 20px 20px;
}
.platform-dataset-detail:not(:has(> .ant-card-head)) > :deep(.ant-card-body) {
  padding-top: 20px;
}
.pdd-header,
.pdd-identity,
.pdd-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}
.pdd-identity {
  justify-content: flex-start;
  min-width: 0;
}
.pdd-title {
  margin: 0;
  color: var(--dm-text);
  overflow-wrap: anywhere;
}
/* 数据说明与可追溯的基础字段分区，窄屏按阅读顺序堆叠。 */
.pdd-overview {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
  gap: 24px;
}
.pdd-description {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.pdd-overview-meta {
  padding-inline-start: 24px;
  border-inline-start: 1px solid var(--dm-border-2);
  overflow-wrap: anywhere;
}
.pdd-muted {
  color: var(--dm-text-3);
}
.pdd-version-select {
  min-width: 112px;
}
.pdd-warning {
  margin: 12px 0;
}
.pdd-toolbar {
  margin-bottom: 12px;
  justify-content: flex-start;
}
.pdd-toolbar--samples {
  justify-content: space-between;
}
.pdd-sample-search {
  width: min(100%, 240px);
}
.pdd-toolbar .ant-select {
  width: min(100%, 260px);
}
.pdd-samples {
  display: grid;
  grid-template-columns: minmax(180px, 260px) minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}
.pdd-sample-list {
  min-width: 0;
}
.pdd-sample-list :deep(.ant-menu) {
  border-inline-end: 0;
}
.pdd-sample-list :deep(.ant-pagination) {
  padding: 8px 0;
}
.pdd-json {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 420px;
  margin: 0;
}
@media (max-width: 740px) {
  .pdd-overview-meta {
    padding-inline-start: 0;
    border-inline-start: 0;
  }
  .pdd-overview,
  .pdd-samples {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
