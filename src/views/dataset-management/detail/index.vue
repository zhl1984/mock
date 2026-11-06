<script setup lang="ts">
import DatasetSearchSettings from "../components/DatasetSearchSettings.vue";
import UnifiedDatasetSettings from "../components/UnifiedDatasetSettings.vue";
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { getDatasetSamplesApi, type DatasetSample } from "@/api/dataset";
import { TABLE_PAGE_SIZE, TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";
import { useDatasetStore } from "@/stores/dataset";
import { formatDateTime } from "@/utils/format";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import ImagePreview from "@/components/ImagePreview/index.vue";
import DatasetSampleCard from "./components/DatasetSampleCard.vue";
import { resolveSampleImageUrl } from "./utils";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const datasetStore = useDatasetStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由参数中的数据集 ID；非法时返回 null，由页面展示失败态。 */
const datasetId = computed<number | null>(() => {
  const parsed = Number(route.params.id);
  // 只有正整数才是有效的主键，其余（空值、小数、负数、非数字）一律视为非法地址。
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

const detail = computed(() => {
  if (datasetId.value === null) return null;
  return (
    datasetStore.datasets.find((item) => item.id === datasetId.value) ?? null
  );
});

// 设计来源只回显其元数据，不向生产样本接口请求本地设计ID。
const importDesign = computed(() =>
  datasetStore.importDesignRecords.find(
    (record) => record.dataset.id === datasetId.value,
  ),
);
/** 只在原数据确有设置入口时显示检索信息组，不给普通数据集新增无效控件。 */
const hasSearchSettings = computed(() =>
  Boolean(importDesign.value || (datasetId.value && datasetId.value >= 910001)),
);
const samples = ref<DatasetSample[]>([]);
const samplePage = ref(0);
const samplePageSize = ref(TABLE_PAGE_SIZE);
const sampleTotal = ref(0);
const samplesLoading = ref(false);
const loadFailed = ref(false);
const previewOpen = ref(false);
const previewImageUrl = ref("");
const previewDialogWidth = ref(0);

/** 递增的请求标识，用于丢弃快速翻页时后到的过期响应。 */
let sampleRequestId = 0;

/** 状态标签文案，兼容空值状态。 */
const statusText = computed(() => {
  const status = detail.value?.status;
  if (status === "SUCCESS") return t("datasetManagement.status.success");
  if (status === "FAILED") return t("datasetManagement.status.failed");
  return t("datasetManagement.status.unknown");
});

/** 状态标签颜色，与列表页状态语义保持一致。 */
const statusColor = computed(() => {
  const status = detail.value?.status;
  if (status === "SUCCESS") return "success";
  if (status === "FAILED") return "error";
  return "default";
});

/** 基本信息字段集合，空值统一展示占位符而不是空白。 */
const basicItems = computed(() => {
  const dataset = detail.value;
  const extra = importDesign.value;
  return [
    ...(extra
      ? [
          {
            key: "format",
            label: t("datasetImport.format"),
            value: t(`datasetImport.formats.${extra.format}`),
          },
          {
            key: "source",
            label: t("datasetImport.source"),
            value: t(
              extra.source === "browser"
                ? "semanticSearch.browserSource"
                : "semanticSearch.storageSource",
            ),
          },
          {
            key: "sourceName",
            label: t("datasetImport.sourceFile"),
            value: extra.sourceName,
          },
          {
            key: "failed",
            label: t("datasetImport.failedCount"),
            value: String(extra.failed),
          },
        ]
      : []),
    {
      key: "dataType",
      label: t("datasetManagement.detail.dataType"),
      value: dataset?.dataType || "--",
    },
    {
      key: "description",
      label: t("datasetManagement.detail.description"),
      value: dataset?.description?.trim() || "--",
    },
    {
      key: "projectReferenceCount",
      label: t("datasetManagement.detail.projectReference"),
      value:
        dataset === null || dataset === undefined
          ? "--"
          : t("datasetManagement.projectReferenceCount", {
              count: dataset.projectReferenceCount,
            }),
    },
    {
      key: "itemCount",
      label: t("datasetManagement.detail.itemCount"),
      value:
        dataset === null || dataset === undefined
          ? "--"
          : t("datasetManagement.detail.itemCountValue", {
              count: dataset.itemCount,
            }),
    },
    {
      key: "createdAt",
      label: t("datasetManagement.detail.createdAt"),
      value: formatDateTime(dataset?.createdAt),
    },
    {
      key: "updatedAt",
      label: t("datasetManagement.detail.updatedAt"),
      value: formatDateTime(dataset?.updatedAt),
    },
  ];
});

/** 加载基本信息；数据集不在 Store 集合中时保留占位，不视为整体失败。 */
async function loadBasicInfo(): Promise<void> {
  try {
    await datasetStore.initialize();
    route.meta.title =
      detail.value?.name ?? t("navigation.pages.datasetDetail");
  } catch {
    // 基本信息失败不影响样本图库，保持占位展示即可。
    route.meta.title = t("navigation.pages.datasetDetail");
  }
}

/** 请求指定页并替换图库，过期响应不得覆盖当前数据集。 */
async function loadSamples(page: number): Promise<void> {
  const id = datasetId.value;
  if (id === null || samplesLoading.value) return;

  const requestId = ++sampleRequestId;
  samplesLoading.value = true;
  try {
    const result = importDesign.value
      ? { list: [], total: 0, page, pageSize: samplePageSize.value }
      : await getDatasetSamplesApi({
          datasetId: id,
          page,
          pageSize: samplePageSize.value,
        });
    // 切换数据集时丢弃过期响应，避免旧数据覆盖当前图库。
    if (requestId !== sampleRequestId) return;
    samples.value = result.list;
    samplePage.value = page;
    sampleTotal.value = result.total;
  } catch {
    if (requestId !== sampleRequestId) return;
    // 翻页失败不保留上一页图片，保留总数以允许重试。
    samples.value = [];
  } finally {
    if (requestId === sampleRequestId) {
      samplesLoading.value = false;
    }
  }
}

/** 首次进入及切换数据集时加载页面数据。 */
async function loadPage(): Promise<void> {
  loadFailed.value = datasetId.value === null;
  if (loadFailed.value) return;

  // 使上一数据集的请求失效，并允许新数据集立即请求。
  sampleRequestId += 1;
  samplesLoading.value = false;
  samplePage.value = 1;
  samples.value = [];
  sampleTotal.value = 0;

  await Promise.allSettled([loadBasicInfo(), loadSamples(1)]);
}

/** 分页控件使用接口分页，不累计前一页的样本。 */
function handleSamplePageChange(page: number, pageSize: number): void {
  const nextPage = pageSize === samplePageSize.value ? page : 1;
  samplePageSize.value = pageSize;
  void loadSamples(nextPage);
}

/** 与公共表格保持一致的分页范围和总数文案。 */
function formatSampleTotal(total: number, range: [number, number]): string {
  return t("ruleCenter.pagination", { start: range[0], end: range[1], total });
}

/** 页内索引转换为整个数据集中的连续编号。 */
function getSampleNo(index: number): number {
  return (samplePage.value - 1) * samplePageSize.value + index + 1;
}

/** 按视口约 68% 的宽度打开大图预览，并限制弹窗不超出当前视口。 */
function handleSampleClick(sample: DatasetSample): void {
  const url = resolveSampleImageUrl(sample.imagePath);
  // 卡片组件已过滤无效图片，此处继续兜底，避免打开没有内容的弹窗。
  if (!url) return;
  previewDialogWidth.value = Math.min(
    Math.max(Math.round(window.innerWidth * 0.68), 720),
    1200,
    window.innerWidth - 32,
  );
  previewImageUrl.value = url;
  previewOpen.value = true;
}

/** 关闭图片预览并清理当前图片，避免下次打开短暂显示旧内容。 */
function handlePreviewClose(): void {
  previewOpen.value = false;
  previewImageUrl.value = "";
}

/** 返回数据集列表页。 */
function handleBack(): void {
  void router.push({ name: "dataset-management" });
}

onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/dataset-management",
      title: t("navigation.menus.datasetManagement"),
    },
    { path: route.fullPath, title: t("navigation.pages.datasetDetail") },
  ]);
  void loadPage();
});

onBeforeUnmount(() => {
  sampleRequestId += 1;
  // 离开详情页时清理共享路由元数据，避免动态标题污染后续页面。
  route.meta.title = undefined;
});

watch(datasetId, () => {
  void loadPage();
});
</script>

<template>
  <main class="dataset-detail-page">
    <a-result
      v-if="loadFailed"
      status="404"
      :title="t('datasetManagement.detail.loadFailed')"
      ><template #extra
        ><a-button @click="handleBack">{{
          t("datasetManagement.detail.back")
        }}</a-button></template
      ></a-result
    >
    <div v-else class="dd-content">
      <a-card :bordered="false" class="dataset-detail-card">
        <template #title>
          <div class="dataset-detail-head">
            <h1 class="dataset-detail-title font-xxl font-bold">
              {{ detail?.name || "--" }}
            </h1>
            <a-tag :color="statusColor">{{ statusText }}</a-tag>
          </div>
        </template>
        <div
          class="dd-information-groups"
          :class="{
            'dd-information-groups--with-settings': hasSearchSettings,
          }"
        >
          <section :aria-label="t('datasetManagement.detail.basicInfo')">
            <h2 class="font-md font-bold m-0 m-b-16">
              {{ t("datasetManagement.detail.basicInfo") }}
            </h2>
            <div class="dd-basic-grid">
              <div
                v-for="item in basicItems"
                :key="item.key"
                class="dd-basic-item"
              >
                <span class="dd-basic-label font-base">{{ item.label }}</span>
                <span class="dd-basic-value font-base">{{ item.value }}</span>
              </div>
            </div>
          </section>
          <section
            v-if="hasSearchSettings"
            :aria-label="t('datasetImport.retrievalSettings')"
          >
            <h2 class="font-md font-bold m-0 m-b-16">
              {{ t("datasetImport.retrievalSettings") }}
            </h2>
            <UnifiedDatasetSettings
              v-if="importDesign"
              :record="importDesign"
              embedded
            />
            <DatasetSearchSettings
              v-else-if="datasetId"
              :dataset-id="datasetId"
              embedded
            />
          </section>
        </div>
      </a-card>

      <a-card :bordered="false" class="dataset-detail-samples m-t-16">
        <div class="dd-samples-scroll pd-20">
          <a-spin :spinning="samplesLoading">
            <div v-if="samples.length > 0" class="dd-sample-grid">
              <div
                v-for="(sample, index) in samples"
                :key="sample.id"
                class="dd-sample-cell"
              >
                <DatasetSampleCard
                  :sample="sample"
                  :no="getSampleNo(index)"
                  @open="handleSampleClick"
                />
              </div>
            </div>
            <a-empty
              v-else-if="!samplesLoading"
              :description="t('datasetManagement.detail.samplesEmpty')"
            />
          </a-spin>
        </div>
        <div
          v-if="sampleTotal > 0"
          class="dd-pagination flex justify-end pd-x-20 pd-b-20 pd-t-16"
        >
          <a-pagination
            :current="samplePage"
            :page-size="samplePageSize"
            :total="sampleTotal"
            :disabled="samplesLoading"
            :show-size-changer="true"
            :page-size-options="TABLE_PAGE_SIZE_OPTIONS"
            :show-total="formatSampleTotal"
            @change="handleSamplePageChange"
          />
        </div>
      </a-card>

      <ImagePreview
        :open="previewOpen"
        :image-url="previewImageUrl"
        :width="previewDialogWidth"
        @close="handlePreviewClose"
      />
    </div>
  </main>
</template>

<style scoped lang="less">
/* 悬停高亮相对卡片左右各外扩的宽度，网格间距必须大于其两倍。 */
@dd-sample-bleed: 6px;

.dataset-detail-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

/* 内容独立滚动，分页作为背景底部固定操作区，避免覆盖样本。 */
.dd-content {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

/* 长字段与异常信息限制在信息卡片内部，保证图库仍有可用空间。 */
.dd-content > .dataset-detail-card {
  max-height: 45%;
  min-height: 0;
  overflow: auto;
}
/* 图库独占剩余空间并统一裁切四角。 */
.dd-content > .ant-card {
  flex-shrink: 0;
}

.dd-content > .dataset-detail-samples {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.dd-samples-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.dd-pagination {
  flex-shrink: 0;
  background: var(--dm-bg-container);
}

.dataset-detail-card :deep(.ant-card-head) {
  min-height: 0;
  padding: 0 20px;
  border-bottom: 0;
}

.dataset-detail-card :deep(.ant-card-head-title) {
  padding: 20px 0 16px;
}

.dataset-detail-card > :deep(.ant-card-body) {
  padding: 0 20px 20px;
}

.dataset-detail-samples > :deep(.ant-card-body) {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 0;
}

.dataset-detail-head {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}

.dataset-detail-title {
  margin: 0;
  color: var(--dm-text);
}

/* 两组信息共享卡片与内边距，窄屏再改为纵向排列。 */
.dd-information-groups {
  display: grid;
  gap: 24px 32px;
}
.dd-information-groups--with-settings {
  grid-template-columns: minmax(0, 2fr) minmax(504px, 1fr);
}
.dd-information-groups > section {
  min-width: 0;
}
/* 基本信息每行两个字段。 */
.dd-basic-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 12px 48px;
}

.dd-basic-item {
  display: flex;
  align-items: baseline;
  gap: 16px;
  min-width: 0;
}

.dd-basic-label {
  flex: 0 0 auto;
  min-width: 88px;
  color: var(--dm-text-3);
}

.dd-basic-value {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  color: var(--dm-text);
}

/* 桌面固定五列，不按样本数量重排列或拉伸末行。 */
.dd-sample-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  /* 间距需大于高亮出血量的两倍，避免相邻高亮粘连。 */
  gap: 16px;
}

/* 网格项承担悬停底色：左右各外扩 6px，使蓝色底块宽于卡片本身。 */
.dd-sample-cell {
  padding: @dd-sample-bleed @dd-sample-bleed 0;
  border-radius: 6px;
  transition: background-color 0.2s;
}

.dd-sample-cell:hover,
.dd-sample-cell:focus-within {
  background: var(--dm-primary);
}

@media (width <= 1400px) {
  .dd-information-groups--with-settings {
    grid-template-columns: 1fr;
  }
  .dd-sample-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (width <= 992px) {
  .dd-basic-grid {
    grid-template-columns: 1fr;
  }

  .dd-sample-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (width <= 768px) {
  .dd-sample-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
