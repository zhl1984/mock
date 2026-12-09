<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { ThunderboltOutlined, CaretRightOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import type { SelectValue } from "ant-design-vue/es/select";

import {
  DATASET_SAMPLE_DEFAULT_PAGE_SIZE,
  getDatasetDetailApi,
  getDatasetSamplesApi,
  startDatasetMultimodalJobApi,
  startDatasetVectorJobApi,
  updateDatasetScenesApi,
  type DatasetDetail,
  type DatasetScene,
  type DatasetSample,
} from "@/api/dataset";
import { useScenarioStore } from "@/stores/scenario";
import { formatDateTime } from "@/utils/format";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { TABLE_PAGE_SIZE_OPTIONS } from "@/constants/table";
import ImagePreviewOverlay from "@/components/Image/ImagePreviewOverlay.vue";
import DatasetSampleCard from "./components/DatasetSampleCard.vue";
import {
  buildSampleNo,
  getProcessingReasonKey,
  resolveSampleImageUrl,
} from "./utils";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const scenarioStore = useScenarioStore();
const detail = ref<DatasetDetail | null>(null);
const selectedSceneIds = ref<number[]>([]);
const confirmedScenes = ref<DatasetScene[]>([]);
const sceneSaving = ref(false);
let sceneRevision = 0;
let detailRequestId = 0;
let detailRefreshTimer: ReturnType<typeof setTimeout> | undefined;
let pageGeneration = 0;
const processingSubmitting = ref({ vector: false, multimodal: false });
const vectorAction = computed(() => detail.value?.actions?.runVector);
const multimodalAction = computed(() => detail.value?.actions?.runMultimodal);
const vectorTooltip = computed(() =>
  vectorAction.value?.enabled
    ? t("datasetManagement.detail.vector")
    : t(
        `datasetManagement.detail.${getProcessingReasonKey(vectorAction.value?.reason)}`,
      ),
);
const multimodalTooltip = computed(() =>
  multimodalAction.value?.enabled
    ? t("datasetManagement.detail.multimodal")
    : t(
        `datasetManagement.detail.${getProcessingReasonKey(multimodalAction.value?.reason)}`,
      ),
);
const isImage2D = computed(() => detail.value?.dataType === "IMAGE_2D");
const showVector = computed(
  () => isImage2D.value || !!detail.value?.vectorGeneration,
);
const showMultimodal = computed(
  () => isImage2D.value || !!detail.value?.multimodalLabeling,
);
const sceneOptions = computed(() => {
  const options = new Map<number, string>();
  for (const scene of confirmedScenes.value)
    options.set(scene.id, scene.sceneName || String(scene.id));
  for (const scene of scenarioStore.scenarios)
    options.set(scene.id, scene.sceneName);
  return Array.from(options, ([value, label]) => ({ value, label }));
});
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由参数中的数据集 ID；非法时返回 null，由页面展示失败态。 */
const datasetId = computed<number | null>(() => {
  const parsed = Number(route.params.id);
  // 只有正整数才是有效的主键，其余（空值、小数、负数、非数字）一律视为非法地址。
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
});

const samples = ref<DatasetSample[]>([]);
// 分页状态始终与已展示的卡片对应，接口失败时分页组件仍能从当前页发起重试。
const samplePage = ref(1);
const samplePageSize = ref(DATASET_SAMPLE_DEFAULT_PAGE_SIZE);
const sampleTotal = ref(0);
const samplesLoading = ref(false);
const sampleScrollArea = ref<HTMLElement | null>(null);
const loadFailed = ref(false);
const previewOpen = ref(false);
const previewIndex = ref(0);
/** Only the clicked sample supplies preview resources; keep an array for future multi-image samples. */
const previewSample = ref<DatasetSample>();
const previewImages = computed(() => {
  const sample = previewSample.value;
  if (!sample) return [];
  const original = resolveSampleImageUrl(sample.imagePath);
  if (!original) return [];
  return [
    {
      thumbnail: resolveSampleImageUrl(sample.thumbnailPath) || original,
      src: original,
      name: sample.name?.trim() || undefined,
    },
  ];
});
/** 数据集切换或页面卸载后，使用请求标识丢弃过期响应。 */
let sampleRequestId = 0;

/** 状态标签文案，兼容空值状态。 */
const statusText = computed(() => {
  const status = detail.value?.status;
  if (status === "SUCCESS") return t("datasetManagement.status.success");
  if (status === "CANCELLED") return t("datasetManagement.status.cancelled");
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
  return [
    {
      key: "dataType",
      label: t("datasetManagement.detail.dataType"),
      value: dataset?.dataType || DEFAULT_EMPTY_TEXT,
    },
    {
      key: "scenes",
      label: t("datasetManagement.create.fields.scenes"),
      value: "",
    },
    {
      key: "description",
      label: t("datasetManagement.detail.description"),
      value: dataset?.description?.trim() || DEFAULT_EMPTY_TEXT,
    },
    {
      key: "projectReferenceCount",
      label: t("datasetManagement.detail.projectReference"),
      value:
        dataset === null || dataset === undefined
          ? DEFAULT_EMPTY_TEXT
          : t("datasetManagement.projectReferenceCount", {
              count: dataset.projectReferenceCount,
            }),
    },
    {
      key: "itemCount",
      label: t("datasetManagement.detail.itemCount"),
      value:
        dataset === null || dataset === undefined
          ? DEFAULT_EMPTY_TEXT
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

/** 清理详情进度轮询，避免离开页面后继续请求。 */
function clearDetailRefresh(): void {
  if (detailRefreshTimer) clearTimeout(detailRefreshTimer);
  detailRefreshTimer = undefined;
}

/** 读取详情；进行中的处理任务在 30 秒后重新查询。 */
async function loadBasicInfo(): Promise<void> {
  const id = datasetId.value;
  if (id === null) return;
  const requestId = ++detailRequestId;
  clearDetailRefresh();
  try {
    const response = await getDatasetDetailApi(id);
    if (requestId !== detailRequestId) return;
    if (String(response.code) !== "0" || !response.data?.dataset) {
      throw new Error(
        response.message || t("datasetManagement.detail.loadFailed"),
      );
    }
    detail.value = {
      ...response.data.dataset,
      importRecord: response.data.importRecord ?? null,
    };
    // 保存期间保留本地选择，避免旧的轮询响应覆盖正在编辑的场景。
    if (!sceneSaving.value) {
      confirmedScenes.value = Array.isArray(response.data.dataset.scenes)
        ? response.data.dataset.scenes
        : [];
      selectedSceneIds.value = confirmedScenes.value.map((scene) => scene.id);
    }
    route.meta.title =
      detail.value?.name ?? t("navigation.pages.datasetDetail");
    if (
      detail.value?.vectorGeneration?.finished === false ||
      detail.value?.multimodalLabeling?.latestJob?.finished === false
    ) {
      detailRefreshTimer = setTimeout(() => void loadBasicInfo(), 30_000);
    }
  } catch {
    // 旧请求失败不影响当前数据；轮询失败保留上次成功状态。
    if (requestId === detailRequestId && !detail.value) {
      route.meta.title = t("navigation.pages.datasetDetail");
    }
  }
}

/** 串行保存完整选择；较新的修改会在前一次请求结束后继续提交。 */
async function handleSceneChange(value: SelectValue): Promise<void> {
  // 多选模式仅接受数值 ID；空选择作为清空关联提交。
  if (!Array.isArray(value) || !value.every((id) => typeof id === "number"))
    return;
  selectedSceneIds.value = [...value];
  sceneRevision += 1;
  if (sceneSaving.value || datasetId.value === null) return;
  const id = datasetId.value;
  const generation = pageGeneration;
  sceneSaving.value = true;
  try {
    let pending = true;
    while (pending && generation === pageGeneration) {
      const revision = sceneRevision;
      const requestedIds = [...selectedSceneIds.value];
      try {
        const response = await updateDatasetScenesApi(id, requestedIds);
        if (generation !== pageGeneration) return;
        if (
          String(response.code) !== "0" ||
          !Array.isArray(response.data?.scenes)
        ) {
          message.error(
            response.message || t("datasetManagement.detail.scenesSaveFailed"),
          );
          if (revision === sceneRevision)
            selectedSceneIds.value = confirmedScenes.value.map(
              (scene) => scene.id,
            );
        } else {
          // 在途详情可能早于保存完成，不能覆盖已确认的关联。
          detailRequestId += 1;
          confirmedScenes.value = response.data.scenes;
          if (detail.value)
            detail.value = { ...detail.value, scenes: response.data.scenes };
          if (revision === sceneRevision)
            selectedSceneIds.value = response.data.scenes.map(
              (scene) => scene.id,
            );
        }
      } catch {
        // 网络异常由全局请求层提示；恢复已确认的场景。
        if (generation !== pageGeneration) return;
        if (revision === sceneRevision)
          selectedSceneIds.value = confirmedScenes.value.map(
            (scene) => scene.id,
          );
      }
      pending = revision !== sceneRevision;
    }
  } finally {
    if (generation === pageGeneration) {
      sceneSaving.value = false;
      // 保存结果比请求发起前的详情更近，丢弃可能仍在途的旧详情。
      void loadBasicInfo();
    }
  }
}

/** 请求后暂时禁用当前动作，直到详情刷新返回最新可用状态。 */
function invalidateProcessingAction(kind: "vector" | "multimodal"): void {
  const current = detail.value;
  const key = kind === "vector" ? "runVector" : "runMultimodal";
  const action = current?.actions?.[key];
  if (!current || !action) return;
  detail.value = {
    ...current,
    actions: { ...current.actions, [key]: { ...action, enabled: false } },
  };
}

/** 登记处理任务，重读详情以同步服务端校验与任务进度。 */
async function startProcessing(kind: "vector" | "multimodal"): Promise<void> {
  const id = datasetId.value;
  const action =
    kind === "vector" ? vectorAction.value : multimodalAction.value;
  if (
    id === null ||
    action?.enabled !== true ||
    processingSubmitting.value[kind]
  )
    return;
  const generation = pageGeneration;
  processingSubmitting.value[kind] = true;
  try {
    const response = await (kind === "vector"
      ? startDatasetVectorJobApi(id)
      : startDatasetMultimodalJobApi(id));
    if (generation !== pageGeneration) return;
    invalidateProcessingAction(kind);
    if (String(response.code) !== "0") {
      const fallback =
        response.code === "TEMPLATE_REQUIRED"
          ? "datasetManagement.detail.processingTemplateRequired"
          : "datasetManagement.detail.processingStartFailed";
      message.error(response.message || t(fallback));
    } else {
      message.success(t("datasetManagement.detail.processingStartSuccess"));
    }
    await loadBasicInfo();
  } catch {
    // 请求异常由全局处理；仍需同步可能已被其他页面启动的任务。
    if (generation === pageGeneration) {
      invalidateProcessingAction(kind);
      await loadBasicInfo();
    }
  } finally {
    if (generation === pageGeneration) processingSubmitting.value[kind] = false;
  }
}

/** 启动向量任务。 */
function handleStartVector(): void {
  void startProcessing("vector");
}

/** 启动多模态标注任务。 */
function handleStartMultimodal(): void {
  void startProcessing("multimodal");
}

/**
 * 请求指定页；仅在成功后同时更新卡片和分页，失败时保留当前页。
 * 分页和空名称编号使用接口确认的页码及条数，匹配当前实际返回的数据。
 */
async function loadSamples(page: number, pageSize: number): Promise<void> {
  const id = datasetId.value;
  // 在禁用状态完成渲染前，仍需阻止紧邻的分页事件重复发起请求。
  if (id === null || samplesLoading.value) return;

  const requestId = ++sampleRequestId;
  samplesLoading.value = true;
  try {
    const result = await getDatasetSamplesApi({
      datasetId: id,
      page,
      pageSize,
    });
    // 旧数据集的响应不能改变新图库的卡片、分页或滚动位置。
    if (requestId !== sampleRequestId) return;
    samples.value = result.list;
    samplePage.value = result.page;
    samplePageSize.value = result.pageSize;
    sampleTotal.value = result.total;
    if (sampleScrollArea.value) sampleScrollArea.value.scrollTop = 0;
  } catch {
    // 失败时保留请求前的卡片和分页，首屏则自然展示空状态。
    return;
  } finally {
    // 新数据集可能已经开始加载，旧请求不能提前解除新请求的加载状态。
    if (requestId === sampleRequestId) {
      samplesLoading.value = false;
    }
  }
}

/** 首次进入及切换数据集时加载页面数据。 */
async function loadPage(): Promise<void> {
  // 先使旧请求失效并释放加载锁，包括路由切换到非法 ID 的情况。
  sampleRequestId += 1;
  pageGeneration += 1;
  sceneSaving.value = false;
  selectedSceneIds.value = [];
  confirmedScenes.value = [];
  sceneRevision = 0;
  processingSubmitting.value = { vector: false, multimodal: false };
  detailRequestId += 1;
  clearDetailRefresh();
  detail.value = null;
  samplesLoading.value = false;
  previewOpen.value = false;
  loadFailed.value = datasetId.value === null;
  if (loadFailed.value) return;

  samplePage.value = 1;
  samplePageSize.value = DATASET_SAMPLE_DEFAULT_PAGE_SIZE;
  samples.value = [];
  sampleTotal.value = 0;
  if (sampleScrollArea.value) sampleScrollArea.value.scrollTop = 0;

  await Promise.allSettled([
    loadBasicInfo(),
    loadSamples(1, DATASET_SAMPLE_DEFAULT_PAGE_SIZE),
  ]);
}

/** 点击页码时加载目标页；修改每页条数时从第一页重新浏览。 */
function handleSamplePageChange(page: number, pageSize: number): void {
  void loadSamples(pageSize === samplePageSize.value ? page : 1, pageSize);
}

/** 使用数据集内的全局编号作为缺失名称时的显示文案。 */
function getSampleNo(index: number): number {
  return buildSampleNo(index, samplePage.value, samplePageSize.value);
}

/** 显示当前页范围和接口返回的样本总数。 */
function formatSamplePaginationTotal(
  total: number,
  [start, end]: [number, number],
): string {
  return t("datasetManagement.paginationTotal", { start, end, total });
}

/** Open the clicked image inside the current page's full-screen gallery. */
function handleSampleClick(sample: DatasetSample): void {
  const url = resolveSampleImageUrl(sample.imagePath);
  // Empty original URLs cannot be previewed, even when a thumbnail exists.
  if (!url) return;
  previewSample.value = sample;
  previewIndex.value = 0;
  previewOpen.value = true;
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
  void scenarioStore.initialize().catch(() => {
    message.error(t("datasetManagement.create.feedback.scenesError"));
  });
});

onBeforeUnmount(() => {
  sampleRequestId += 1;
  pageGeneration += 1;
  detailRequestId += 1;
  clearDetailRefresh();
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
    <template v-else>
      <a-card :bordered="false" class="dataset-detail-card">
        <template #title>
          <div class="dataset-detail-head">
            <h1 class="dataset-detail-title font-xxl font-bold">
              {{ detail?.name || DEFAULT_EMPTY_TEXT }}
            </h1>
            <a-tag :color="statusColor">{{ statusText }}</a-tag>
          </div>
        </template>
        <div class="dataset-detail-body">
          <div class="dd-overview">
            <section class="dd-info">
              <h2 class="dd-basic-title font-md font-bold m-t-0 m-b-16">
                {{ t("datasetManagement.detail.basicInfo") }}
              </h2>
              <div class="dd-basic-grid">
                <div
                  v-for="item in basicItems"
                  :key="item.key"
                  class="dd-basic-item"
                >
                  <span class="dd-basic-label font-base">{{ item.label }}</span>
                  <a-select
                    v-if="item.key === 'scenes'"
                    :value="selectedSceneIds"
                    :options="sceneOptions"
                    :loading="sceneSaving || scenarioStore.status === 'loading'"
                    :aria-label="item.label"
                    :placeholder="
                      t('datasetManagement.create.placeholders.scenes')
                    "
                    class="dd-scene-select"
                    mode="multiple"
                    option-filter-prop="label"
                    size="middle"
                    show-search
                    show-arrow
                    allow-clear
                    @change="handleSceneChange"
                  />
                  <span v-else class="dd-basic-value font-base">{{
                    item.value
                  }}</span>
                </div>
              </div>
            </section>
            <section v-if="showVector || showMultimodal" class="dd-processing">
              <h2 class="dd-basic-title font-md font-bold m-t-0 m-b-16">
                {{ t("datasetManagement.detail.processing") }}
              </h2>
              <div v-if="showVector" class="dd-processing-row">
                <span class="dd-basic-label">{{
                  t("datasetManagement.detail.vector")
                }}</span>
                <a-tooltip
                  v-if="
                    isImage2D ||
                    vectorAction?.reason !== 'PROCESSING_UNAVAILABLE'
                  "
                  :title="vectorTooltip"
                >
                  <span
                    ><a-button
                      :disabled="
                        vectorAction?.enabled !== true ||
                        processingSubmitting.vector
                      "
                      :loading="processingSubmitting.vector"
                      :aria-label="t('datasetManagement.detail.vector')"
                      @click="handleStartVector"
                      ><template #icon
                        ><ThunderboltOutlined /></template></a-button
                  ></span>
                </a-tooltip>
                <span v-if="detail?.vectorGeneration"
                  >{{ detail.vectorGeneration.generatedCount ?? 0 }} /
                  {{ detail.vectorGeneration.totalCount ?? 0 }}</span
                >
              </div>
              <div v-if="showMultimodal" class="dd-processing-row">
                <span class="dd-basic-label">{{
                  t("datasetManagement.detail.multimodal")
                }}</span>
                <a-tooltip
                  v-if="
                    isImage2D ||
                    multimodalAction?.reason !== 'PROCESSING_UNAVAILABLE'
                  "
                  :title="multimodalTooltip"
                >
                  <span
                    ><a-button
                      :disabled="
                        multimodalAction?.enabled !== true ||
                        processingSubmitting.multimodal
                      "
                      :loading="processingSubmitting.multimodal"
                      :aria-label="t('datasetManagement.detail.multimodal')"
                      @click="handleStartMultimodal"
                      ><template #icon
                        ><CaretRightOutlined /></template></a-button
                  ></span>
                </a-tooltip>
                <span v-if="detail?.multimodalLabeling?.latestJob"
                  >{{ detail.multimodalLabeling.latestJob.successCount ?? 0 }} /
                  {{
                    detail.multimodalLabeling.latestJob.totalCount ?? 0
                  }}</span
                >
              </div>
            </section>
          </div>
        </div>
      </a-card>

      <a-card :bordered="false" class="dataset-detail-samples m-t-16">
        <section
          ref="sampleScrollArea"
          class="dd-sample-scroll"
          :aria-label="t('datasetManagement.detail.samples')"
        >
          <a-spin :spinning="samplesLoading">
            <div v-if="samples.length" class="dd-sample-grid">
              <DatasetSampleCard
                v-for="(sample, index) in samples"
                :key="sample.id"
                :sample="sample"
                :no="getSampleNo(index)"
                @open="handleSampleClick"
              />
            </div>
            <a-empty
              v-else-if="!samplesLoading"
              :description="t('datasetManagement.detail.samplesEmpty')"
            />
          </a-spin>
        </section>
        <div
          v-if="sampleTotal > 0"
          class="dd-sample-pagination flex justify-end"
        >
          <a-pagination
            :current="samplePage"
            :page-size="samplePageSize"
            :total="sampleTotal"
            :page-size-options="TABLE_PAGE_SIZE_OPTIONS"
            :show-total="formatSamplePaginationTotal"
            :disabled="samplesLoading"
            show-size-changer
            @change="handleSamplePageChange"
          />
        </div>
      </a-card>

      <ImagePreviewOverlay
        v-model:visible="previewOpen"
        :data="previewImages"
        :index="previewIndex"
        transition="auto"
      />
    </template>
  </main>
</template>

<style scoped lang="less">
.dataset-detail-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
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

.dataset-detail-card {
  flex-shrink: 0;
}

.dataset-detail-samples {
  display: flex;
  flex: 1;
  flex-direction: column;
  /* 极矮视口允许详情页整体滚动，为图库及其操作保留可用空间。 */
  min-height: 240px;
}

.dataset-detail-samples > :deep(.ant-card-body) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 20px;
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

.dd-basic-title {
  color: var(--dm-text);
}

.dd-overview {
  display: flex;
  gap: 40px;
  flex-wrap: wrap;
}

.dd-info {
  flex: 2 1 540px;
  min-width: 0;
}

.dd-processing {
  flex: 1 1 300px;
  min-width: 0;
}

.dd-processing-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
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

.dd-scene-select {
  width: min(100%, 200px);
  min-width: 0;
}

/* 滚动区域独占剩余高度，使底部的分页操作一直可见。 */
.dd-sample-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.dd-sample-scroll > :deep(.ant-spin-nested-loading) {
  /* 首次加载没有卡片时，仍为加载指示器保留完整的内容区。 */
  min-height: 100%;
}

.dd-sample-pagination {
  flex-shrink: 0;
  padding-top: 16px;
}

.dd-sample-grid {
  /* 5 列下默认 10 条正好铺满两行，列宽由图库可用宽度决定。 */
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 16px;
}

@media (width <= 1400px) {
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

  .dataset-detail-card :deep(.ant-card-head) {
    padding: 16px 16px 0;
  }

  .dataset-detail-card > :deep(.ant-card-body) {
    padding: 0 16px 16px;
  }

  .dataset-detail-samples > :deep(.ant-card-body) {
    padding: 16px;
  }
}

@media (width <= 768px) {
  .dd-sample-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
