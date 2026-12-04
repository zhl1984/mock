<script setup lang="ts">
import DatasetSearchSettings from "../components/DatasetSearchSettings.vue";
import UnifiedDatasetSettings from "../components/UnifiedDatasetSettings.vue";
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";

import { getDatasetSamplesApi, type DatasetSample } from "@/api/dataset";
import {
  EMBODIED_VIDEO_DATASET_ID,
  EMBODIED_VIDEO_FRAME_COUNT,
  FRAME_VECTOR_MOCK_DURATION,
  getEmbodiedVideoSettings,
  getVideoFramePage,
  saveEmbodiedVideoSettings,
} from "@/api/embodied-video-dataset";
import { getScenarioDesignListApi } from "@/api/scenario-design";
import {
  updateLlmDemoScenes,
  updateReferenceSettings,
} from "@/api/dataset-catalog";
import { updateUnifiedImportSettings } from "@/api/dataset-import-design";
import { getSearchScenes, updateDataset } from "@/api/semantic-search";
import { datasetSearchTransport } from "@/api/semantic-search/remote";
import {
  LLM_DEMO_DATASET_ID,
  LLM_VIDEO_DEMO_DATASET_ID,
} from "@/api/llm-image-project/demo-dataset";
import { MULTI_SOURCE_DEMO_DATASET_ID } from "@/api/multi-source-demo-dataset";
import { TABLE_PAGE_SIZE, TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";
import { useDatasetStore } from "@/stores/dataset";
import { useSemanticSearchStore } from "@/stores/semantic-search";
import { formatDateTime } from "@/utils/format";
import {
  formatDatasetType,
  isImageDatasetType,
} from "@/views/dataset-management/utils";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import SearchImageDetail from "@/views/semantic-search/components/SearchImageDetail.vue";
import type { LlmPublishedResult } from "@/api/llm-image-project/types";
import DatasetAnnotationResults from "./components/DatasetAnnotationResults.vue";
import DatasetResultOverlay from "./components/DatasetResultOverlay.vue";
import DatasetImageInformation from "./components/DatasetImageInformation.vue";
import DatasetSampleCard from "./components/DatasetSampleCard.vue";
import DatasetVideoPlayer from "./components/DatasetVideoPlayer.vue";
import DatasetAnnotationActions from "./components/DatasetAnnotationActions.vue";
import { resolveSampleImageUrl } from "./utils";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const datasetStore = useDatasetStore();
const searchStore = useSemanticSearchStore();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const associatedScenes = shallowRef<
  Awaited<ReturnType<typeof getSearchScenes>>
>([]);
const sceneOptions = computed(() =>
  associatedScenes.value.map(({ id, name }) => ({ value: id, label: name })),
);
const savingScenes = ref(false);
const scenesReady = ref(false);

/** 路由参数中的数据集 ID；非法时返回 null，由页面展示失败态。 */
const datasetId = computed<number | null>(() => {
  const parsed = Number(route.params.id);
  // 只有正整数才是有效的主键，其余（空值、小数、负数、非数字）一律视为非法地址。
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});
const isFramePage = computed(() => route.name === "dataset-video-frames");
const videoId = computed(() => Number(route.params.videoId));

const detail = computed(() => {
  if (datasetId.value === null) return null;
  return (
    datasetStore.datasets.find((item) => item.id === datasetId.value) ?? null
  );
});
const isVideoDemo = computed(
  () =>
    detail.value?.id === EMBODIED_VIDEO_DATASET_ID &&
    detail.value.dataSource !== "search",
);
const videoSettings =
  shallowRef<Awaited<ReturnType<typeof getEmbodiedVideoSettings>>>(null);
const videoSettingsReady = ref(false);
const vectorSaving = ref(false);
const vectorNow = ref(Date.now());
let vectorTimer: ReturnType<typeof setInterval> | undefined;
const frameProgress = computed(() => {
  const started = videoSettings.value?.vectorStartedAt;
  const elapsed =
    started === undefined ? 0 : Math.max(0, vectorNow.value - started);
  const total = EMBODIED_VIDEO_FRAME_COUNT;
  const completed = Math.min(
    total,
    Math.floor((total * elapsed) / FRAME_VECTOR_MOCK_DURATION),
  );
  const running = started !== undefined && completed < total;
  return {
    total,
    completed,
    running,
    disabled:
      !videoSettingsReady.value ||
      vectorSaving.value ||
      running ||
      completed >= total,
  };
});

/** 恢复已提交的模拟任务；完成或离开后停止更新进度。 */
function refreshVectorProgress(): void {
  clearInterval(vectorTimer);
  vectorNow.value = Date.now();
  if (frameProgress.value.running) {
    vectorTimer = setInterval(() => {
      vectorNow.value = Date.now();
      if (!frameProgress.value.running) clearInterval(vectorTimer);
    }, 100);
  }
}

/** 仅对当前示例已抽取的帧启动模拟任务。 */
async function generateDemoFrameVectors(): Promise<void> {
  if (!isVideoDemo.value || frameProgress.value.disabled) return;
  vectorSaving.value = true;
  const id = datasetId.value;
  try {
    const saved = await saveEmbodiedVideoSettings({
      vectorStartedAt: Date.now(),
    });
    if (datasetId.value === id && !isFramePage.value && !pageDisposed) {
      videoSettings.value = saved;
      refreshVectorProgress();
    }
  } catch {
    message.error(t("semanticSearch.failed"));
  } finally {
    vectorSaving.value = false;
  }
}

// 设计来源只回显其元数据，不向生产样本接口请求本地设计ID。
const importDesign = computed(() =>
  datasetStore.importDesignRecords.find(
    (record) => record.dataset.id === datasetId.value,
  ),
);
/** 只在原数据确有设置入口时显示检索信息组，不给普通数据集新增无效控件。 */
const referenceCopy = computed(() =>
  datasetStore.referenceCopies?.find(
    (copy) => copy.dataset.id === datasetId.value,
  ),
);
const hasSearchSettings = computed(() =>
  Boolean(
    detail.value?.dataSource === "search" ||
      referenceCopy.value?.search ||
      referenceCopy.value?.importDesign ||
      (!detail.value?.sourceDatasetId &&
        datasetId.value !== LLM_DEMO_DATASET_ID &&
        datasetId.value !== LLM_VIDEO_DEMO_DATASET_ID &&
        datasetId.value !== MULTI_SOURCE_DEMO_DATASET_ID &&
        (importDesign.value || (datasetId.value && datasetId.value >= 910001))),
  ),
);
const annotationAvailable = computed(
  () =>
    isVideoDemo.value ||
    (detail.value != null && isImageDatasetType(detail.value.dataType)),
);
const hasProcessing = computed(
  () => hasSearchSettings.value || annotationAvailable.value,
);
const sceneSource = computed(() => {
  const search = searchStore.datasets.find(
    (item) => item.id === datasetId.value,
  );
  if (detail.value?.dataSource === "search")
    return {
      kind: "search",
      sceneIds: search?.sceneIds ?? detail.value.sceneIds ?? [],
    } as const;
  if (isVideoDemo.value) {
    const matches = associatedScenes.value.filter(
      ({ name }) => name === "具身智能",
    );
    return {
      kind: "video-demo",
      sceneIds:
        videoSettings.value?.sceneIds ??
        (matches.length === 1 ? [matches[0]!.id] : []),
    } as const;
  }
  if (detail.value?.id === LLM_DEMO_DATASET_ID)
    return { kind: "demo", sceneIds: detail.value.sceneIds ?? [] } as const;
  const copy = referenceCopy.value?.search ?? referenceCopy.value?.importDesign;
  if (copy) return { kind: "copy", sceneIds: copy.sceneIds } as const;
  if (importDesign.value)
    return { kind: "import", sceneIds: importDesign.value.sceneIds } as const;
  if (!hasSearchSettings.value) return undefined;
  return search && ({ kind: "search", sceneIds: search.sceneIds } as const);
});
const sceneSelectId = computed(() =>
  sceneSource.value?.kind === "demo"
    ? "demo-dataset-scenes"
    : `dataset-scenes-${datasetId.value}`,
);

/** 关联场景随原有记录保存，引用副本不修改原数据集。 */
async function handleScenesChange(value: unknown): Promise<void> {
  const id = datasetId.value;
  const source = sceneSource.value;
  if (
    !id ||
    !source ||
    savingScenes.value ||
    !scenesReady.value ||
    !Array.isArray(value) ||
    !value.every(
      (item): item is number =>
        typeof item === "number" && Number.isSafeInteger(item) && item > 0,
    )
  )
    return;
  savingScenes.value = true;
  try {
    switch (source.kind) {
      case "video-demo": {
        const saved = await saveEmbodiedVideoSettings({ sceneIds: value });
        if (datasetId.value === id && !isFramePage.value && !pageDisposed)
          videoSettings.value = saved;
        break;
      }
      case "demo":
        await updateLlmDemoScenes(value);
        await datasetStore.refreshCatalog();
        break;
      case "copy":
        await updateReferenceSettings(id, { sceneIds: value });
        await datasetStore.refreshCatalog();
        break;
      case "import":
        await updateUnifiedImportSettings(id, { sceneIds: value });
        await datasetStore.refreshImportDesignRecords();
        break;
      case "search":
        if (detail.value?.dataSource === "search") {
          await updateDataset(id, { sceneIds: value }, datasetSearchTransport);
          await searchStore.refresh(datasetSearchTransport);
        } else {
          await updateDataset(id, { sceneIds: value });
          await searchStore.refresh();
        }
    }
  } catch {
    message.error(t("semanticSearch.failed"));
  } finally {
    savingScenes.value = false;
  }
}
const samples = ref<DatasetSample[]>([]);
const samplePage = ref(0);
const samplePageSize = ref(TABLE_PAGE_SIZE);
const sampleTotal = ref(0);
const samplesLoading = ref(false);
const loadFailed = ref(false);
const previewSampleId = ref<string>();
const unavailableSampleIds = ref<number[]>([]);
const previewSample = computed(() =>
  samples.value.find((sample) => String(sample.id) === previewSampleId.value),
);
const videoPreview = computed(() => Boolean(previewSample.value?.videoUrl));
const videoDimensions = shallowRef<{ width: number; height: number }>();
watch(
  previewSampleId,
  () => {
    videoDimensions.value = undefined;
  },
  { flush: "sync" },
);
/** 视频与图片各自在当前页同类样本中切换；视频没有封面也可以预览。 */
const previewImages = computed(() =>
  samples.value.flatMap((sample, index) => {
    const url = unavailableSampleIds.value.includes(sample.id)
      ? ""
      : resolveSampleImageUrl(sample.imagePath);
    const playable = videoPreview.value
      ? Boolean(sample.videoUrl)
      : !sample.videoUrl && Boolean(url);
    return playable
      ? [
          {
            id: String(sample.id),
            name:
              sample.name?.trim() ||
              t("datasetManagement.detail.sampleNo", {
                no: getSampleNo(index),
              }),
            url: url || "",
            width: sample.width ?? undefined,
            height: sample.height ?? undefined,
          },
        ]
      : [];
  }),
);
const selectedResult = shallowRef<LlmPublishedResult | null>(null);
/** 画布仅接受当前数据集、当前样本的单一正式版本，切换时立即屏蔽旧值。 */
const previewResult = computed(() => {
  const result = selectedResult.value;
  return result?.datasetId === datasetId.value &&
    result?.sampleId === previewSampleId.value
    ? result
    : null;
});
/** 结果侧栏明确发出当前选择；空分组和加载期间同步清除叠加。 */
function handleResultSelect(result: LlmPublishedResult | null): void {
  selectedResult.value = result;
}
const previewIds = computed(() => previewImages.value.map((image) => image.id));

/** 递增的请求标识，用于丢弃快速翻页时后到的过期响应。 */
let sampleRequestId = 0;
let pageDisposed = false;
let metadataRefreshPending = false;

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
    {
      key: "dataType",
      label: t("datasetManagement.detail.dataType"),
      value: formatDatasetType(dataset?.dataType),
    },
    ...(sceneSource.value
      ? [{ key: "scenes", label: t("semanticSearch.scenes"), value: "" }]
      : []),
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
      value: formatDateTime(
        (isVideoDemo.value ? videoSettings.value?.updatedAt : undefined) ??
          dataset?.updatedAt,
      ),
    },
  ];
});

/** 加载基本信息；数据集不在 Store 集合中时保留占位，不视为整体失败。 */
async function loadBasicInfo(): Promise<void> {
  if (isFramePage.value) return;
  const requestedPath = route.fullPath;
  try {
    await datasetStore.initialize();
    route.meta.title =
      detail.value?.name ?? t("navigation.pages.datasetDetail");
  } catch {
    // 基本信息失败不影响样本图库，保持占位展示即可。
    route.meta.title = t("navigation.pages.datasetDetail");
  }
  if (pageDisposed || route.fullPath !== requestedPath) return;
  // 即使用户已清空关联，仍加载场景列表，保留重新选择的入口。
  if (hasSearchSettings.value || sceneSource.value) {
    scenesReady.value = false;
    try {
      const list = await (isVideoDemo.value
        ? getScenarioDesignListApi()
        : getSearchScenes());
      if (pageDisposed || route.fullPath !== requestedPath) return;
      associatedScenes.value = list;
      scenesReady.value = true;
    } catch {
      message.error(t("semanticSearch.loadFailed"));
    }
  }
}

/** 模拟任务设置独立加载，场景列表异常不阻塞数据处理。 */
async function loadVideoSettings(): Promise<void> {
  const path = route.fullPath;
  try {
    const saved = await getEmbodiedVideoSettings();
    if (pageDisposed || route.fullPath !== path || !isVideoDemo.value) return;
    videoSettings.value = saved;
    videoSettingsReady.value = true;
    refreshVectorProgress();
  } catch {
    if (!pageDisposed && route.fullPath === path)
      message.error(t("semanticSearch.loadFailed"));
  }
}
watch(
  [isVideoDemo, isFramePage],
  ([demo, frames]) => {
    clearInterval(vectorTimer);
    videoSettingsReady.value = false;
    videoSettings.value = null;
    if (demo && !frames) void loadVideoSettings();
  },
  { immediate: true },
);

/** 请求指定页并替换图库；metadataOnly保留预览，过期响应不得覆盖当前数据集。 */
async function loadSamples(page: number, metadataOnly = false): Promise<void> {
  const id = datasetId.value;
  if (id === null || (samplesLoading.value && !metadataOnly)) return;

  // 向量状态轮询只刷新当前页元信息，保留正在查看的图片；翻页仍关闭。
  if (!metadataOnly) {
    handlePreviewClose();
    unavailableSampleIds.value = [];
  }
  const requestId = ++sampleRequestId;
  samplesLoading.value = true;
  try {
    const result = isFramePage.value
      ? getVideoFramePage(id, videoId.value, page, samplePageSize.value)
      : importDesign.value
        ? { list: [], total: 0, page, pageSize: samplePageSize.value }
        : await getDatasetSamplesApi({
            datasetId: id,
            ...(detail.value?.dataSource === "search" && {
              dataSource: "search",
            }),
            page,
            pageSize: samplePageSize.value,
          });
    // 切换数据集时丢弃过期响应，避免旧数据覆盖当前图库。
    if (requestId !== sampleRequestId) return;
    if (!result) {
      loadFailed.value = true;
      return;
    }
    samples.value = result.list;
    samplePage.value = page;
    sampleTotal.value = result.total;
  } catch {
    if (requestId !== sampleRequestId) return;
    // 元数据重读失败保留当前图片，向量状态退为未知；翻页失败仍清空旧页。
    samples.value = metadataOnly
      ? samples.value.map((sample) => ({ ...sample, vectorState: null }))
      : [];
  } finally {
    if (requestId === sampleRequestId) {
      samplesLoading.value = false;
      // 等翻页完成后重读新页，不能让旧页元信息请求覆盖正在进行的导航。
      if (metadataRefreshPending) {
        metadataRefreshPending = false;
        void loadSamples(samplePage.value, true);
      }
    }
  }
}

/** 真实向量任务推进后重读当前页状态，避免弹窗停留在旧的未生成状态。 */
watch(
  () => {
    const dataset = searchStore.datasets.find(
      (item) => item.id === datasetId.value,
    );
    return dataset
      ? JSON.stringify([dataset.vectorState, dataset.vectorIds, dataset.errors])
      : "";
  },
  () => {
    if (isFramePage.value || !samples.value.length || importDesign.value)
      return;
    if (samplesLoading.value) metadataRefreshPending = true;
    else void loadSamples(samplePage.value, true);
  },
);

/** 首次进入及切换数据集时加载页面数据。 */
async function loadPage(): Promise<void> {
  handlePreviewClose();
  loadFailed.value = datasetId.value === null;
  if (loadFailed.value) return;

  // 使上一数据集的请求失效，并允许新数据集立即请求。
  sampleRequestId += 1;
  metadataRefreshPending = false;
  samplesLoading.value = false;
  samplePage.value = 1;
  samples.value = [];
  sampleTotal.value = 0;

  await Promise.allSettled([
    isFramePage.value ? datasetStore.initialize() : loadBasicInfo(),
    loadSamples(1),
  ]);
}

/** 同 ID 的样例先出现时，演示目录返回后重新按真实来源加载图库。 */
watch(
  () => detail.value?.dataSource,
  (source, previous) => {
    if (source === "search" && previous !== source) void loadPage();
  },
);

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

/** 视频或有效图片打开共用详情层，导航范围限制为当前已加载页。 */
function handleSampleClick(sample: DatasetSample): void {
  if (sample.videoUrl || resolveSampleImageUrl(sample.imagePath))
    previewSampleId.value = String(sample.id);
}

/** 元数据就绪后回显视频自身的实际分辨率。 */
function handleVideoDimensions(value: { width: number; height: number }): void {
  videoDimensions.value = value;
}

/** 帧数入口独立于视频预览，按原视频 ID 打开第三级页面。 */
function handleFrameOpen(sample: DatasetSample): void {
  void router.push({
    name: "dataset-video-frames",
    params: { id: datasetId.value!, videoId: sample.id },
  });
}
/** 关闭只清理当前预览身份，保留分页和样本列表。 */
function handlePreviewClose(): void {
  previewSampleId.value = undefined;
  selectedResult.value = null;
}
/** 缩略图及前后导航只选择当前页真实存在的图片。 */
function handlePreviewMove(id: string): void {
  if (previewImages.value.some((image) => image.id === id))
    previewSampleId.value = id;
}

/** 只排除确认失败的导航项，不从数据集或当前页中删除坏图样本。 */
function handleSampleUnavailable(id: number): void {
  unavailableSampleIds.value = [
    ...new Set([...unavailableSampleIds.value, id]),
  ];
}

/** 返回数据集列表页。 */
function handleBack(): void {
  void router.push({ name: "dataset-management" });
}

/** 更新复用页面的导航层级，在主布局重置默认路径后登记。 */
function updateBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/dataset-management",
      title: t("navigation.menus.datasetManagement"),
    },
    {
      path: isFramePage.value
        ? `/dataset-management/${datasetId.value}`
        : route.fullPath,
      title: t("navigation.pages.datasetDetail"),
    },
    ...(isFramePage.value
      ? [
          {
            path: route.fullPath,
            title: t("navigation.pages.datasetVideoFrames"),
          },
        ]
      : []),
  ]);
}

watch(() => route.fullPath, updateBreadcrumb, {
  immediate: true,
  flush: "post",
});

onMounted(() => {
  void loadPage();
});

onBeforeUnmount(() => {
  pageDisposed = true;
  clearInterval(vectorTimer);
  sampleRequestId += 1;
  // 离开详情页时清理共享路由元数据，避免动态标题污染后续页面。
  route.meta.title = undefined;
});

watch([datasetId, () => route.params.videoId, isFramePage], () => {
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
      <a-card v-if="!isFramePage" :bordered="false" class="dataset-detail-card">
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
            'dd-information-groups--with-settings': hasProcessing,
          }"
        >
          <section :aria-label="t('datasetManagement.detail.basicInfo')">
            <h2
              class="font-md font-bold m-0"
              :class="sceneSource ? 'm-b-8' : 'm-b-16'"
            >
              {{ t("datasetManagement.detail.basicInfo") }}
            </h2>
            <div
              class="dd-basic-grid"
              :class="{ 'dd-basic-grid--with-scenes': sceneSource }"
            >
              <div
                v-for="item in basicItems"
                :key="item.key"
                class="dd-basic-item"
              >
                <template v-if="item.key === 'scenes' && sceneSource">
                  <label
                    :for="sceneSelectId"
                    class="dd-basic-label font-base"
                    >{{ item.label }}</label
                  >
                  <a-select
                    :id="sceneSelectId"
                    class="dd-scene-select"
                    :value="sceneSource.sceneIds"
                    mode="multiple"
                    allow-clear
                    max-tag-count="responsive"
                    :options="sceneOptions"
                    :disabled="!scenesReady || savingScenes"
                    :placeholder="t('semanticSearch.selectScene')"
                    @change="handleScenesChange"
                  />
                </template>
                <template v-else>
                  <span class="dd-basic-label font-base">{{ item.label }}</span>
                  <span class="dd-basic-value font-base">{{ item.value }}</span>
                </template>
              </div>
            </div>
          </section>
          <section
            v-if="hasProcessing"
            :aria-label="t('datasetImport.retrievalSettings')"
          >
            <h2 class="font-md font-bold m-0 m-b-16">
              {{ t("datasetImport.retrievalSettings") }}
            </h2>
            <DatasetSearchSettings
              v-if="isVideoDemo && datasetId"
              :dataset-id="datasetId"
              :frame-progress="frameProgress"
              embedded
              @generate-frames="generateDemoFrameVectors"
            />
            <DatasetSearchSettings
              v-else-if="referenceCopy?.search && datasetId"
              :dataset-id="datasetId"
              :snapshot="referenceCopy.search"
              embedded
            />
            <UnifiedDatasetSettings
              v-else-if="referenceCopy?.importDesign"
              :record="referenceCopy.importDesign"
              reference
              embedded
            />
            <UnifiedDatasetSettings
              v-else-if="importDesign"
              :record="importDesign"
              embedded
            />
            <DatasetSearchSettings
              v-else-if="hasSearchSettings && datasetId"
              :dataset-id="datasetId"
              :demo-server="detail?.dataSource === 'search'"
              embedded
            />
            <DatasetAnnotationActions
              v-if="annotationAvailable && datasetId"
              :key="datasetId"
              :dataset-id="datasetId"
              :total="
                isVideoDemo
                  ? EMBODIED_VIDEO_FRAME_COUNT
                  : (detail?.itemCount ?? 0)
              "
              :frame-demo="isVideoDemo"
              :class="{ 'm-t-12': hasSearchSettings }"
            />
          </section>
        </div>
      </a-card>

      <a-card
        :bordered="false"
        class="dataset-detail-samples"
        :class="{ 'm-t-16': !isFramePage }"
      >
        <div class="dd-samples-scroll pd-20">
          <a-spin :spinning="samplesLoading">
            <div v-if="samples.length > 0" class="dd-sample-grid">
              <DatasetSampleCard
                v-for="(sample, index) in samples"
                :key="sample.id"
                :sample="sample"
                :no="getSampleNo(index)"
                @open="handleSampleClick"
                @frames="handleFrameOpen"
                @unavailable="handleSampleUnavailable"
              />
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

      <SearchImageDetail
        :sample-id="previewSampleId"
        :detail-title="
          videoPreview ? t('datasetManagement.detail.videoPreview') : undefined
        "
        :close-label="
          videoPreview ? t('datasetManagement.detail.videoClose') : undefined
        "
        :ids="previewIds"
        :images="previewImages"
        :external-overlay-key="previewResult?.id"
        :external-overlay-available="
          Boolean(previewResult?.result.objects.length)
        "
        @close="handlePreviewClose"
        @move="handlePreviewMove"
      >
        <template v-if="previewSample?.videoUrl" #media>
          <DatasetVideoPlayer
            :key="previewSample.id"
            :src="previewSample.videoUrl"
            @dimensions="handleVideoDimensions"
          />
        </template>
        <template #overlay="{ visible, selectedObject, selectObject }">
          <DatasetResultOverlay
            v-if="visible && previewResult"
            :result="previewResult"
            :selected-object="selectedObject"
            @select="selectObject"
          />
        </template>
        <template
          #information="{ width, height, selectedObject, selectObject }"
        >
          <DatasetAnnotationResults
            v-if="previewSample && datasetId"
            :key="datasetId + ':' + previewSample.id"
            :dataset-id="datasetId"
            :sample-id="String(previewSample.id)"
            :hide-empty-groups="videoPreview"
            :selected-object="selectedObject"
            @select="handleResultSelect"
            @select-object="selectObject"
          >
            <template #file-information>
              <DatasetImageInformation
                :sample="previewSample"
                :width="videoDimensions?.width ?? width"
                :height="videoDimensions?.height ?? height"
                :dataset-name="detail?.name"
              />
            </template>
          </DatasetAnnotationResults>
        </template>
      </SearchImageDetail>
    </div>
  </main>
</template>

<style scoped lang="less">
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

/* 与场景检索图标按钮同尺寸，零内边距配合Flex保持图标居中。 */
.dataset-detail-card :deep(.dd-vector-button) {
  display: inline-flex;
  flex: 0 0 32px;
  width: 32px;
  min-width: 32px;
  height: 32px;
  padding: 0;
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

.dd-basic-grid--with-scenes {
  grid-auto-rows: minmax(32px, auto);
  row-gap: 0;
}

.dd-basic-grid--with-scenes .dd-basic-item {
  align-items: center;
}

.dd-scene-select {
  width: 200px;
  min-width: 0;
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
  gap: 16px;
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
