<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { IMAGE_ANNOTATION_TIMELINE } from "./mock-data";
import { useI18n } from "vue-i18n";
import { ConfigProvider, message } from "ant-design-vue";
import {
  CloseCircleOutlined,
  SaveOutlined,
  RollbackOutlined,
  CheckCircleOutlined,
  UndoOutlined,
  RedoOutlined,
  SendOutlined,
} from "@ant-design/icons-vue";
import "@/styles/components/designer-modal.less";
import { i18n } from "@/locales";
import utils from "@/utils";

import AnnotationCanvas from "./components/AnnotationCanvas.vue";
import AnnotationResultPanel from "./components/AnnotationResultPanel.vue";
import LlmResultDetails from "./components/LlmResultDetails.vue";
import { useLlmWorkbench } from "./useLlmWorkbench";
import { loadLlmAnnotationFrame } from "@/api/llm-image-annotation-workbench";
import type { JsonValue } from "@/api/llm-image-project/types";
import AnnotationWorkbenchHeader from "./components/AnnotationWorkbenchHeader.vue";
import AnnotationWorkbenchSettings from "./components/AnnotationWorkbenchSettings.vue";
import AnnotationAiPanel from "./components/AnnotationAiPanel.vue";
import AnnotationAttributeSyncModal from "./components/AnnotationAttributeSyncModal.vue";
import type { AttributeSyncOptions } from "./attributeSync";
import {
  runImageAnnotationAssistance,
  type ImageAnnotationAssistanceRequest,
} from "@/api/image-annotation-assistance";
import { createAnnotationDisplaySettings } from "./displaySettings";
import { validateAnnotationObjectNames } from "./validation";
import { validateAnnotationIdentity } from "@/views/image-annotation-workbench/validation";

import { useAnnotationFrames } from "./useAnnotationFrames";
import { useAnnotationSequence } from "./useAnnotationSequence";
import { createSequence } from "./sequence";
import type {
  ImageAnnotationGeometry,
  ImageAnnotationResult,
  ImageAnnotationTool,
} from "./types";
import { formatWorkbenchElapsedTime } from "./time";

const route = useRoute();
const { t } = useI18n();
const llm = useLlmWorkbench();
const {
  context: llmContext,
  canEdit: llmCanEdit,
  canReviewSample: llmCanReviewSample,
} = llm;
const llmDetails = ref<InstanceType<typeof LlmResultDetails>>();
const annotationSamples = computed(() =>
  llm.samples.value.map((sample) => ({ ...sample, imageName: sample.name })),
);
// 页面及 Ant 控件共用点云字体；主题上下文同时覆盖挂载到 body 的浮层。
const workbenchTheme = {
  token: { fontFamily: "Avenir, Helvetica, Arial, sans-serif" },
};
const isQualityMode = computed(() => llm.isReview.value);
const canEditAnnotations = computed(() => llmCanEdit.value);
const geometryReadonly = computed(
  () => !canEditAnnotations.value || storageBusy.value,
);
const activeTool = ref<ImageAnnotationTool | null>("move");
// 只切换画布文字展示，不改对象可见性及业务暂存数据。
const showCanvasLabels = ref(true);
const showMeasurement = ref(false);
const displaySettings = ref(createAnnotationDisplaySettings());
const annotationCanvas = ref<InstanceType<typeof AnnotationCanvas>>();
const drawingTools = ref<HTMLElement>();
const currentSampleIndex = ref(0);
const currentSample = computed(
  () => annotationSamples.value[currentSampleIndex.value],
);
const sampleId = computed(() => llmContext.value?.sample.id ?? "");
const { currentFrame, resource, loading, failed, moveToFrame } =
  useAnnotationFrames(sampleId, 1, loadWorkbenchFrame);
const sequence = useAnnotationSequence(sampleId, currentFrame);
const {
  results,
  previousResults,
  nextResults,
  motionPaths,
  panelResults,
  selectedResultId,
  selectedResult,
  history,
  redoHistory,
} = sequence;

// 统一检查全样本而非仅当前帧，隐藏对象和其他帧的空名称也会拦截提交。
const validationIssues = computed(() => {
  const results = [
    ...sequence.sequence.value.globals,
    ...sequence.sequence.value.tracks.flatMap((track) => [
      ...Object.values(track.keyframes),
      ...Object.values(track.interpolated),
    ]),
  ];
  return [...validateAnnotationObjectNames(results), ...validateAnnotationIdentity(results)];
});
const storageLoadFailed = ref(false);
// 初始化完成前不暴露普通演示结果或可操作状态。
const storageBusy = ref(true);
const attributeSyncOpen = ref(false);
const helpOpen = ref(false);
const settingsOpen = ref(false);
const aiOpen = ref(false);
const aiRunning = ref(false);
const aiContextKey = computed(
  () => `${sampleId.value}:${currentFrame.value}:${isQualityMode.value}`,
);
const aiUnavailable = computed(
  () =>
    !canEditAnnotations.value ||
    isQualityMode.value ||
    storageBusy.value ||
    storageLoadFailed.value ||
    loading.value ||
    failed.value,
);
let aiRequestVersion = 0;
// 离开运行上下文后即失效，即使随后切回原样本也不能写入旧响应。
watch(aiContextKey, () => {
  aiRequestVersion++;
});
const timelineVisible = ref(false);
const overlayEnabled = ref(false);
const rejectModalOpen = ref(false);
const rejectReason = ref("");
const isSaved = ref(false);
const isResultPanelOpen = ref(true);
const resultPanel = ref<InstanceType<typeof AnnotationResultPanel>>();
const isLightTheme = ref(true);
const workbenchRoot = ref<HTMLElement>();
const copiedObject = ref<ImageAnnotationResult>();
const clipboardEnabled = computed(
  () =>
    !isQualityMode.value &&
    !storageBusy.value &&
    !storageLoadFailed.value &&
    !loading.value &&
    !failed.value &&
    !attributeSyncOpen.value &&
    !rejectModalOpen.value &&
    !helpOpen.value &&
    !settingsOpen.value &&
    !aiOpen.value &&
    !aiRunning.value,
);
watch(clipboardEnabled, (enabled) => {
  if (!enabled) annotationCanvas.value?.cancelPaste();
});
const elapsedSeconds = ref(0);
let elapsedStartedAt = 0;
let elapsedTimer: number | undefined;
let previousDocumentTitle = "";
// 编辑器始终展示包含当前几何草稿的完整JSON，语义编辑不会丢失刚拖动的框。
const llmCurrentJson = computed<JsonValue>((previous) => {
  const next = llmContext.value?.sample.result
    ? llm.withCanvas(results.value)
    : null;
  // 显隐等纯界面操作不替换语义编辑器的草稿，防止无效JSON输入被重置。
  return JSON.stringify(next) === JSON.stringify(previous) ? previous! : next;
});
const selectedLlmObject = computed(() => {
  const index = results.value.findIndex(
    (result) => result.id === selectedResultId.value,
  );
  const object = llm.mapped.value.objects.find(
    (item) => item.id === selectedResultId.value,
  );
  // 删除目标后JSON数组已压缩，编辑字段必须使用当前数组位置。
  return object && index >= 0
    ? { ...object, id: `object-${index + 1}` }
    : undefined;
});
/** 从当前大模型任务读取实际图片。 */
function loadWorkbenchFrame(id: string, frame: number) {
  if (!id) return Promise.reject(new Error(t("llmImageWorkbench.loadFailed")));
  return loadLlmAnnotationFrame(id, frame, {
    projectId: String(route.query.projectId ?? ""),
    taskId: String(route.query.taskId ?? ""),
  });
}

/** 应用已校验JSON，重绘同一画布；原始输出由API快照继续保留。 */
function handleLlmJsonChange(value: JsonValue): void {
  llm.setCurrent(value);
  isSaved.value = false;
}

// 装载及应用JSON统一恢复现有轨迹模型，避免给LLM任务加入演示全局标签。
watch(
  llm.canvasVersion,
  () => {
    sequence.restore(createSequence(llm.canvasResults.value));
  },
  { flush: "sync" },
);
const elapsedTimeText = computed(() =>
  formatWorkbenchElapsedTime(elapsedSeconds.value),
);

/** 按真实经过时间更新计时，切换标签页后仍保持准确。 */
function updateElapsedTime(): void {
  elapsedSeconds.value = Math.floor((Date.now() - elapsedStartedAt) / 1000);
}

onMounted(() => {
  // 独立打开的设计器使用专属标签名，离开时恢复平台标题。
  previousDocumentTitle = document.title;
  document.title = t("llmImageWorkbench.workbenchTitle");
  void initializeWorkbench();
  elapsedStartedAt = Date.now();
  updateElapsedTime();
  elapsedTimer = window.setInterval(updateElapsedTime, 1000);
  document.addEventListener("keydown", handleToolShortcut);
});

/** 从任务权限和真实样本初始化工作台；失败时保留可重试状态。 */
async function initializeWorkbench(): Promise<void> {
  storageBusy.value = true;
  try {
    if (!(await llm.initialize(route.query ?? {})))
      throw new Error(t("llmImageWorkbench.loadFailed"));
    currentSampleIndex.value = Math.max(
      0,
      annotationSamples.value.findIndex(
        (sample) => sample.id === llmContext.value?.sample.id,
      ),
    );
    storageLoadFailed.value = false;
    isSaved.value = true;
    moveToFrame(1);
  } catch (failure) {
    sequence.restore(createSequence([]));
    storageLoadFailed.value = true;
    showLlmFailure(failure);
  } finally {
    storageBusy.value = false;
  }
}

onBeforeUnmount(() => {
  aiRequestVersion++;
  document.title = previousDocumentTitle;
  if (elapsedTimer !== undefined) window.clearInterval(elapsedTimer);
  document.removeEventListener("keydown", handleToolShortcut);
});

watch(isQualityMode, () => {
  // 切换模式后回到移动工具，进入标注模式时由用户主动选择绘制工具。
  activeTool.value = "move";
  clearObjectSelection();
});

// 工具按钮、数字键和拖放共用工具状态；切到移动模式不沿用绘制后的选中对象。
watch(
  activeTool,
  (tool) => {
    if (tool === "move") clearObjectSelection();
  },
  { flush: "sync" },
);

/** 清空界面对象焦点及批注草稿，不修改标注、历史或右侧当前页签。 */
function clearObjectSelection(): void {
  selectedResultId.value = undefined;
}

const canGoPrevious = computed(() => currentSampleIndex.value > 0);
const canGoNext = computed(
  () => currentSampleIndex.value < annotationSamples.value.length - 1,
);
const totalSamples = computed(() => annotationSamples.value.length);
const inputSample = ref<string | number>(currentSampleIndex.value + 1);
// 前后按钮、提交跳转及序号输入共用当前位置，始终回填实际样本序号。
watch(currentSampleIndex, (index) => {
  inputSample.value = index + 1;
});

/** 关联跨帧对象或创建独立轨迹，不兼容的图元给出明确反馈。 */
function handleCreateResult(
  result: Omit<ImageAnnotationResult, "id" | "order">,
): void {
  if (
    !canEditAnnotations.value ||
    loading.value ||
    failed.value ||
    storageBusy.value
  )
    return;
  if (result.shape !== llmContext.value?.project.config.mapping.geometry) {
    message.warning(t("llmImageWorkbench.geometryMismatch"));
    return;
  }
  if (!llmDetails.value?.flush()) return;
  const createdResult = sequence.createResult(result);
  if (!createdResult) {
    message.warning(i18n.global.t("imageAnnotationTimeline.incompatible"));
    return;
  }
  isSaved.value = false;
  handleResultSelect(createdResult.id, true);
}

/** 同步当前对象并恢复结果内容区；新建对象时显式打开属性。 */
function handleResultSelect(resultId: string, openDetail = false): void {
  if (llmDetails.value && !llmDetails.value.flush()) return;
  selectedResultId.value = resultId || undefined;
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result) void resultPanel.value?.focusResult(result, { openDetail });
}

/** 保留当前页签和面板显隐；审核批注定位时可显式打开属性。 */
function handleCanvasResultSelect(resultId: string, openDetail = false): void {
  if (llmDetails.value && !llmDetails.value.flush()) return;
  selectedResultId.value = resultId || undefined;
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result)
    void resultPanel.value?.focusResult(result, {
      preserveTab: true,
      openDetail,
    });
}

/** 两种模式均可翻转对象可见性，保留其余属性和值不变。 */
function handleVisibilityChange(resultId: string): void {
  const result = panelResults.value.find((item) => item.id === resultId);
  if (!result) return;
  sequence.updateResult(resultId, { visible: !result.visible });
  isSaved.value = false;
}

/** 两种模式均可整类显隐；存在可见对象时统一隐藏，保留一次撤销记录。 */
function handleGroupVisibilityChange(label: string): void {
  const groupResults = panelResults.value.filter(
    (result) => result.label === label,
  );
  const shouldShow = !groupResults.some((result) => result.visible);
  sequence.updateGroupVisibility(label, shouldShow);
  isSaved.value = false;
}

/** 列表及快捷键仅删除当前帧，沿用自动暂存及撤销历史。 */
function handleResultDelete(resultId: string): void {
  if (!canEditAnnotations.value || storageBusy.value) return;
  if (llmDetails.value && !llmDetails.value.flush()) return;
  if (sequence.deleteResult(resultId)) isSaved.value = false;
}

/** 写入对象属性面板的字段变化，并保留一次可撤销快照。 */
function handleResultUpdate(patch: Partial<ImageAnnotationResult>): void {
  if (!selectedResultId.value || !canEditAnnotations.value || storageBusy.value)
    return;
  if (sequence.updateFrameAttributes(selectedResultId.value, patch))
    isSaved.value = false;
}

// 当前帧必须真实存在源对象，不能用跨帧选择的最近结果冒充本帧来源。
const attributeSyncSource = computed(() =>
  results.value.find(
    (result) => result.id === selectedResultId.value && !result.isGlobalTag,
  ),
);
const attributeSyncDisabled = computed(
  () =>
    isQualityMode.value ||
    storageBusy.value ||
    storageLoadFailed.value ||
    loading.value ||
    failed.value ||
    !attributeSyncSource.value,
);
// 上下文变化立即关闭，防止弹窗确认时意外把另一个对象或帧当作来源。
watch(
  [
    sampleId,
    currentFrame,
    selectedResultId,
    isQualityMode,
    attributeSyncDisabled,
  ],
  () => {
    attributeSyncOpen.value = false;
  },
);

/** 只读或未就绪时不打开批量写入入口。 */
function handleAttributeSyncOpen(): void {
  if (!attributeSyncDisabled.value) attributeSyncOpen.value = true;
}

/** 批量确认共用现有暂存及历史，缺失帧跳过且永不新建其他轨迹。 */
function handleAttributeSyncConfirm(options: AttributeSyncOptions): void {
  if (attributeSyncDisabled.value || !attributeSyncSource.value) return;
  const result = sequence.syncAttributes(
    attributeSyncSource.value.id,
    options,
    1,
  );
  attributeSyncOpen.value = false;
  if (result.updatedFrames) {
    isSaved.value = false;
    message.success(
      t("imageAnnotationSync.success", { count: result.updatedFrames }),
    );
  } else if (!result.skippedSizes) {
    message.info(t("imageAnnotationSync.noChanges"));
  }
  if (result.skippedSizes)
    message.warning(
      t("imageAnnotationSync.skipped", { count: result.skippedSizes }),
    );
}

/** 画布释放拖拽后只提交当前帧的几何，按当前任务权限编辑，未就绪资源保持只读。 */
function handleGeometryUpdate(
  id: string,
  geometry: ImageAnnotationGeometry,
): void {
  if (
    !canEditAnnotations.value ||
    storageBusy.value ||
    (activeTool.value !== "move" &&
      !(activeTool.value === "mask" && geometry.mask)) ||
    loading.value ||
    failed.value
  )
    return;
  if (llmDetails.value && !llmDetails.value.flush()) return;
  if (sequence.updateGeometry(id, geometry)) isSaved.value = false;
}

/** 使用最近快照撤回一次编辑，空历史时不执行任何变化。 */
function handleUndo(): void {
  if (!canEditAnnotations.value || storageBusy.value) return;
  if (llmDetails.value && !llmDetails.value.flush()) return;
  sequence.undo();
  isSaved.value = false;
}

/** 恢复最近撤回的编辑，保持撤回与恢复之间的双向历史。 */
function handleRedo(): void {
  if (!canEditAnnotations.value || storageBusy.value) return;
  if (llmDetails.value && !llmDetails.value.flush()) return;
  sequence.redo();
  isSaved.value = false;
}

/** 恢复当前样本的已保存数据；撤回历史不跨样本串用。 */
async function loadCurrentSample(): Promise<void> {
  storageBusy.value = true;
  history.value = [];
  redoHistory.value = [];
  selectedResultId.value = undefined;
  try {
    const id = currentSample.value?.id;
    if (!id) return;
    await llm.loadSample(id);
    storageLoadFailed.value = false;
    isSaved.value = true;
    return;
  } catch {
    // 不展示其他样本或种子数据，禁止后续保存覆盖损坏缓存。
    sequence.restore(createSequence([]));
    storageLoadFailed.value = true;
    isSaved.value = false;
    message.error(t("common.mockLoadFailed"));
  } finally {
    storageBusy.value = false;
  }
}

/** 显式保存当前样本标注结果、属性与批注，成功后反馈。 */
async function handleSave(): Promise<void> {
  if (await persistLlmSample()) message.success(t("llmImageWorkbench.saved"));
}

/** 名称异常不影响保存草稿，但必须修复后才能提交及切换下一样本。 */
async function handleSubmit(): Promise<void> {
  if (storageBusy.value || storageLoadFailed.value) return;
  if (validationIssues.value.length) {
    message.error(t("imageAnnotationValidation.submitFailed"));
    return;
  }
  // 大模型提交整项任务，不把普通样本提交当作质检放行。

  await handleLlmTaskPass();
  return;
}

/** 审核模式先二次确认，忙碌时不重复打开驳回入口。 */
function handleReject(): void {
  if (!isQualityMode.value || storageBusy.value) return;
  rejectModalOpen.value = true;
}

/** 取消只关闭确认框，保存期间不允许中途取消审核操作。 */
function handleRejectClose(): void {
  if (storageBusy.value) return;
  rejectModalOpen.value = false;
  rejectReason.value = "";
}

/** 大模型样本必须填写驳回原因；普通审核保留原确认规则，失败保留草稿。 */
async function handleRejectConfirm(): Promise<void> {
  if (!rejectModalOpen.value || !isQualityMode.value || storageBusy.value)
    return;
  // 只有当前大模型样本写入独立审核结论，不改普通2D审核数据。

  if (!rejectReason.value.trim()) {
    message.warning(t("llmImageWorkbench.reasonRequired"));
    return;
  }
  if (!(await persistLlmSample())) return;
  storageBusy.value = true;
  try {
    await llm.review("reject", rejectReason.value.trim());
    message.success(t("llmImageWorkbench.sampleSaved"));
    rejectModalOpen.value = false;
    rejectReason.value = "";
  } catch (failure) {
    showLlmFailure(failure);
  } finally {
    storageBusy.value = false;
  }
}

/** 保存当前样本的通过结论后再给出操作反馈。 */
async function handlePass(): Promise<void> {
  if (!(await persistLlmSample())) return;
  storageBusy.value = true;
  try {
    await llm.review("pass");
    message.success(t("llmImageWorkbench.sampleSaved"));
  } catch (failure) {
    showLlmFailure(failure);
  } finally {
    storageBusy.value = false;
  }
}

/** 在有效范围内切换样本，不让下标越过首尾边界。 */
async function handleSampleMove(step: number): Promise<void> {
  if (storageBusy.value) return;
  // 跨样本前保存LLM草稿；失败保留当前图片及输入，不静默丢弃修改。
  if (!isSaved.value && !(await persistLlmSample())) return;
  const nextIndex = currentSampleIndex.value + step;
  if (nextIndex < 0 || nextIndex >= annotationSamples.value.length) return;
  currentSampleIndex.value = nextIndex;
  await loadCurrentSample();
}

/** 回车或失焦确认样本序号，空值还原、越界限位，同一序号不重复加载。 */
function handleSampleInputCommit(): void {
  const value = Number(inputSample.value);
  if (
    !storageBusy.value &&
    String(inputSample.value).trim() &&
    Number.isFinite(value)
  ) {
    const index = Math.max(
      0,
      Math.min(totalSamples.value - 1, Math.floor(value) - 1),
    );
    // 回车后的失焦可能再次确认，只有位置变化才请求样本。
    if (index !== currentSampleIndex.value)
      void handleSampleMove(index - currentSampleIndex.value);
  }
  inputSample.value = currentSampleIndex.value + 1;
}

/** AI 配置打开时退出绘制预览，防止点击配置意外在画布上落点。 */
function handleAiOpenChange(open: boolean): void {
  aiOpen.value = open;
  if (open) {
    activeTool.value = null;
    annotationCanvas.value?.closeToolPanel?.();
    annotationCanvas.value?.cancelPaste();
  }
}

/** 模拟结果整批追加到发起时的当前帧，旧请求或失败不改变任何已有标注。 */
async function handleAiRun(
  request: ImageAnnotationAssistanceRequest,
): Promise<void> {
  if (aiUnavailable.value || aiRunning.value) return;
  const version = ++aiRequestVersion;
  aiRunning.value = true;
  try {
    const inputs = await runImageAnnotationAssistance(request);
    if (version !== aiRequestVersion || aiUnavailable.value) return;
    const created = sequence.addAiResults(inputs);
    if (!created.length) {
      message.info(t("imageAnnotationAi.empty"));
      return;
    }
    isSaved.value = false;
    handleResultSelect(created[0]!.id, true);
    message.success(t("imageAnnotationAi.success", { count: created.length }));
  } catch {
    if (version === aiRequestVersion)
      message.error(t("imageAnnotationAi.runFailed"));
  } finally {
    aiRunning.value = false;
  }
}

/** 绘制工具再次点击时重开配置；其余工具继续沿用启用及取消规则。 */
function handleToolChange(tool: ImageAnnotationTool): void {
  if (
    tool !== "move" &&
    tool !== "rectangle" &&
    tool !== "polygon" &&
    tool !== "line" &&
    tool !== "cuboid" &&
    tool !== "mask" &&
    tool !== "point" &&
    tool !== "skeleton-point"
  )
    return;
  if (
    activeTool.value === tool &&
    (tool === "rectangle" ||
      tool === "polygon" ||
      tool === "line" ||
      tool === "cuboid" ||
      tool === "mask" ||
      tool === "point" ||
      tool === "skeleton-point")
  ) {
    if (tool === "skeleton-point") annotationCanvas.value?.toggleToolPanel();
    else annotationCanvas.value?.openToolPanel();
    return;
  }
  activeTool.value = activeTool.value === tool ? null : tool;
}

/** 拖放仅启用当前开放的移动、矩形和多边形工具。 */
function handleToolDrop(tool: ImageAnnotationTool): void {
  if (tool === "move") clearObjectSelection();
  if (
    tool === "move" ||
    tool === "rectangle" ||
    tool === "polygon" ||
    tool === "line" ||
    tool === "cuboid" ||
    tool === "mask" ||
    tool === "point" ||
    tool === "skeleton-point"
  )
    activeTool.value = tool;
}

/** 复制当前帧快照；输入控件和弹窗继续使用浏览器原生剪贴板。 */
function handleClipboardShortcut(event: KeyboardEvent): void {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    !(event.ctrlKey || event.metaKey) ||
    event.shiftKey ||
    event.altKey ||
    !clipboardEnabled.value
  )
    return;
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest(
        "input, textarea, select, [contenteditable], [role='textbox'], [role='combobox'], [role='dialog'], .annotation-tool-panel",
      ))
  )
    return;
  const key = event.key.toLowerCase();
  if (key === "c") {
    const current = results.value.find(
      (item) =>
        item.id === selectedResultId.value && item.visible && !item.isGlobalTag,
    );
    if (!current) return;
    copiedObject.value = utils.cloneDeep(current);
    event.preventDefault();
  } else if (key === "v" && copiedObject.value) {
    event.preventDefault();
    annotationCanvas.value?.startPaste(copiedObject.value);
  }
}

/** 粘贴统一走轨迹提交与暂存，确认后展示新结果属性。 */
function handlePasteResult(result: ImageAnnotationResult): void {
  if (!clipboardEnabled.value) return;
  const created = sequence.pasteResult(result);
  if (!created) return;
  isSaved.value = false;
  handleResultSelect(created.id, true);
}

/** 视图切换两种模式共用；工具及删除仅标注可用，输入和弹窗优先处理按键。 */
function handleToolShortcut(event: KeyboardEvent): void {
  handleClipboardShortcut(event);
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    attributeSyncOpen.value ||
    rejectModalOpen.value ||
    helpOpen.value ||
    settingsOpen.value ||
    aiOpen.value ||
    aiRunning.value
  )
    return;
  const target = event.target;
  if (event.key === "Escape") {
    if (annotationCanvas.value?.cancelPaste()) {
      event.preventDefault();
      return;
    }
    // 弹窗及下拉浮层优先处理自己的 Esc，不把关闭浮层误当作取消对象。
    if (
      target instanceof HTMLElement &&
      target.closest(
        "[role='dialog'], [aria-expanded='true'], .ant-select-open",
      )
    )
      return;
    if (!selectedResultId.value) return;
    event.preventDefault();
    clearObjectSelection();
    // 列表 focus 与对象选中分开维护，取消后将键盘操作归还画布。
    if (
      document.activeElement instanceof HTMLElement &&
      workbenchRoot.value?.contains(document.activeElement)
    )
      document.activeElement.blur();
    workbenchRoot.value
      ?.querySelector<HTMLElement>(".annotation-canvas")
      ?.focus({ preventScroll: true });
    return;
  }
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest(
        "input, textarea, select, [contenteditable], [role='textbox'], [role='combobox'], [role='dialog']",
      ))
  )
    return;
  // 视图快捷键两种模式均可用，属性显隐不改变对象选择或当前页签。
  if (event.key.toLowerCase() === "b") {
    if (!selectedResult.value) return;
    event.preventDefault();
    resultPanel.value?.toggleObjectDetail();
    return;
  }
  if (event.key.toLowerCase() === "m") {
    event.preventDefault();
    showCanvasLabels.value = !showCanvasLabels.value;
    return;
  }
  if (event.key.toLowerCase() === "y") {
    event.preventDefault();
    showMeasurement.value = !showMeasurement.value;
    return;
  }
  if (!canEditAnnotations.value) return;
  // 共用行内删除入口，只删除当前帧，不删除全局标签或其他帧。
  if (event.key === "Backspace" || event.key === "Delete") {
    const result = selectedResult.value;
    if (
      !result ||
      result.isGlobalTag ||
      storageBusy.value ||
      storageLoadFailed.value ||
      loading.value ||
      failed.value
    )
      return;
    event.preventDefault();
    handleResultDelete(result.id);
    return;
  }
  const shortcuts: Record<string, ImageAnnotationTool> = {
    "1": "move",
    "2": "rectangle",
    "3": "polygon",
    "4": "line",
    "5": "cuboid",
    "7": "point",
  };
  const tool = shortcuts[event.key.toLowerCase()];
  if (!tool) return;
  event.preventDefault();
  // 快捷键只选中工具，重复按同一个键不会取消当前工具。
  if (tool === "move") clearObjectSelection();
  activeTool.value = tool;
}

/** 审核模式将移动工具设为默认操作，标注模式仍允许再次点击取消。 */
function handleMoveToolClick(): void {
  if (isQualityMode.value) {
    activeTool.value = "move";
    return;
  }
  handleToolChange("move");
}

/** 将工具拖拽数据写入浏览器原生拖放上下文，供画布接收。 */
function handleToolDragStart(
  event: DragEvent,
  tool: ImageAnnotationTool,
): void {
  if (
    tool !== "move" &&
    tool !== "rectangle" &&
    tool !== "polygon" &&
    tool !== "line" &&
    tool !== "cuboid" &&
    tool !== "mask"
  ) {
    event.preventDefault();
    return;
  }
  event.dataTransfer?.setData("application/x-image-tool", tool);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
}

/** 展示业务API错误，保存失败时画布及JSON草稿仍由当前页面保留。 */
function showLlmFailure(failure: unknown): void {
  message.error(
    failure instanceof Error
      ? failure.message
      : t("llmImageWorkbench.saveFailed"),
  );
}

/** 合法JSON应用后再保存几何与语义字段；禁止重复提交并保留冲突草稿。 */
async function persistLlmSample(): Promise<boolean> {
  if (storageBusy.value || storageLoadFailed.value) return false;
  if (!llmCanEdit.value) return true;
  if (llmDetails.value && !llmDetails.value.flush()) return false;
  storageBusy.value = true;
  try {
    await llm.save(results.value);
    isSaved.value = true;
    return true;
  } catch (failure) {
    showLlmFailure(failure);
    return false;
  } finally {
    storageBusy.value = false;
  }
}

/** 任务通过由API核对全部应审样本，不能以当前样本的通过结论替代。 */
async function handleLlmTaskPass(): Promise<void> {
  if (!(await persistLlmSample())) return;
  storageBusy.value = true;
  try {
    await llm.submitTask("pass");
    message.success(t("llmImageWorkbench.taskSaved"));
  } catch (failure) {
    showLlmFailure(failure);
  } finally {
    storageBusy.value = false;
  }
}
</script>

<template>
  <ConfigProvider :theme="workbenchTheme">
    <main
      ref="workbenchRoot"
      class="image-annotation-workbench annotation-workbench"
      :class="{
        'image-annotation-workbench--light': isLightTheme,
        'annotation-workbench--light': isLightTheme,
      }"
      :aria-busy="storageBusy"
    >
      <AnnotationWorkbenchHeader
        v-model:input-sample="inputSample"
        :is-saved="isSaved"
        :is-quality-mode="isQualityMode"
        :elapsed-time-text="elapsedTimeText"
        :can-go-previous="canGoPrevious"
        :can-go-next="canGoNext"
        :storage-busy="storageBusy"
        :can-undo="Boolean(history.length)"
        :can-redo="Boolean(redoHistory.length)"
        :total-samples="totalSamples"
        :sample-name="currentSample?.name ?? ''"
        :is-light-theme="isLightTheme"
        @sample-move="handleSampleMove"
        @sample-commit="handleSampleInputCommit"
        @undo="handleUndo"
        @redo="handleRedo"
        @save="handleSave"
        @submit="handleSubmit"
        @reject="handleReject"
        @pass="handlePass"
        @theme-change="isLightTheme = !isLightTheme"
        @help-open-change="helpOpen = $event"
      >
        <template #actions>
          <button
            type="button"
            class="iaw-header-icon"
            :disabled="storageBusy || !llmCanEdit"
            :title="t('llmImageWorkbench.save')"
            :aria-label="t('llmImageWorkbench.save')"
            @click="handleSave"
          >
            <SaveOutlined />
          </button>
          <template v-if="isQualityMode">
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="storageBusy || !llmCanReviewSample"
              :title="t('llmImageWorkbench.sampleReject')"
              :aria-label="t('llmImageWorkbench.sampleReject')"
              @click="handleReject"
            >
              <RollbackOutlined />
            </button>
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="storageBusy || !llmCanReviewSample"
              :title="t('llmImageWorkbench.samplePass')"
              :aria-label="t('llmImageWorkbench.samplePass')"
              @click="handlePass"
            >
              <CheckCircleOutlined />
            </button>
          </template>
          <template v-if="canEditAnnotations">
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="!history.length || storageBusy"
              aria-label="撤回"
              title="撤回"
              @click="handleUndo"
            >
              <UndoOutlined />
            </button>
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="!redoHistory.length || storageBusy"
              aria-label="恢复"
              title="恢复"
              @click="handleRedo"
            >
              <RedoOutlined />
            </button>
          </template>
          <button
            type="button"
            class="iaw-header-icon"
            :disabled="storageBusy || !llmCanEdit"
            aria-label="提交"
            title="提交"
            @click="handleSubmit"
          >
            <SendOutlined />
          </button>
        </template>
      </AnnotationWorkbenchHeader>
      <div
        v-if="storageLoadFailed"
        class="iaw-llm-context font-sm"
        role="alert"
      >
        {{ t("llmImageWorkbench.loadFailed") }}
        <a-button
          size="small"
          :disabled="storageBusy"
          @click="initializeWorkbench"
          >{{ t("llmImageWorkbench.retry") }}</a-button
        >
      </div>
      <section class="iaw-workspace">
        <aside ref="drawingTools" class="iaw-tools" aria-label="标注工具栏">
          <button
            type="button"
            draggable="true"
            title="移动工具（1）"
            aria-label="移动工具"
            :class="{ 'iaw-tool--active': activeTool === 'move' }"
            @click="handleMoveToolClick"
            @dragstart="handleToolDragStart($event, 'move')"
          >
            <span
              class="iaw-tool-icon iaw-tool-icon--move"
              aria-hidden="true"
            />
          </button>
          <template v-if="canEditAnnotations">
            <button
              type="button"
              draggable="true"
              title="矩形工具（2）"
              aria-label="矩形工具"
              :class="{ 'iaw-tool--active': activeTool === 'rectangle' }"
              @click="handleToolChange('rectangle')"
              @dragstart="handleToolDragStart($event, 'rectangle')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--rectangle"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              draggable="true"
              title="立体框工具（5）"
              aria-label="立体框工具"
              :class="{ 'iaw-tool--active': activeTool === 'cuboid' }"
              @click="handleToolChange('cuboid')"
              @dragstart="handleToolDragStart($event, 'cuboid')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--cuboid"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              draggable="true"
              title="多边形工具（3）"
              aria-label="多边形工具"
              :class="{ 'iaw-tool--active': activeTool === 'polygon' }"
              @click="handleToolChange('polygon')"
              @dragstart="handleToolDragStart($event, 'polygon')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--polygon"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              draggable="true"
              title="线段工具（4）"
              aria-label="线段工具"
              :class="{ 'iaw-tool--active': activeTool === 'line' }"
              @click="handleToolChange('line')"
              @dragstart="handleToolDragStart($event, 'line')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--line"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              draggable="false"
              title="骨骼点工具（6）"
              aria-label="骨骼点工具"
              :class="{ 'iaw-tool--active': activeTool === 'skeleton-point' }"
              @click="handleToolChange('skeleton-point')"
              @dragstart="handleToolDragStart($event, 'skeleton-point')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--skeleton-point"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              draggable="true"
              title="点工具（7）"
              aria-label="点工具"
              :class="{ 'iaw-tool--active': activeTool === 'point' }"
              @click="handleToolChange('point')"
              @dragstart="handleToolDragStart($event, 'point')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--point"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              draggable="true"
              :title="t('imageAnnotationWorkbench.mask.tool')"
              :aria-label="t('imageAnnotationWorkbench.mask.tool')"
              :class="{ 'iaw-tool--active': activeTool === 'mask' }"
              @click="handleToolChange('mask')"
              @dragstart="handleToolDragStart($event, 'mask')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--mask"
                aria-hidden="true"
              />
            </button>
          </template>
          <AnnotationAiPanel
            v-if="!isQualityMode"
            :light="isLightTheme"
            :disabled="aiUnavailable"
            :running="aiRunning"
            :context-key="aiContextKey"
            :tools-element="drawingTools"
            :canvas-element="annotationCanvas?.element"
            :image-width="resource?.imageWidth"
            :image-height="resource?.imageHeight"
            @open-change="handleAiOpenChange"
            @run="handleAiRun"
          />
          <AnnotationWorkbenchSettings
            :light="isLightTheme"
            :display-settings="displaySettings"
            :show-labels="showCanvasLabels"
            :show-measurement="showMeasurement"
            :quality-mode="isQualityMode"
            :timeline-visible="timelineVisible"
            :busy="storageBusy || storageLoadFailed || loading"
            mode-locked
            @timeline-change="timelineVisible = $event"
            @open-change="settingsOpen = $event"
            @display-settings-change="displaySettings = $event"
            @show-labels-change="showCanvasLabels = $event"
            @show-measurement-change="showMeasurement = $event"
          />
        </aside>
        <div class="iaw-stage-column">
          <AnnotationCanvas
            ref="annotationCanvas"
            :key="sampleId"
            :show-track-id="timelineVisible"
            :show-labels="showCanvasLabels"
            :show-measurement="showMeasurement"
            :display-settings="displaySettings"
            :light="isLightTheme"
            :tools-element="drawingTools"
            :tool="activeTool"
            :results="results"
            :ghost-results="overlayEnabled ? previousResults : []"
            :next-ghost-results="overlayEnabled ? nextResults : []"
            :motion-paths="overlayEnabled ? motionPaths : []"
            :frame="currentFrame"
            :scene-offset="resource?.sceneOffset ?? 0"
            :image-url="resource?.imageUrl"
            :image-name="resource?.imageName"
            :image-width="resource?.imageWidth"
            :image-height="resource?.imageHeight"
            :loading="loading || storageBusy"
            :load-failed="failed || storageLoadFailed"
            :selected-result-id="selectedResultId"
            :readonly="geometryReadonly"
            :result-panel-open="isResultPanelOpen"
            @retry="moveToFrame(currentFrame)"
            @create="handleCreateResult"
            @paste="handlePasteResult"
            @select="handleCanvasResultSelect"
            @transform="handleGeometryUpdate"
            @mask-delete="handleResultDelete"
            @mask-error="
              message.warning(
                t('imageAnnotationWorkbench.mask.imageUnavailable'),
              )
            "
            @tool-drop="handleToolDrop"
          />
        </div>
        <AnnotationResultPanel
          ref="resultPanel"
          show-validation
          :show-track-id="timelineVisible"
          :validation-issues="validationIssues"
          :light="isLightTheme"
          :canvas-element="annotationCanvas?.element"
          :results="panelResults"
          external-details
          :storage-busy="storageBusy"
          :selected-result-id="selectedResultId"
          show-attribute-sync
          :attribute-sync-disabled="attributeSyncDisabled"
          @attribute-sync="handleAttributeSyncOpen"
          @select="handleResultSelect"
          @panel-open-change="isResultPanelOpen = $event"
          @delete-result="handleResultDelete"
          @visibility-change="handleVisibilityChange"
          @group-visibility-change="handleGroupVisibilityChange"
          @update-result="handleResultUpdate"
        >
          <template v-if="llmContext?.sample.result" #llm-details>
            <LlmResultDetails
              ref="llmDetails"
              :key="llmContext.sample.id"
              :current="llmCurrentJson"
              :raw="llmContext.sample.result.raw"
              :mapping="llmContext.project.config.mapping"
              :width="llmContext.sample.imageWidth"
              :height="llmContext.sample.imageHeight"
              :history="llmContext.sample.result.history"
              :selected-object="selectedLlmObject"
              :can-edit="llmCanEdit"
              :busy="storageBusy"
              @select-object="handleResultSelect"
              @change="handleLlmJsonChange"
              @dirty="isSaved = false"
            />
          </template>
        </AnnotationResultPanel>
      </section>
      <AnnotationAttributeSyncModal
        v-if="attributeSyncSource"
        :open="attributeSyncOpen"
        :result="attributeSyncSource"
        :current-frame="currentFrame"
        :total-frames="IMAGE_ANNOTATION_TIMELINE.totalFrames"
        :light="isLightTheme"
        :busy="storageBusy"
        @cancel="attributeSyncOpen = false"
        @confirm="handleAttributeSyncConfirm"
      />
      <a-modal
        :open="rejectModalOpen"
        :title="t('imageAnnotationWorkbench.rejectTitle')"
        :ok-text="t('imageAnnotationWorkbench.confirmReject')"
        :cancel-text="t('common.cancel')"
        :confirm-loading="storageBusy"
        :cancel-button-props="{ disabled: storageBusy }"
        :closable="!storageBusy"
        :mask-closable="!storageBusy"
        :keyboard="!storageBusy"
        :wrap-class-name="`designer-modal iaw-sample-comment-modal iaw-quality-comment-modal${isLightTheme ? ' designer-modal--light iaw-quality-comment-modal--light' : ''}`"
        :width="480"
        centered
        @ok="handleRejectConfirm"
        @cancel="handleRejectClose"
      >
        <template #closeIcon><CloseCircleOutlined /></template>
        <a-form layout="vertical">
          <a-form-item :label="t('llmImageWorkbench.rejectReason')" required>
            <a-textarea
              v-model:value="rejectReason"
              :disabled="storageBusy"
              :placeholder="t('llmImageWorkbench.rejectPlaceholder')"
            />
          </a-form-item>
        </a-form>
      </a-modal>
    </main>
  </ConfigProvider>
</template>

<style scoped lang="less">
@import "./workbench-shared.less";
.image-annotation-workbench {
  // 与点云 Editor 卡片、Tool 和 Header 采用同一组尺寸及深色配色。
  --iaw-card-radius: 8px;
  --iaw-page-bg: #070b12;
  --iaw-card-bg: #0b1220;
  --iaw-section-bg: #0f1726;
  --iaw-input-bg: #111c2d;
  --iaw-card-border: #20314a;
  --iaw-control-border: #2a405d;
  --iaw-item-border: #1d2f49;
  --iaw-text: #dce6f5;
  --iaw-text-secondary: #b7c4d7;
  --iaw-text-muted: #8798b1;
  --iaw-text-disabled: #4f5d72;
  --iaw-tool-text: #a7b5c9;
  --iaw-hover-bg: #14243a;
  --iaw-hover-border: #213f68;
  --iaw-text-hover: #eef4ff;
  // 以 PRD 宿主实际分配的空间布局，容器查询也随侧栏拖宽即时生效。
  --iaw-result-panel-width: clamp(220px, 32cqw, 358px);
  container: image-workbench / inline-size;
  box-sizing: border-box;
  display: flex;
  width: 100%;
  min-width: 0;
  height: 100%;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
  padding: 10px;
  background: var(--iaw-page-bg, #070b12);
  color: var(--iaw-text, #dce6f5);
  // 全屏页面不经过主布局，需明确基准字号以防组件图标继承 html 的 rem 基线。
  font-size: 14px;
  font-family: v-bind("workbenchTheme.token.fontFamily");
}

.iaw-llm-context {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  padding: 8px 12px;
  border: 1px solid var(--iaw-card-border);
  border-radius: var(--iaw-card-radius);
  background: var(--iaw-card-bg);
  color: var(--iaw-text-secondary);
}
.iaw-header {
  box-sizing: border-box;
  display: grid;
  height: 48px;
  min-height: 48px;
  flex-shrink: 0;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 0 14px;
  border: 1px solid var(--iaw-card-border, #20314a);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--iaw-card-bg, #0b1220);
}
.iaw-actions,
.iaw-samples,
.iaw-status {
  display: flex;
  align-items: center;
}
.iaw-actions {
  min-width: 0;
  flex-wrap: wrap;
  gap: 8px;
}
.iaw-elapsed-time {
  min-width: 52px;
  color: var(--iaw-text-secondary, #b7c4d7);
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  line-height: 30px;
  text-align: center;
  white-space: nowrap;
}
.iaw-samples button {
  display: inline-flex;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-secondary, #b7c4d7);
  cursor: pointer;
  font-weight: 400;
  line-height: 1;
  white-space: nowrap;
}
.iaw-samples button:hover:not(:disabled),
.iaw-samples button:focus-visible {
  border-color: var(--dm-primary);
  color: var(--dm-primary-hover);
}
.iaw-samples button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.iaw-mode {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--iaw-text-secondary, #b7c4d7);
  font-size: 12px;
  line-height: 30px;
  white-space: nowrap;
}
.iaw-mode-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #1668dc;
  box-shadow: 0 0 7px rgba(22, 104, 220, 0.7);
}
.iaw-mode--review .iaw-mode-dot {
  background: #9254de;
  box-shadow: 0 0 7px rgba(146, 84, 222, 0.7);
}
.iaw-header-tools {
  display: inline-flex;
  justify-self: end;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
.iaw-header-icon,
.iaw-theme-switch,
:deep(.arp-sample-comment) {
  box-sizing: border-box;
  display: grid;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  padding: 0;
  place-items: center;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-secondary, #b7c4d7);
  cursor: pointer;
  font-size: 16px;
}
.iaw-header-icon:hover:not(:disabled),
.iaw-header-icon:focus-visible,
.iaw-theme-switch:hover,
.iaw-theme-switch:focus-visible,
:deep(.arp-sample-comment:hover:not(:disabled)),
:deep(.arp-sample-comment:focus-visible) {
  border-color: var(--dm-primary);
  color: var(--dm-primary-hover);
}
.iaw-header-icon:disabled,
:deep(.arp-sample-comment:disabled) {
  opacity: 0.5;
  cursor: not-allowed;
}
.iaw-quality-comment-form {
  padding-top: 8px;
}
.iaw-quality-comment-form :deep(.ant-form-item-label > label) {
  color: var(--iaw-text-secondary, #b7c4d7);
}
.iaw-quality-comment-form :deep(.ant-input),
.iaw-quality-comment-form :deep(.ant-input-textarea textarea) {
  border-color: var(--iaw-control-border, #2a405d);
  background: var(--iaw-section-bg, #0f1726);
  color: var(--iaw-text, #dce6f5);
}
.iaw-quality-comment-form :deep(.ant-radio-wrapper) {
  color: var(--iaw-text-secondary, #b7c4d7);
}
.iaw-quality-comment-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}
.iaw-quality-comment-footer button {
  min-width: 72px;
  height: 32px;
  padding: 0 16px;
  border: 1px solid var(--dm-primary);
  border-radius: 4px;
  background: var(--dm-primary);
  color: #fff;
  cursor: pointer;
}
.iaw-quality-comment-footer button:hover {
  border-color: var(--dm-primary-hover);
  background: var(--dm-primary-hover);
}
:global(.iaw-quality-comment-modal .ant-modal-content) {
  overflow: hidden;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--iaw-card-bg, #0b1220);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
}
:global(.iaw-quality-comment-modal .ant-modal-header) {
  border-bottom: 1px solid var(--iaw-control-border, #2a405d);
  background: var(--iaw-card-bg, #0b1220);
}
:global(.iaw-quality-comment-modal .ant-modal-title) {
  color: var(--iaw-text, #dce6f5);
  font-size: 18px;
}
:global(.iaw-quality-comment-modal .ant-modal-close) {
  color: var(--iaw-text-muted, #8798b1);
}
:global(.iaw-quality-comment-modal .ant-modal-close:hover) {
  color: var(--iaw-text-hover, #eef4ff);
}
:global(.iaw-quality-comment-modal .ant-modal-body) {
  background: var(--iaw-card-bg, #0b1220);
  color: var(--iaw-text, #dce6f5);
}
:global(.iaw-sample-comment-modal .ant-modal-body) {
  max-height: 65vh;
  overflow-y: auto;
}
:global(.iaw-sample-comment-modal .ant-modal-content) {
  max-height: 90vh;
}
:global(.iaw-sample-comment-modal .ant-modal-footer) {
  padding-top: 16px;
  border-top: 1px solid var(--iaw-control-border, #2a405d);
}
:global(
  .iaw-sample-comment-modal.iaw-quality-comment-modal--light .ant-modal-footer
) {
  border-color: var(--dm-border);
}
:global(.iaw-quality-comment-modal .ant-input) {
  border-color: var(--iaw-control-border, #2a405d);
  background: var(--iaw-section-bg, #0f1726);
  color: var(--iaw-text, #dce6f5);
}
:global(.iaw-quality-comment-modal .ant-input::placeholder) {
  color: var(--iaw-text-muted, #8798b1);
}
:global(.iaw-quality-comment-modal .ant-radio-wrapper) {
  color: var(--iaw-text-secondary, #b7c4d7);
}
:global(.iaw-quality-comment-modal .ant-radio-checked .ant-radio-inner) {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
}
:global(.iaw-quality-comment-modal .ant-radio-inner::after) {
  background: #fff;
}
:global(.iaw-quality-comment-modal--light .ant-modal-content),
:global(.iaw-quality-comment-modal--light .ant-modal-header),
:global(.iaw-quality-comment-modal--light .ant-modal-body) {
  border-color: var(--dm-border);
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
:global(.iaw-quality-comment-modal--light .ant-modal-title) {
  color: var(--dm-text);
}
:global(.iaw-quality-comment-modal--light .ant-modal-close) {
  color: #595959;
}
:global(.iaw-quality-comment-modal--light .iaw-quality-comment-form .ant-input),
:global(
  .iaw-quality-comment-modal--light
    .iaw-quality-comment-form
    .ant-input-textarea
    textarea
) {
  border-color: var(--dm-border) !important;
  background: #fff !important;
  color: #1f1f1f !important;
}
:global(
  .iaw-quality-comment-modal--light
    .iaw-quality-comment-form
    .ant-input::placeholder
),
:global(
  .iaw-quality-comment-modal--light
    .iaw-quality-comment-form
    .ant-input-textarea
    textarea::placeholder
) {
  color: #737373 !important;
}
:global(
  .iaw-quality-comment-modal--light
    .iaw-quality-comment-form
    .ant-form-item-label
    > label
),
:global(
  .iaw-quality-comment-modal--light .iaw-quality-comment-form .ant-radio-wrapper
) {
  color: #434343;
}
:global(.iaw-quality-comment-modal--light .ant-radio-checked .ant-radio-inner) {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
}
:global(.iaw-quality-comment-modal--light .iaw-quality-comment-footer button) {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
}
:global(
  .iaw-quality-comment-modal--light .iaw-quality-comment-footer button:hover
) {
  border-color: var(--dm-primary-hover);
  background: var(--dm-primary-hover);
}
.iaw-divider {
  width: 1px;
  height: 20px;
  flex-shrink: 0;
  margin: 0 2px;
  background: var(--iaw-card-border, #20314a);
}
.iaw-samples {
  flex-wrap: wrap;
  justify-self: center;
  gap: 8px;
}
// 使用业务容器宽度而非窗口断点，PRD 展开时同样能触发换行。
@container image-workbench (max-width: 1150px) {
  .iaw-header {
    height: auto;
    flex-shrink: 0;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    padding: 10px;
  }
  .iaw-samples {
    grid-column: 1 / -1;
    grid-row: 2;
  }
}
@container image-workbench (max-width: 650px) {
  .iaw-header {
    grid-template-columns: minmax(0, 1fr);
  }
  .iaw-header-tools {
    grid-row: 3;
    justify-self: center;
  }
}
.iaw-sample-input {
  box-sizing: border-box;
  width: 60px;
  height: 28px;
  flex-shrink: 0;
  padding: 0 8px;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-input-bg, #111c2d);
  color: var(--iaw-text-secondary, #b7c4d7);
  font-family: inherit;
  font-weight: 400;
  line-height: 26px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.iaw-sample-input:hover:not(:disabled),
.iaw-sample-input:focus {
  border-color: var(--dm-primary);
  box-shadow: none;
}
.iaw-sample-input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.iaw-sample-total {
  display: inline-flex;
  height: 28px;
  align-items: center;
  flex-shrink: 0;
  color: var(--iaw-text-secondary, #b7c4d7);
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.iaw-status {
  max-width: 210px;
  height: 30px;
  gap: 7px;
  color: var(--iaw-text-secondary, #b7c4d7);
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
}
.iaw-status-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #e6a325;
  box-shadow: 0 0 7px rgba(230, 163, 37, 0.7);
}
.iaw-status-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.iaw-status-dot--saved {
  background: #1668dc;
  box-shadow: 0 0 7px rgba(22, 104, 220, 0.7);
}
.iaw-workspace {
  position: relative;
  display: flex;
  min-height: 0;
  flex: 1;
  gap: 10px;
}
.iaw-stage-column {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 10px;
}

.image-annotation-workbench--light .iaw-header {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-card);
  box-shadow: none;
}

.image-annotation-workbench--light .iaw-samples button {
  border-color: var(--dm-border);
  background: var(--iaw-light-card);
  color: var(--iaw-light-text-secondary);
}

.image-annotation-workbench--light .iaw-samples button:hover:not(:disabled),
.image-annotation-workbench--light .iaw-samples button:focus-visible {
  border-color: var(--dm-primary);
  color: var(--dm-primary);
}

.image-annotation-workbench--light .iaw-divider {
  background: var(--iaw-light-border);
}

.image-annotation-workbench--light .iaw-status,
.image-annotation-workbench--light .iaw-mode,
.image-annotation-workbench--light .iaw-elapsed-time {
  color: var(--iaw-light-text-secondary);
}

.image-annotation-workbench--light .iaw-sample-input:hover:not(:disabled),
.image-annotation-workbench--light .iaw-sample-input:focus {
  border-color: var(--dm-primary) !important;
}

.image-annotation-workbench--light .iaw-sample-total {
  color: var(--iaw-light-text-secondary);
}

.image-annotation-workbench--light :deep(.annotation-canvas) {
  background: transparent;
  color: var(--dm-text);
}

.image-annotation-workbench--light :deep(.ac-stage) {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-background);
  box-shadow: none;
}

.image-annotation-workbench--light :deep(.annotation-timeline) {
  box-shadow: none;
  --atl-panel: var(--iaw-light-card);
  --atl-border: var(--iaw-light-border);
  --atl-text: var(--iaw-light-text-primary);
  --atl-muted: var(--iaw-light-text-secondary);
  --atl-disabled: var(--dm-text-disabled, #a5acad);
  --atl-control-border: var(--dm-border, #d9d9d9);
  --atl-gray: var(--dm-border);
  --atl-grid-border: var(--iaw-light-card);
  --atl-ruler: #fafafa;
  --atl-loaded: #e2e2e2;
  --atl-pointer: #000;
}

.image-annotation-workbench--light :deep(.ac-result--rectangle) {
  border-color: var(--ac-label-color, var(--dm-primary));
}

.image-annotation-workbench--light
  :deep(.ac-result--selected.ac-result--rectangle) {
  border-color: var(--ac-label-color, var(--dm-primary-active));
}
</style>
