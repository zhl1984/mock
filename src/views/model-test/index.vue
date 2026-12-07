<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { message, Modal } from "ant-design-vue";
import {
  CopyOutlined,
  DeleteOutlined,
  EyeOutlined,
} from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import {
  getInitialModelTestRecordsApi,
  isLiveMultimodalModel,
  listTestableModelsApi,
  runModelImageTestApi,
  testModelApiConnectionApi,
  type ModelApiConnectionResult,
  type ModelTestResultRecord,
  type TestableModelOption,
} from "@/api/model-test";
import ModelTestFormCard from "./components/ModelTestFormCard.vue";
import AnnotationResultModal from "./components/AnnotationResultModal.vue";
import type { LocalUploadImageItem, ModelTestTableRow } from "./types";
import {
  formatElapsedDisplay,
  formatFileSize,
  parseModelAnnotationTargets,
  renderAnnotatedImageDataUrl,
  summarizeJsonOutput,
} from "./utils";

const { t } = useI18n();

const modelOptions = shallowRef<TestableModelOption[]>([]);
const modelsLoading = ref(false);
const selectedModelKey = ref<string | undefined>();
const modelName = ref("");
const apiEndpoint = ref("");
const prompt = ref(t("modelTest.form.samplePrompt"));
const localFiles = ref<LocalUploadImageItem[]>([]);
const testingConnection = ref(false);
const connectionResult = ref<ModelApiConnectionResult | null>(null);
const connectionError = ref("");

const running = ref(false);
const testProgress = ref({ current: 0, total: 0 });

const records = shallowRef<ModelTestResultRecord[]>([]);
const tableLoading = ref(false);
const currentPage = ref(1);
const currentPageSize = ref(10);

const detailModalOpen = ref(false);
const detailRecord = ref<ModelTestTableRow | null>(null);

// 记录所有在页面内创建的 blob URL，用于删除行、清空列表或页面销毁时统一释放。
const createdObjectUrls = new Set<string>();
let uploadSequence = 0;
let resultSequence = 0;

const isLiveMode = computed(() =>
  isLiveMultimodalModel(apiEndpoint.value, selectedModelKey.value),
);

const tableRows = computed<ModelTestTableRow[]>(() =>
  records.value.map((record) => {
    const targets = parseModelAnnotationTargets(
      record.annotationJson,
      record.imageSize,
      record.detectionGrid,
    );
    return {
      ...record,
      elapsedMsDisplay: formatElapsedDisplay(record.elapsedMs),
      annotationJsonDisplay: summarizeJsonOutput(record.annotationJson),
      targetCount: targets.length,
    };
  }),
);

const columns = computed<DmTableColumn<ModelTestTableRow>[]>(() => [
  {
    title: t("modelTest.table.index"),
    key: "index",
    width: 76,
    align: "center",
    configurable: false,
  },
  {
    title: t("modelTest.table.filePath"),
    dataIndex: "filePath",
    key: "filePath",
    width: 220,
    ellipsis: true,
  },
  {
    title: t("modelTest.table.originalImage"),
    dataIndex: "originalImageUrl",
    key: "originalImageUrl",
    width: 150,
    align: "center",
  },
  {
    title: t("modelTest.table.annotatedImage"),
    dataIndex: "annotatedImageUrl",
    key: "annotatedImageUrl",
    width: 210,
    align: "center",
  },
  {
    title: t("modelTest.table.annotationJson"),
    dataIndex: "annotationJson",
    key: "annotationJson",
    width: 340,
  },
  {
    title: t("modelTest.table.elapsed"),
    dataIndex: "elapsedMs",
    key: "elapsedMs",
    width: 110,
    sorter: true,
    customRender: ({ record }) => record.elapsedMsDisplay,
  },
]);

/** 追踪客户端分页页码，确保表格「序号」列在翻页后连续计算。 */
function handleTableFilter(query: DmTableQuery): void {
  currentPage.value = query.pagination.current;
  currentPageSize.value = query.pagination.pageSize;
}

/** 计算当前页内行的连续序号（从 1 开始）。 */
function resolveRowNumber(pageRowIndex: number): number {
  return (currentPage.value - 1) * currentPageSize.value + pageRowIndex + 1;
}

/** 根据模型返回的 JSON 与尺寸在离屏 Canvas 上绘制带框和属性的标注图片。 */
async function buildAnnotatedPreview(
  imageUrl: string,
  annotationJson: string,
  imageSize?: { width: number; height: number },
  detectionGrid?: number,
): Promise<string> {
  const targets = parseModelAnnotationTargets(
    annotationJson,
    imageSize,
    detectionGrid,
  );
  if (!targets.length) return imageUrl;
  return renderAnnotatedImageDataUrl(imageUrl, targets, imageSize);
}

/** 更新列表中的某一条记录，保持 shallowRef 整体替换语义以触发渲染。 */
function patchRecord(
  id: string,
  updater: (prev: ModelTestResultRecord) => ModelTestResultRecord,
): void {
  records.value = records.value.map((item) =>
    item.id === id ? updater(item) : item,
  );
}

/** 初始化下拉可选模型列表，优先选中已接入的多模态演示模型。 */
async function loadModels(): Promise<void> {
  modelsLoading.value = true;
  try {
    const list = await listTestableModelsApi();
    modelOptions.value = list;
    const preferred = list.find((item) => item.isLiveMultimodal) ?? list[0];
    if (preferred && !selectedModelKey.value && !apiEndpoint.value) {
      selectedModelKey.value = preferred.key;
      modelName.value = preferred.modelName;
      apiEndpoint.value = preferred.apiEndpoint;
    }
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("modelTest.table.loadModelsFailed"),
    );
  } finally {
    modelsLoading.value = false;
  }
}

/** 加载初始样例并异步完成标注框 Canvas 绘制。 */
async function loadInitialSeeds(): Promise<void> {
  tableLoading.value = true;
  try {
    const seeds = await getInitialModelTestRecordsApi();
    records.value = seeds;
    // 异步为初始样例生成带框和属性的预览图，不阻塞首屏表格展示。
    void Promise.all(
      seeds.map(async (seed) => {
        const annotated = await buildAnnotatedPreview(
          seed.originalImageUrl,
          seed.annotationJson,
          seed.imageSize,
          seed.detectionGrid,
        );
        if (annotated !== seed.originalImageUrl) {
          patchRecord(seed.id, (prev) => ({
            ...prev,
            annotatedImageUrl: annotated,
          }));
        }
      }),
    );
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("modelTest.table.loadSeedsFailed"),
    );
  } finally {
    tableLoading.value = false;
  }
}

onMounted(() => {
  void Promise.all([loadModels(), loadInitialSeeds()]);
});

/** 切换下拉模型时同步更新模型名称与 API 地址，并重置上次连通性结果。 */
function handleSelectModel(key: string | undefined): void {
  selectedModelKey.value = key;
  connectionResult.value = null;
  connectionError.value = "";
  if (!key) {
    modelName.value = "";
    return;
  }
  const matched = modelOptions.value.find((item) => item.key === key);
  if (!matched) return;
  modelName.value = matched.modelName;
  apiEndpoint.value = matched.apiEndpoint;
}

/** 手动修改模型 API 地址时清理旧测试状态，并在失配时解除下拉选中。 */
function handleUpdateEndpoint(value: string): void {
  apiEndpoint.value = value;
  connectionResult.value = null;
  connectionError.value = "";
  const selected = modelOptions.value.find(
    (item) => item.key === selectedModelKey.value,
  );
  if (selected && selected.apiEndpoint !== value) {
    selectedModelKey.value = undefined;
  }
}

/** 同步提示词多行文本框内容。 */
function handleUpdatePrompt(value: string): void {
  prompt.value = value;
}

/** 返回结果表格中目标框数量标签文案。 */
function resolveTargetCountLabel(record: ModelTestTableRow): string {
  return record.targetCount
    ? t("modelTest.table.targetCount", { count: record.targetCount })
    : t("modelTest.table.noTargets");
}

/** 返回结果表格中目标框数量标签颜色。 */
function resolveTargetTagColor(record: ModelTestTableRow): string {
  return record.targetCount ? "processing" : "default";
}

/** 点击模型 API 右侧「测试」按钮验证接口连通性。 */
async function handleTestConnection(): Promise<void> {
  if (testingConnection.value) return;
  testingConnection.value = true;
  connectionResult.value = null;
  connectionError.value = "";
  try {
    const result = await testModelApiConnectionApi({
      modelKey: selectedModelKey.value,
      modelName: modelName.value,
      apiEndpoint: apiEndpoint.value,
    });
    connectionResult.value = result;
    message.success(result.message);
  } catch (error: unknown) {
    const reason =
      error instanceof Error ? error.message : t("modelTest.connection.failed");
    connectionError.value = reason;
    message.error(reason);
  } finally {
    testingConnection.value = false;
  }
}

/** 解析并保存本地选中的图片文件，生成前端内存预览 URL。 */
function handleAddFile(file: File): void {
  if (!/^image\/(jpeg|jpg|png|webp|bmp)$/i.test(file.type)) {
    message.warning(t("modelTest.validation.invalidImage"));
    return;
  }
  const uid = `local-file-${++uploadSequence}`;
  const previewUrl = URL.createObjectURL(file);
  createdObjectUrls.add(previewUrl);
  const relativePath =
    "webkitRelativePath" in file &&
    typeof file.webkitRelativePath === "string" &&
    file.webkitRelativePath
      ? file.webkitRelativePath
      : file.name;

  const entry: LocalUploadImageItem = {
    uid,
    file,
    filePath: relativePath,
    previewUrl,
    sizeText: formatFileSize(file.size),
  };
  localFiles.value = [...localFiles.value, entry];

  // 异步读取自然宽高展示在文件卡片中，失败时静默忽略。
  if (typeof Image !== "undefined") {
    const probe = new Image();
    probe.onload = () => {
      localFiles.value = localFiles.value.map((item) =>
        item.uid === uid
          ? {
              ...item,
              dimensionsText: `${probe.naturalWidth}×${probe.naturalHeight}`,
            }
          : item,
      );
    };
    probe.src = previewUrl;
  }
}

/** 安全释放不再被表格记录引用的待上传文件预览 URL。 */
function revokeUnusedPreviewUrl(url: string): void {
  const stillUsedInTable = records.value.some(
    (item) => item.originalImageUrl === url || item.annotatedImageUrl === url,
  );
  if (!stillUsedInTable && url.startsWith("blob:")) {
    URL.revokeObjectURL(url);
    createdObjectUrls.delete(url);
  }
}

/** 移除单张待测试本地图片。 */
function handleRemoveFile(uid: string): void {
  const target = localFiles.value.find((item) => item.uid === uid);
  localFiles.value = localFiles.value.filter((item) => item.uid !== uid);
  if (target) revokeUnusedPreviewUrl(target.previewUrl);
}

/** 清空全部待测试本地图片。 */
function handleClearFiles(): void {
  const previous = localFiles.value;
  localFiles.value = [];
  previous.forEach((item) => revokeUnusedPreviewUrl(item.previewUrl));
}

/** 重置表单输入与当前待测文件（不清空下方已有历史结果）。 */
function handleReset(): void {
  handleClearFiles();
  prompt.value = t("modelTest.form.samplePrompt");
  connectionResult.value = null;
  connectionError.value = "";
}

/** 校验后逐张将本地图片与提示词提交模型 API，并在下方表格实时绘制标注图与 JSON。 */
async function handleStartTest(): Promise<void> {
  if (running.value) return;
  const endpoint = apiEndpoint.value.trim();
  const promptText = prompt.value.trim();
  if (!endpoint) {
    message.warning(t("modelTest.connection.endpointRequired"));
    return;
  }
  if (!localFiles.value.length) {
    message.warning(t("modelTest.validation.filesRequired"));
    return;
  }
  if (!promptText) {
    message.warning(t("modelTest.validation.promptRequired"));
    return;
  }

  const queue = [...localFiles.value];
  running.value = true;
  testProgress.value = { current: 0, total: queue.length };

  // 先在表格顶部创建本轮占位行，用户可立即看到新增任务正在推理中。
  const rowIds = queue.map(
    () => `model-test-${Date.now()}-${++resultSequence}`,
  );
  const pendingRows: ModelTestResultRecord[] = queue.map((item, idx) => ({
    id: rowIds[idx],
    filePath: item.filePath,
    originalImageUrl: item.previewUrl,
    annotatedImageUrl: item.previewUrl,
    annotationJson: "",
    elapsedMs: null,
    modelName: modelName.value.trim() || endpoint,
    apiEndpoint: endpoint,
    prompt: promptText,
    status: "testing",
    mode: isLiveMode.value ? "live" : "mock",
  }));
  records.value = [...pendingRows, ...records.value];
  currentPage.value = 1;

  let failedCount = 0;
  for (let index = 0; index < queue.length; index += 1) {
    testProgress.value = { current: index + 1, total: queue.length };
    const fileItem = queue[index];
    const rowId = rowIds[index];
    try {
      const response = await runModelImageTestApi({
        file: fileItem.file,
        filePath: fileItem.filePath,
        modelKey: selectedModelKey.value,
        modelName: modelName.value,
        apiEndpoint: endpoint,
        prompt: promptText,
      });
      const annotatedUrl = await buildAnnotatedPreview(
        fileItem.previewUrl,
        response.output,
        response.imageSize,
        response.detectionGrid,
      );
      patchRecord(rowId, (prev) => ({
        ...prev,
        modelName: response.model,
        annotationJson: response.output,
        annotatedImageUrl: annotatedUrl,
        elapsedMs: response.elapsedMs,
        mode: response.mode,
        detectionGrid: response.detectionGrid,
        imageSize: response.imageSize,
        status: "success",
      }));
    } catch (error: unknown) {
      failedCount += 1;
      const reason =
        error instanceof Error ? error.message : t("modelTest.table.failed");
      patchRecord(rowId, (prev) => ({
        ...prev,
        status: "error",
        errorMessage: reason,
        annotationJson: JSON.stringify({ error: reason }, null, 2),
      }));
    }
  }

  running.value = false;
  if (failedCount > 0) {
    message.warning(
      t("modelTest.table.testPartialFailed", { failed: failedCount }),
    );
  } else {
    message.success(
      t("modelTest.table.testCompleted", { total: queue.length }),
    );
  }
}

/** 打开详情弹窗查看动态 JSON 展开表格与原图/标注图对比。 */
function handleOpenDetail(record: ModelTestTableRow): void {
  detailRecord.value = record;
  detailModalOpen.value = true;
}

/** 复制指定 JSON 文本到剪贴板。 */
async function handleCopyJson(jsonText: string): Promise<void> {
  if (!jsonText) return;
  try {
    await navigator.clipboard.writeText(jsonText);
    message.success(t("modelTest.table.copied"));
  } catch {
    message.error(t("modelTest.table.copyFailed"));
  }
}

/** 清空下方结果表格并释放仅被表格引用的 blob URL。 */
function handleClearResults(): void {
  Modal.confirm({
    title: t("modelTest.table.clearConfirmTitle"),
    content: t("modelTest.table.clearConfirmContent"),
    okText: t("modelTest.table.clearResults"),
    okType: "danger",
    cancelText: t("common.cancel"),
    centered: true,
    onOk() {
      const removed = records.value;
      records.value = [];
      const activeUploadUrls = new Set(
        localFiles.value.map((item) => item.previewUrl),
      );
      removed.forEach((item) => {
        if (
          !activeUploadUrls.has(item.originalImageUrl) &&
          item.originalImageUrl.startsWith("blob:")
        ) {
          URL.revokeObjectURL(item.originalImageUrl);
          createdObjectUrls.delete(item.originalImageUrl);
        }
      });
    },
  });
}

onBeforeUnmount(() => {
  createdObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  createdObjectUrls.clear();
});
</script>

<template>
  <section class="model-test-page flex-column gap-16">
    <ModelTestFormCard
      :model-options="modelOptions"
      :models-loading="modelsLoading"
      :selected-model-key="selectedModelKey"
      :api-endpoint="apiEndpoint"
      :prompt="prompt"
      :files="localFiles"
      :testing-connection="testingConnection"
      :connection-result="connectionResult"
      :connection-error="connectionError"
      :running="running"
      :is-live-mode="isLiveMode"
      :progress="testProgress"
      @select-model="handleSelectModel"
      @update:api-endpoint="handleUpdateEndpoint"
      @update:prompt="handleUpdatePrompt"
      @test-connection="handleTestConnection"
      @add-file="handleAddFile"
      @remove-file="handleRemoveFile"
      @clear-files="handleClearFiles"
      @start-test="handleStartTest"
      @reset="handleReset"
    />

    <div class="mtp-result-card pd-20">
      <DmAppTable
        row-key="id"
        mode="client"
        :table-title="t('modelTest.table.title')"
        :columns="columns"
        :data-source="tableRows"
        :loading="tableLoading"
        :scroll="{ x: 1120, y: 520 }"
        @filter="handleTableFilter"
      >
        <template #titleTool>
          <a-button
            danger
            :disabled="running || !tableRows.length"
            @click="handleClearResults"
          >
            <template #icon><DeleteOutlined /></template>
            {{ t("modelTest.table.clearResults") }}
          </a-button>
        </template>

        <template #bodyCell="{ column, record, index }">
          <span v-if="column.key === 'index'" class="font-bold">
            {{ resolveRowNumber(index) }}
          </span>

          <div
            v-else-if="column.key === 'filePath'"
            class="mtp-file-cell"
            :title="record.filePath"
          >
            {{ record.filePath }}
          </div>

          <div
            v-else-if="column.key === 'originalImageUrl'"
            class="flex-center"
          >
            <a-image
              :src="record.originalImageUrl"
              :alt="record.filePath"
              :width="88"
              :height="56"
              class="mtp-thumb"
            />
          </div>

          <div
            v-else-if="column.key === 'annotatedImageUrl'"
            class="mtp-annotated-cell flex-column items-center gap-4"
          >
            <a-spin
              v-if="record.status === 'testing'"
              size="small"
              :tip="t('modelTest.table.testing')"
            />
            <template v-else>
              <a-image
                :src="record.annotatedImageUrl"
                :alt="record.filePath"
                :width="96"
                :height="60"
                class="mtp-thumb"
              />
              <a-tag
                v-if="record.status === 'error'"
                color="error"
                class="mtp-cell-tag"
              >
                {{ t("modelTest.table.failed") }}
              </a-tag>
              <a-tag
                v-else
                :color="resolveTargetTagColor(record)"
                class="mtp-cell-tag"
              >
                {{ resolveTargetCountLabel(record) }}
              </a-tag>
            </template>
          </div>

          <div
            v-else-if="column.key === 'annotationJson'"
            class="mtp-json-cell"
          >
            <div class="mtp-json-snippet font-xs">
              {{ record.annotationJsonDisplay }}
            </div>
            <div class="table-actions m-t-4">
              <a-button
                size="small"
                :disabled="record.status === 'testing'"
                @click="handleOpenDetail(record)"
              >
                <template #icon><EyeOutlined /></template>
                {{ t("modelTest.table.expandDetail") }}
              </a-button>
              <a-button
                size="small"
                :disabled="!record.annotationJson"
                @click="handleCopyJson(record.annotationJson)"
              >
                <template #icon><CopyOutlined /></template>
                {{ t("modelTest.table.copyJson") }}
              </a-button>
            </div>
          </div>
        </template>

        <template #emptyText>
          <a-empty :description="t('modelTest.table.empty')" />
        </template>
      </DmAppTable>
    </div>

    <AnnotationResultModal
      v-model:open="detailModalOpen"
      :record="detailRecord"
      @copy="handleCopyJson"
    />
  </section>
</template>

<style scoped>
.model-test-page {
  min-height: 100%;
  min-width: 0;
}

.mtp-result-card {
  border-radius: 8px;
  background: var(--dm-bg-container);
  min-height: 520px;
}

.mtp-file-cell {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mtp-thumb :deep(img) {
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid var(--dm-border-2);
}

.mtp-cell-tag {
  margin-inline-end: 0;
}

.mtp-json-cell {
  min-width: 0;
}

.mtp-json-snippet {
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--dm-fill-4);
  border: 1px solid var(--dm-border-2);
  color: var(--dm-text-2);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
