<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { ConfigProvider, message } from "ant-design-vue";
import { i18n } from "@/locales";
import utils from "@/utils";
import { useUserStore } from "@/stores/user";
import {
  LeftOutlined,
  RightOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  RollbackOutlined,
  RedoOutlined,
  SaveOutlined,
  SendOutlined,
  UndoOutlined,
} from "@ant-design/icons-vue";

import AnnotationCanvas from "./components/AnnotationCanvas.vue";
import AnnotationResultPanel from "./components/AnnotationResultPanel.vue";
import AnnotationTimeline from "./components/AnnotationTimeline.vue";
import AnnotationWorkbenchTools from "./components/AnnotationWorkbenchTools.vue";
import AnnotationWorkbenchSettings from "./components/AnnotationWorkbenchSettings.vue";
import {
  IMAGE_ANNOTATION_SAMPLES,
  IMAGE_ANNOTATION_TIMELINE,
  createInitialImageAnnotationComments,
  createInitialImageAnnotationResults,
} from "./mock-data";
import { useAnnotationFrames } from "./useAnnotationFrames";
import { useAnnotationSequence } from "./useAnnotationSequence";
import { createSequence } from "./sequence";
import type {
  ImageAnnotationGeometry,
  ImageAnnotationResult,
  ImageAnnotationReview,
  ImageAnnotationTool,
} from "./types";
import { formatWorkbenchElapsedTime } from "./time";
import {
  readImageAnnotationMock,
  saveImageAnnotationMock,
  saveImageAnnotationDraft,
  readImageAnnotationPosition,
  saveImageAnnotationPosition,
  type ImageAnnotationSnapshot,
} from "@/api/image-annotation-mock";

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
// 页面及 Ant 控件共用点云字体；主题上下文同时覆盖挂载到 body 的浮层。
const workbenchTheme = {
  token: { fontFamily: "Avenir, Helvetica, Arial, sans-serif" },
};
const userStore = useUserStore();
const currentReviewer = computed(
  () => userStore.user?.userName || userStore.user?.loginName || "",
);
const isQualityMode = computed(() => route.name === "image-annotation-quality");
const activeTool = ref<ImageAnnotationTool | null>("move");
// 只切换画布文字展示，不改对象可见性及业务暂存数据。
const showCanvasLabels = ref(true);
const showMeasurement = ref(false);
const annotationCanvas = ref<InstanceType<typeof AnnotationCanvas>>();
const drawingTools = ref<HTMLElement>();
const initialPosition = readImageAnnotationPosition();
let initialFrame = initialPosition?.frame;
const currentSampleIndex = ref(
  Math.max(
    0,
    IMAGE_ANNOTATION_SAMPLES.findIndex(
      (sample) => sample.id === initialPosition?.sampleId,
    ),
  ),
);
const currentSample = computed(
  () => IMAGE_ANNOTATION_SAMPLES[currentSampleIndex.value]!,
);
const sampleId = computed(() => currentSample.value.id);
const {
  currentFrame,
  autoLoad,
  loadedFrames,
  resource,
  loading,
  failed,
  moveToFrame,
} = useAnnotationFrames(sampleId, IMAGE_ANNOTATION_TIMELINE.totalFrames);
const sequence = useAnnotationSequence(sampleId, currentFrame);
const {
  results,
  previousResults,
  nextResults,
  motionPaths,
  panelResults,
  selectedResultId,
  selectedResult,
  keyframes,
  interpolatedFrames,
  history,
  redoHistory,
  canInterpolate,
  isKeyframe,
  canToggleKeyframe,
} = sequence;
const comments = ref(createInitialImageAnnotationComments());
// 批注删除态按样本全部帧判断，不受当前帧投影及对象可见性影响。
const existingCommentTargetNames = computed(() => [
  ...new Set(
    [
      ...sequence.sequence.value.globals,
      ...sequence.sequence.value.tracks.flatMap((track) => [
        ...Object.values(track.keyframes),
        ...Object.values(track.interpolated),
      ]),
    ].map((result) => result.labelName ?? `${result.label}${result.order}`),
  ),
]);
const savedSnapshot = ref<ImageAnnotationSnapshot>();
let loadedSampleId: string | undefined;
let applyingSnapshot = false;
let draftSaveFailed = false;
const storageLoadFailed = ref(false);
const storageBusy = ref(false);
const qualityCommentOpen = ref(false);
const sampleCommentOpen = ref(false);
const sampleCommentOpinion = ref("");
const sampleCommentType = ref<"must-fix" | "suggestion">("must-fix");
const helpOpen = ref(false);
const settingsOpen = ref(false);
const timelineVisible = ref(false);
const overlayEnabled = ref(false);
const qualityCommentTargetId = ref<string>();
const qualityOpinion = ref("");
const qualityCommentType = ref<"must-fix" | "suggestion">("must-fix");
const rejectModalOpen = ref(false);
const rejectReason = ref("");
const rejectType = ref<"must-fix" | "suggestion">("must-fix");
const isSaved = ref(false);
const isResultPanelOpen = ref(true);
const resultPanel = ref<InstanceType<typeof AnnotationResultPanel>>();
const isLightTheme = ref(true);
const workbenchRoot = ref<HTMLElement>();
const elapsedSeconds = ref(0);
let elapsedStartedAt = 0;
let elapsedTimer: number | undefined;
let previousDocumentTitle = "";
const modeLabel = computed(() =>
  isQualityMode.value ? "审核模式" : "标注模式",
);
const elapsedTimeText = computed(() =>
  formatWorkbenchElapsedTime(elapsedSeconds.value),
);

// 轨迹采用不可变快照；同步暂存每次已提交编辑，刷新前无需等待防抖定时器。
watch(sequence.sequence, cacheCurrentDraft, { flush: "sync" });
watch([sampleId, currentFrame, storageBusy], cacheCurrentPosition);

/** 就绪后保存查看位置，不将加载过渡期的首帧覆盖上次定位。 */
function cacheCurrentPosition(): void {
  if (storageBusy.value || loadedSampleId !== sampleId.value) return;
  try {
    saveImageAnnotationPosition({
      sampleId: sampleId.value,
      frame: currentFrame.value,
    });
  } catch {
    if (!draftSaveFailed)
      message.error("工作台位置暂存失败，请检查浏览器存储空间");
    draftSaveFailed = true;
  }
}

/** 自动暂存编辑，样本加载或显式应用清除快照期间不写入过渡状态。 */
function cacheCurrentDraft(): void {
  if (
    storageBusy.value ||
    storageLoadFailed.value ||
    applyingSnapshot ||
    loadedSampleId !== sampleId.value
  )
    return;
  const snapshot: ImageAnnotationSnapshot = utils.cloneDeep({
    ...savedSnapshot.value,
    status: "draft",
    results: results.value,
    sequence: sequence.sequence.value,
    comments: comments.value,
  });
  try {
    saveImageAnnotationDraft(sampleId.value, snapshot);
    savedSnapshot.value = snapshot;
    draftSaveFailed = false;
  } catch {
    // 保留画布编辑供重试，只提示一次，避免连续拖拽产生重复错误消息。
    if (!draftSaveFailed)
      message.error("标注数据暂存失败，请检查浏览器存储空间");
    draftSaveFailed = true;
  }
}

/** 按页面进入时间刷新累计秒数，避免后台标签页降频造成计时丢失。 */
function updateElapsedTime(): void {
  elapsedSeconds.value = Math.floor((Date.now() - elapsedStartedAt) / 1000);
}

onMounted(() => {
  // 模式是本次界面状态；从审核地址重新进入也先回到默认标注模式。
  if (isQualityMode.value)
    void router.replace({ name: "image-annotation-workbench" });
  // 独立打开的设计器使用专属标签名，离开时恢复平台标题。
  previousDocumentTitle = document.title;
  document.title = t("imageAnnotationWorkbench.tabTitle");
  void loadCurrentSample();
  elapsedStartedAt = Date.now();
  updateElapsedTime();
  elapsedTimer = window.setInterval(updateElapsedTime, 1000);
  document.addEventListener("keydown", handleToolShortcut);
});

onBeforeUnmount(() => {
  document.title = previousDocumentTitle;
  if (elapsedTimer !== undefined) window.clearInterval(elapsedTimer);
  document.removeEventListener("keydown", handleToolShortcut);
});

watch(isQualityMode, () => {
  // 切换模式后回到移动工具，进入标注模式时由用户主动选择绘制工具。
  activeTool.value = "move";
  clearObjectSelection();
  handleSampleCommentClose();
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
  syncQualityCommentDraft(undefined);
}

const canGoPrevious = computed(() => currentSampleIndex.value > 0);
const canGoNext = computed(
  () => currentSampleIndex.value < IMAGE_ANNOTATION_SAMPLES.length - 1,
);
const totalSamples = IMAGE_ANNOTATION_SAMPLES.length;
const inputSample = ref<string | number>(currentSampleIndex.value + 1);
// 前后按钮、提交跳转及序号输入共用当前位置，始终回填实际样本序号。
watch(currentSampleIndex, (index) => {
  inputSample.value = index + 1;
});

/** 关联跨帧对象或创建独立轨迹，不兼容的图元给出明确反馈。 */
function handleCreateResult(
  result: Omit<ImageAnnotationResult, "id" | "order">,
): void {
  if (isQualityMode.value || loading.value || failed.value) return;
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
  selectedResultId.value = resultId || undefined;
  syncQualityCommentDraft(resultId || undefined);
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result) void resultPanel.value?.focusResult(result, { openDetail });
}

/** 保留当前页签和面板显隐；审核批注定位时可显式打开属性。 */
function handleCanvasResultSelect(resultId: string, openDetail = false): void {
  selectedResultId.value = resultId || undefined;
  syncQualityCommentDraft(resultId || undefined);
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result)
    void resultPanel.value?.focusResult(result, {
      preserveTab: true,
      openDetail,
    });
}

/** 从审核评论定位标注对象；对象不存在时保持当前焦点并给出提示。 */
function handleCommentSelect(labelName: string): void {
  // 样本批注针对整张图片，不关联画布对象。
  if (labelName === t("imageAnnotationWorkbench.sampleName")) return;
  const result = panelResults.value.find(
    (item) => (item.labelName ?? `${item.label}${item.order}`) === labelName,
  );
  if (!result) {
    message.warning("标签对象已被删除");
    return;
  }
  handleCanvasResultSelect(result.id, true);
}

/** 根据当前审核批次装载对象已有批注，切换对象时清空无关草稿。 */
function syncQualityCommentDraft(resultId: string | undefined): void {
  qualityCommentTargetId.value = resultId;
  const activeReviewId = savedSnapshot.value?.activeReview?.id;
  const target = results.value.find((result) => result.id === resultId);
  const comment = comments.value
    .filter(
      (item) =>
        item.review?.id === activeReviewId &&
        item.labelName ===
          (target?.labelName ??
            (target ? `${target.label}${target.order}` : "")),
    )
    .at(-1);
  qualityOpinion.value = comment?.reason ?? "";
  qualityCommentType.value = comment?.type ?? "must-fix";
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
  if (isQualityMode.value || storageBusy.value) return;
  if (sequence.deleteResult(resultId)) isSaved.value = false;
}

/** 时间轴完成二次确认后删除指定对象全部帧，繁忙及审核期间保持只读。 */
function handleTrackDelete(resultId: string): void {
  if (
    isQualityMode.value ||
    storageBusy.value ||
    storageLoadFailed.value ||
    loading.value ||
    failed.value
  )
    return;
  if (sequence.deleteTrack(resultId)) isSaved.value = false;
}

/** 写入对象属性面板的字段变化，并保留一次可撤销快照。 */
function handleResultUpdate(patch: Partial<ImageAnnotationResult>): void {
  if (!selectedResultId.value || isQualityMode.value) return;
  sequence.updateResult(selectedResultId.value, patch);
  isSaved.value = false;
}

/** 画布释放拖拽后只提交当前帧的几何，审核及未就绪资源不允许编辑。 */
function handleGeometryUpdate(
  id: string,
  geometry: ImageAnnotationGeometry,
): void {
  if (
    isQualityMode.value ||
    activeTool.value !== "move" ||
    loading.value ||
    failed.value
  )
    return;
  if (sequence.updateGeometry(id, geometry)) isSaved.value = false;
}

/** 使用最近快照撤回一次编辑，空历史时不执行任何变化。 */
function handleUndo(): void {
  if (isQualityMode.value) return;
  sequence.undo();
  isSaved.value = false;
}

/** 恢复最近撤回的编辑，保持撤回与恢复之间的双向历史。 */
function handleRedo(): void {
  if (isQualityMode.value) return;
  sequence.redo();
  isSaved.value = false;
}

/** 恢复当前样本的已保存数据；撤回历史不跨样本串用。 */
async function loadCurrentSample(): Promise<void> {
  loadedSampleId = undefined;
  storageBusy.value = true;
  history.value = [];
  redoHistory.value = [];
  selectedResultId.value = undefined;
  try {
    const snapshot = await readImageAnnotationMock(currentSample.value.id);
    sequence.restore(snapshot.sequence ?? createSequence(snapshot.results));
    comments.value = snapshot.comments;
    savedSnapshot.value = snapshot;
    storageLoadFailed.value = false;
    isSaved.value = snapshot.status !== "draft";
    if (initialFrame !== undefined) {
      const frame = initialFrame;
      initialFrame = undefined;
      await moveToFrame(frame);
    }
    loadedSampleId = sampleId.value;
  } catch {
    // 不展示其他样本或种子数据，禁止后续保存覆盖损坏缓存。
    sequence.restore(createSequence([]));
    comments.value = [];
    savedSnapshot.value = undefined;
    storageLoadFailed.value = true;
    isSaved.value = false;
    message.error(t("common.mockLoadFailed"));
  } finally {
    storageBusy.value = false;
  }
}

/** 先持久化再更新已保存状态；失败保留当前输入，允许释放空间后重试。 */
async function persistCurrentSample(
  patch: Partial<ImageAnnotationSnapshot>,
): Promise<boolean> {
  if (storageBusy.value) return false;
  if (storageLoadFailed.value) {
    message.error(t("common.mockLoadFailed"));
    return false;
  }
  const snapshot: ImageAnnotationSnapshot = utils.cloneDeep({
    ...savedSnapshot.value,
    status: savedSnapshot.value?.status === "submitted" ? "submitted" : "saved",
    results: results.value,
    sequence: sequence.sequence.value,
    comments: comments.value,
    ...patch,
  });
  storageBusy.value = true;
  try {
    await saveImageAnnotationMock(currentSample.value.id, snapshot);
    savedSnapshot.value = snapshot;
    comments.value = snapshot.comments;
    // 文件写入期间继续编辑的内容仍需保存，不能把更新后的草稿误标为已保存。
    isSaved.value =
      JSON.stringify(sequence.sequence.value) ===
      JSON.stringify(snapshot.sequence);
    return true;
  } catch {
    message.error(t("common.mockSaveFailed"));
    return false;
  } finally {
    storageBusy.value = false;
  }
}

/** 显式保存当前样本标注结果、属性与批注，成功后反馈。 */
async function handleSave(): Promise<void> {
  if (!(await persistCurrentSample({ status: "saved" }))) return;
  message.success("标注结果已保存");
}

/** 暂存提交结果后进入下一样本；末尾保留当前样本并提示题目已结束。 */
async function handleSubmit(): Promise<void> {
  if (!(await persistCurrentSample({ status: "submitted" }))) return;
  // 最后一个样本仍需保存提交状态，但不能循环回到首个样本。
  if (!canGoNext.value) {
    message.info("没有更多的题目了");
    return;
  }
  message.success("提交成功");
  await handleSampleMove(1);
}

/** 审核模式下标记当前样本为驳回结果。 */
function handleReject(): void {
  rejectModalOpen.value = true;
}

/** 关闭驳回原因弹窗并清理临时输入。 */
function handleRejectClose(): void {
  rejectModalOpen.value = false;
  rejectReason.value = "";
  rejectType.value = "must-fix";
}

/** 保存当前样本的驳回原因和类型，存储失败保留弹窗。 */
async function handleRejectConfirm(): Promise<void> {
  if (
    !(await persistCurrentSample({
      activeReview: undefined,
      review: {
        decision: "reject",
        reason: rejectReason.value,
        type: rejectType.value,
      },
    }))
  )
    return;
  message.warning("样本已驳回");
  handleRejectClose();
}

/** 保存当前样本的通过结论后再给出操作反馈。 */
async function handlePass(): Promise<void> {
  if (
    !(await persistCurrentSample({
      activeReview: undefined,
      review: { decision: "pass", reason: "", type: "must-fix" },
    }))
  )
    return;
  message.success("样本已通过");
}

/** 在有效范围内切换样本，不让下标越过首尾边界。 */
function handleInterpolate(): void {
  if (isQualityMode.value || storageBusy.value) return;
  sequence.interpolate();
  isSaved.value = false;
}

/** 显式标记关键帧并将变化留在待保存草稿中。 */
function handleKeyframeChange(enabled: boolean): void {
  if (isQualityMode.value || storageBusy.value) return;
  sequence.setKeyframe(enabled);
  isSaved.value = false;
}

/** 在有效范围内切换样本，不让下标越过首尾边界。 */
async function handleSampleMove(step: number): Promise<void> {
  if (storageBusy.value) return;
  const nextIndex = currentSampleIndex.value + step;
  if (nextIndex < 0 || nextIndex >= IMAGE_ANNOTATION_SAMPLES.length) return;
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
      Math.min(totalSamples - 1, Math.floor(value) - 1),
    );
    // 回车后的失焦可能再次确认，只有位置变化才请求样本。
    if (index !== currentSampleIndex.value)
      void handleSampleMove(index - currentSampleIndex.value);
  }
  inputSample.value = currentSampleIndex.value + 1;
}

/** 绘制工具再次点击时重开配置；其余工具继续沿用启用及取消规则。 */
function handleToolChange(tool: ImageAnnotationTool): void {
  if (tool !== "move" && tool !== "rectangle" && tool !== "polygon") return;
  if (
    activeTool.value === tool &&
    (tool === "rectangle" || tool === "polygon")
  ) {
    annotationCanvas.value?.openToolPanel();
    return;
  }
  activeTool.value = activeTool.value === tool ? null : tool;
}

/** 拖放仅启用当前开放的移动、矩形和多边形工具。 */
function handleToolDrop(tool: ImageAnnotationTool): void {
  if (tool === "move") clearObjectSelection();
  if (tool === "move" || tool === "rectangle" || tool === "polygon")
    activeTool.value = tool;
}

/** 视图切换两种模式共用；工具及删除仅标注可用，输入和弹窗优先处理按键。 */
function handleToolShortcut(event: KeyboardEvent): void {
  if (
    event.defaultPrevented ||
    event.repeat ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    qualityCommentOpen.value ||
    sampleCommentOpen.value ||
    rejectModalOpen.value ||
    helpOpen.value ||
    settingsOpen.value
  )
    return;
  const target = event.target;
  if (event.key === "Escape") {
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
  if (isQualityMode.value) return;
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

/** 点击审核画布中的标注对象后打开审核批注表单。 */
function handleQualityComment(resultId: string): void {
  qualityCommentTargetId.value = resultId;
  syncQualityCommentDraft(resultId);
  qualityCommentOpen.value = true;
}

/** 将属性面板中的批注字段写入当前审核对象草稿。 */
function handleQualityCommentUpdate(patch: {
  reason?: string;
  type?: "must-fix" | "suggestion";
}): void {
  if (patch.reason !== undefined) qualityOpinion.value = patch.reason;
  if (patch.type !== undefined) qualityCommentType.value = patch.type;
}

/** 关闭审核批注弹窗并清理当前临时表单状态。 */
function handleQualityCommentClose(): void {
  qualityCommentOpen.value = false;
  qualityCommentTargetId.value = undefined;
  qualityOpinion.value = "";
  qualityCommentType.value = "must-fix";
}

/** 对象和样本共用审核批次；同批次同名称更新，历史记录保持原样。 */
async function persistReviewComment(
  targetLabelName: string,
  reason: string,
  type: "must-fix" | "suggestion",
): Promise<boolean> {
  if (storageBusy.value) return false;
  const reviewer = currentReviewer.value;
  const previousReview = savedSnapshot.value?.activeReview;
  // 同一审核人继续当前批次；通过、驳回或审核人切换后使用新的独立 ID。
  const review: ImageAnnotationReview =
    previousReview && previousReview.reviewer === reviewer
      ? previousReview
      : {
          id: `review-${utils.createUUID()}`,
          createdAt: new Date().toISOString(),
          reviewer,
        };
  const canUpdateExisting = Boolean(
    previousReview && previousReview.reviewer === reviewer,
  );
  const existingComment =
    canUpdateExisting && previousReview
      ? comments.value.find(
          (comment) =>
            comment.review?.id === previousReview.id &&
            comment.labelName === targetLabelName,
        )
      : undefined;
  const nextComments = [
    ...comments.value.filter(
      (comment) =>
        !canUpdateExisting ||
        !(
          comment.review?.id === previousReview.id &&
          comment.labelName === targetLabelName
        ),
    ),
    {
      id: existingComment?.id ?? `comment-${utils.createUUID()}`,
      order:
        existingComment?.order ??
        comments.value.reduce(
          (maximum, comment) => Math.max(maximum, comment.order),
          0,
        ) + 1,
      labelName: targetLabelName,
      reason,
      type,
      review,
    },
  ];
  return persistCurrentSample({ comments: nextComments, activeReview: review });
}

/** 保存对象批注成功后同步属性草稿并打开审核卡片。 */
async function handleQualityCommentSave(): Promise<void> {
  const target = results.value.find(
    (result) => result.id === qualityCommentTargetId.value,
  );
  if (!target) return;
  if (
    !(await persistReviewComment(
      target.labelName ?? `${target.label}${target.order}`,
      qualityOpinion.value,
      qualityCommentType.value,
    ))
  )
    return;
  message.success("审核批注已保存");
  syncQualityCommentDraft(target.id);
  qualityCommentOpen.value = false;
  resultPanel.value?.openComments();
}

/** 无需选择标注对象，打开样本批注并回填本轮已有内容。 */
function handleSampleCommentOpen(): void {
  if (!isQualityMode.value || storageBusy.value) return;
  const review = savedSnapshot.value?.activeReview;
  const comment =
    review?.reviewer === currentReviewer.value
      ? comments.value.find(
          (item) =>
            item.review?.id === review.id &&
            item.labelName === t("imageAnnotationWorkbench.sampleName"),
        )
      : undefined;
  sampleCommentOpinion.value = comment?.reason ?? "";
  sampleCommentType.value = comment?.type ?? "must-fix";
  sampleCommentOpen.value = true;
}

/** 取消样本批注仅清空弹窗草稿，不改变已保存的审核记录。 */
function handleSampleCommentClose(): void {
  if (storageBusy.value) return;
  sampleCommentOpen.value = false;
  sampleCommentOpinion.value = "";
  sampleCommentType.value = "must-fix";
}

/** 保存整张样本的审核意见；失败时保留输入以便重试。 */
async function handleSampleCommentSave(): Promise<void> {
  if (!isQualityMode.value || storageBusy.value) return;
  if (
    !(await persistReviewComment(
      t("imageAnnotationWorkbench.sampleName"),
      sampleCommentOpinion.value,
      sampleCommentType.value,
    ))
  )
    return;
  message.success(t("imageAnnotationWorkbench.sampleCommentSaved"));
  handleSampleCommentClose();
  resultPanel.value?.openComments();
}

/** 仅允许审核删除审核中卡片的批注，保存失败时保留原列表。 */
async function handleCommentDelete(commentId: string): Promise<void> {
  if (!isQualityMode.value || storageBusy.value) return;
  const activeReviewId = savedSnapshot.value?.activeReview?.id;
  // 历史卡片始终只读；过期事件和当前卡片删除完毕后均不能删除历史批注。
  if (
    !activeReviewId ||
    !comments.value.some(
      (comment) =>
        comment.id === commentId && comment.review?.id === activeReviewId,
    )
  )
    return;
  const nextComments = comments.value.filter(
    (comment) => comment.id !== commentId,
  );
  // 过期按钮或无效 ID 不触发保存，防止多余写入。
  if (nextComments.length === comments.value.length) return;
  await persistCurrentSample({ comments: nextComments });
}

/** 配置开关切换工作台模式，保留当前样本及画布状态。 */
function handleQualityModeChange(enabled: boolean): void {
  if (storageBusy.value || enabled === isQualityMode.value) return;
  void router.push({
    name: enabled ? "image-annotation-quality" : "image-annotation-workbench",
  });
}

/** 一并暂存空标注和初始审核批注，成功后应用，失败保留当前样本原数据。 */
async function handleClearData(): Promise<void> {
  if (storageBusy.value || storageLoadFailed.value) return;
  const emptyResults = createInitialImageAnnotationResults();
  const saved = await persistCurrentSample({
    sequence: createSequence(emptyResults),
    results: emptyResults,
    comments: createInitialImageAnnotationComments(),
    // 清除后从初始审核卡片重新开始，避免沿用之前的审核批次及结论。
    activeReview: undefined,
    review: undefined,
    status: "saved",
  });
  if (!saved) return;
  applyingSnapshot = true;
  sequence.clearResults();
  applyingSnapshot = false;
  overlayEnabled.value = false;
  isSaved.value = true;
  handleQualityCommentClose();
  message.success("当前样本标注数据已清除");
}

/** 将工具拖拽数据写入浏览器原生拖放上下文，供画布接收。 */
function handleToolDragStart(
  event: DragEvent,
  tool: ImageAnnotationTool,
): void {
  if (tool !== "move" && tool !== "rectangle" && tool !== "polygon") {
    event.preventDefault();
    return;
  }
  event.dataTransfer?.setData("application/x-image-tool", tool);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
}
</script>

<template>
  <ConfigProvider :theme="workbenchTheme">
    <main
      ref="workbenchRoot"
      class="image-annotation-workbench"
      :class="{ 'image-annotation-workbench--light': isLightTheme }"
      :aria-busy="storageBusy"
    >
      <header class="iaw-header">
        <div class="iaw-actions">
          <div class="iaw-status">
            <span
              :class="{ 'iaw-status-dot--saved': isSaved }"
              class="iaw-status-dot"
            /><span class="iaw-status-label">{{
              isSaved ? "已保存" : "未保存"
            }}</span>
          </div>
          <span class="iaw-divider" />
          <span class="iaw-mode" :class="{ 'iaw-mode--review': isQualityMode }">
            <span class="iaw-mode-dot" aria-hidden="true" />{{ modeLabel }}
          </span>
          <span class="iaw-divider" />
          <time class="iaw-elapsed-time" aria-label="本次作业时长">
            {{ elapsedTimeText }}
          </time>
        </div>
        <div class="iaw-samples">
          <button
            type="button"
            class="font-sm"
            :aria-label="
              t('imageAnnotationWorkbench.sampleNavigation.previous')
            "
            :title="t('imageAnnotationWorkbench.sampleNavigation.previous')"
            :disabled="!canGoPrevious || storageBusy"
            @click="handleSampleMove(-1)"
          >
            <LeftOutlined aria-hidden="true" />
          </button>
          <a-input
            v-model:value="inputSample"
            class="iaw-sample-input font-sm"
            inputmode="numeric"
            :aria-label="t('imageAnnotationWorkbench.sampleNavigation.current')"
            :title="currentSample.name"
            :disabled="storageBusy"
            @press-enter="handleSampleInputCommit"
            @blur="handleSampleInputCommit"
          />
          <span class="iaw-sample-total font-sm">/ {{ totalSamples }}</span>
          <button
            type="button"
            class="font-sm"
            :aria-label="t('imageAnnotationWorkbench.sampleNavigation.next')"
            :title="t('imageAnnotationWorkbench.sampleNavigation.next')"
            :disabled="!canGoNext || storageBusy"
            @click="handleSampleMove(1)"
          >
            <RightOutlined aria-hidden="true" />
          </button>
        </div>
        <div class="iaw-header-tools">
          <button
            v-if="!isQualityMode"
            type="button"
            class="iaw-header-icon"
            :disabled="!history.length"
            aria-label="撤回"
            title="撤回"
            @click="handleUndo"
          >
            <UndoOutlined />
          </button>
          <button
            v-if="!isQualityMode"
            type="button"
            class="iaw-header-icon"
            :disabled="!redoHistory.length"
            aria-label="恢复"
            title="恢复"
            @click="handleRedo"
          >
            <RedoOutlined />
          </button>
          <template v-if="!isQualityMode">
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="storageBusy"
              aria-label="保存"
              title="保存"
              @click="handleSave"
            >
              <SaveOutlined />
            </button>
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="storageBusy"
              aria-label="提交"
              title="提交"
              @click="handleSubmit"
            >
              <SendOutlined />
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="storageBusy"
              aria-label="驳回"
              title="驳回"
              @click="handleReject"
            >
              <RollbackOutlined />
            </button>
            <button
              type="button"
              class="iaw-header-icon"
              :disabled="storageBusy"
              aria-label="通过"
              title="通过"
              @click="handlePass"
            >
              <CheckCircleOutlined />
            </button>
          </template>
          <button
            type="button"
            class="iaw-theme-switch"
            :aria-label="isLightTheme ? '切换到夜间主题' : '切换到日间主题'"
            :title="isLightTheme ? '夜间主题' : '日间主题'"
            @click="isLightTheme = !isLightTheme"
          >
            <BulbOutlined />
          </button>
          <AnnotationWorkbenchTools
            :light="isLightTheme"
            @help-open-change="helpOpen = $event"
          />
        </div>
      </header>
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
          <template v-if="!isQualityMode">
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
              draggable="false"
              disabled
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
              draggable="false"
              disabled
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
              disabled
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
              draggable="false"
              disabled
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
          </template>
          <AnnotationWorkbenchSettings
            :light="isLightTheme"
            :quality-mode="isQualityMode"
            :timeline-visible="timelineVisible"
            :busy="storageBusy || storageLoadFailed || loading"
            @quality-mode-change="handleQualityModeChange"
            @timeline-change="timelineVisible = $event"
            @clear-data="handleClearData"
            @open-change="settingsOpen = $event"
          />
        </aside>
        <div class="iaw-stage-column">
          <AnnotationCanvas
            ref="annotationCanvas"
            :key="sampleId"
            :show-labels="showCanvasLabels"
            :show-measurement="showMeasurement"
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
            :loading="loading"
            :load-failed="failed"
            :selected-result-id="selectedResultId"
            :readonly="isQualityMode"
            :result-panel-open="isResultPanelOpen"
            @retry="moveToFrame(currentFrame)"
            @create="handleCreateResult"
            @select="handleCanvasResultSelect"
            @transform="handleGeometryUpdate"
            @tool-drop="handleToolDrop"
          />
          <AnnotationTimeline
            v-if="timelineVisible"
            :key="currentSample.id"
            :light="isLightTheme"
            :total-frames="IMAGE_ANNOTATION_TIMELINE.totalFrames"
            :loaded-frames="loadedFrames"
            :current-frame="currentFrame"
            :auto-load="autoLoad"
            :selected-result="selectedResult"
            :keyframes="keyframes"
            :interpolated-frames="interpolatedFrames"
            :can-interpolate="canInterpolate"
            :is-keyframe="isKeyframe"
            :can-toggle-keyframe="canToggleKeyframe"
            :delete-disabled="storageBusy || storageLoadFailed"
            :loading="loading"
            :load-failed="failed"
            :overlay="overlayEnabled"
            :readonly="isQualityMode"
            :result-panel-open="isResultPanelOpen"
            @frame-change="moveToFrame"
            @auto-load-change="autoLoad = $event"
            @interpolate="handleInterpolate"
            @overlay-change="overlayEnabled = $event"
            @keyframe-change="handleKeyframeChange"
            @delete-track="handleTrackDelete"
          />
        </div>
        <AnnotationResultPanel
          ref="resultPanel"
          :light="isLightTheme"
          :canvas-element="annotationCanvas?.element"
          :results="panelResults"
          :comments="comments"
          :existing-result-names="existingCommentTargetNames"
          :is-quality-mode="isQualityMode"
          :active-review-id="savedSnapshot?.activeReview?.id"
          :current-reviewer="currentReviewer"
          :storage-busy="storageBusy"
          :selected-result-id="selectedResultId"
          :quality-comment="{
            reason: qualityOpinion,
            type: qualityCommentType,
          }"
          @select="handleResultSelect"
          @panel-open-change="isResultPanelOpen = $event"
          @quality-comment="handleQualityComment"
          @quality-comment-update="handleQualityCommentUpdate"
          @quality-comment-save="handleQualityCommentSave"
          @sample-comment="handleSampleCommentOpen"
          @comment-select="handleCommentSelect"
          @delete-comment="handleCommentDelete"
          @delete-result="handleResultDelete"
          @visibility-change="handleVisibilityChange"
          @group-visibility-change="handleGroupVisibilityChange"
          @update-result="handleResultUpdate"
        />
      </section>
      <a-modal
        :open="sampleCommentOpen"
        :title="t('imageAnnotationWorkbench.sampleComment')"
        :ok-text="t('imageAnnotationWorkbench.saveComment')"
        :cancel-text="t('common.cancel')"
        :confirm-loading="storageBusy"
        :cancel-button-props="{ disabled: storageBusy }"
        :closable="!storageBusy"
        :mask-closable="!storageBusy"
        :keyboard="!storageBusy"
        :wrap-class-name="`iaw-sample-comment-modal iaw-quality-comment-modal${isLightTheme ? ' iaw-quality-comment-modal--light' : ''}`"
        centered
        @ok="handleSampleCommentSave"
        @cancel="handleSampleCommentClose"
      >
        <a-form layout="vertical" class="iaw-quality-comment-form">
          <a-form-item :label="t('imageAnnotationWorkbench.commentContent')">
            <a-textarea
              v-model:value="sampleCommentOpinion"
              :rows="1"
              :disabled="storageBusy"
              :placeholder="t('imageAnnotationWorkbench.commentPlaceholder')"
            />
          </a-form-item>
          <a-form-item :label="t('imageAnnotationWorkbench.commentType')">
            <a-radio-group
              v-model:value="sampleCommentType"
              :disabled="storageBusy"
            >
              <a-radio value="must-fix">{{
                t("imageAnnotationWorkbench.mustFix")
              }}</a-radio>
              <a-radio value="suggestion">{{
                t("imageAnnotationWorkbench.suggestion")
              }}</a-radio>
            </a-radio-group>
          </a-form-item>
        </a-form>
      </a-modal>
      <a-modal
        :open="qualityCommentOpen"
        title="审核批注"
        :footer="null"
        :wrap-class-name="`iaw-quality-comment-modal${isLightTheme ? ' iaw-quality-comment-modal--light' : ''}`"
        centered
        @cancel="handleQualityCommentClose"
      >
        <a-form layout="vertical" class="iaw-quality-comment-form">
          <a-form-item label="批注内容">
            <a-textarea
              v-model:value="qualityOpinion"
              :rows="1"
              placeholder="请输入批注内容"
            />
          </a-form-item>
          <a-form-item label="批注类型">
            <a-radio-group v-model:value="qualityCommentType">
              <a-radio value="must-fix">必须修改</a-radio>
              <a-radio value="suggestion">建议修改</a-radio>
            </a-radio-group>
          </a-form-item>
          <div class="iaw-quality-comment-footer">
            <button
              type="button"
              :disabled="storageBusy"
              @click="handleQualityCommentSave"
            >
              保存
            </button>
          </div>
        </a-form>
      </a-modal>
      <a-modal
        :open="rejectModalOpen"
        title="驳回原因"
        :footer="null"
        :wrap-class-name="`iaw-quality-comment-modal${isLightTheme ? ' iaw-quality-comment-modal--light' : ''}`"
        centered
        @cancel="handleRejectClose"
      >
        <a-form layout="vertical" class="iaw-quality-comment-form">
          <a-form-item label="驳回原因">
            <a-textarea
              v-model:value="rejectReason"
              :rows="1"
              placeholder="请输入驳回原因"
            />
          </a-form-item>
          <a-form-item label="意见类型">
            <a-radio-group v-model:value="rejectType">
              <a-radio value="must-fix">必须修改</a-radio>
              <a-radio value="suggestion">建议修改</a-radio>
            </a-radio-group>
          </a-form-item>
          <div class="iaw-quality-comment-footer">
            <button
              type="button"
              :disabled="storageBusy"
              @click="handleRejectConfirm"
            >
              确认
            </button>
          </div>
        </a-form>
      </a-modal>
    </main>
  </ConfigProvider>
</template>

<style scoped lang="less">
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
.iaw-tools {
  box-sizing: border-box;
  display: flex;
  width: 54px;
  flex: 0 0 54px;
  flex-direction: column;
  align-items: center;
  // 与点云工具栏实际渲染的按钮间隙一致。
  gap: 10px;
  overflow-y: auto;
  padding: 8px 0;
  border: 1px solid var(--iaw-card-border, #20314a);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--iaw-card-bg, #0b1220);
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
}
.iaw-tools button {
  box-sizing: border-box;
  display: flex;
  width: 36px;
  height: 36px;
  min-height: 36px;
  flex-shrink: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--iaw-tool-text, #a7b5c9);
  cursor: pointer;
}
.iaw-tools button:disabled {
  color: var(--iaw-text-disabled, #4f5d72);
  cursor: not-allowed;
  opacity: 0.45;
}
.iaw-tool-icon {
  display: block;
  width: 21px;
  height: 21px;
  background: currentColor;
  mask-position: center;
  mask-repeat: no-repeat;
  mask-size: contain;
  -webkit-mask-position: center;
  -webkit-mask-repeat: no-repeat;
  -webkit-mask-size: contain;
}
.iaw-tool-icon--move {
  mask-image: url("../../assets/image-annotation-tools/move.png");
  -webkit-mask-image: url("../../assets/image-annotation-tools/move.png");
}
.iaw-tool-icon--rectangle {
  mask-image: url("../../assets/image-annotation-tools/rectangle.png");
  -webkit-mask-image: url("../../assets/image-annotation-tools/rectangle.png");
}
.iaw-tool-icon--cuboid {
  width: 22px;
  height: 22px;
  mask-image: url("../../assets/image-annotation-tools/cuboid.png");
  -webkit-mask-image: url("../../assets/image-annotation-tools/cuboid.png");
}
.iaw-tool-icon--polygon {
  mask-image: url("../../assets/image-annotation-tools/polygon.png");
  -webkit-mask-image: url("../../assets/image-annotation-tools/polygon.png");
}
.iaw-tool-icon--line {
  mask-image: url("../../assets/image-annotation-tools/line.png");
  -webkit-mask-image: url("../../assets/image-annotation-tools/line.png");
}
.iaw-tool-icon--skeleton-point {
  mask-image: url("../../assets/image-annotation-tools/skeleton-point.png");
  -webkit-mask-image: url("../../assets/image-annotation-tools/skeleton-point.png");
}
.iaw-tool-icon--point {
  mask-image: url("../../assets/image-annotation-tools/point.png");
  -webkit-mask-image: url("../../assets/image-annotation-tools/point.png");
}
.iaw-tools .iaw-tool--active {
  border-color: var(--dm-primary);
  background: color-mix(
    in srgb,
    var(--dm-primary) 20%,
    var(--iaw-card-bg, #0b1220)
  );
  color: var(--dm-primary-hover);
  box-shadow: inset 0 0 18px
    color-mix(in srgb, var(--dm-primary) 8%, transparent);
}
// 点云深色卡片内的分区、输入及交互状态；浅色主题继续使用下方既有规则。
.image-annotation-workbench:not(.image-annotation-workbench--light) {
  .iaw-tools .iaw-tool--active {
    border-color: #2f72f6;
    background: #2f72f6;
    color: #fff;
    box-shadow: none;
  }
  .iaw-tools button:hover:not(:disabled):not(.iaw-tool--active) {
    border-color: #1e3b5d;
    background: #101c2d;
    color: var(--iaw-text-hover);
  }
  :deep(.arp-content),
  :deep(.arp-global-group) {
    background: var(--iaw-card-bg);
  }
  :deep(.adp-form),
  :deep(.adp-quality-comment-section) {
    background: var(--iaw-section-bg);
  }
  :deep(.arp-result--selected) {
    border-color: #2e8cf0;
    background: #12345a;
    color: #fff;
  }
  :deep(.arp-result:hover:not(.arp-result--selected)) {
    background: var(--iaw-hover-bg);
  }
  :deep(.adp-form .ant-input),
  :deep(.adp-form .ant-select-selector),
  :deep(.adp-form .ant-select-disabled .ant-select-selector) {
    border-color: var(--iaw-control-border);
    background: var(--iaw-input-bg);
    color: var(--iaw-text);
  }
  :deep(.adp-form .ant-radio-wrapper),
  :deep(.adp-form .ant-checkbox-wrapper),
  :deep(.adp-form .ant-radio-wrapper-disabled span),
  :deep(.adp-form .ant-checkbox-wrapper-disabled span),
  :deep(.adp-form .ant-select-selection-item) {
    color: var(--iaw-text-secondary);
  }
  :deep(.adp-form .ant-input::placeholder),
  :deep(.adp-form .ant-select-arrow) {
    color: var(--iaw-text-muted);
  }
  :deep(.adp-form .ant-radio-inner),
  :deep(.adp-form .ant-checkbox-inner) {
    border-color: var(--iaw-control-border);
    background: var(--iaw-input-bg);
  }
  :deep(.adp-form .ant-radio-checked .ant-radio-inner),
  :deep(.adp-form .ant-checkbox-checked .ant-checkbox-inner) {
    border-color: #2f72f6;
    background: #2f72f6;
  }
  :deep(.adp-form .ant-radio-checked .ant-radio-inner::after) {
    background: #fff;
  }
}
.image-annotation-workbench--light {
  --iaw-light-card: #fff;
  --iaw-light-border: #f0f0f0;
  --iaw-light-background: #f5f7fb;
  --iaw-light-text-primary: #1f1f1f;
  --iaw-light-text-secondary: #434343;
  --iaw-light-text-muted: #595959;
  --iaw-light-text-disabled: #8c8c8c;

  background: var(--iaw-light-background);
  color: var(--iaw-light-text-primary);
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
.image-annotation-workbench--light .iaw-sample-input,
.image-annotation-workbench--light .iaw-header-icon,
.image-annotation-workbench--light .iaw-theme-switch,
.image-annotation-workbench--light :deep(.arp-sample-comment) {
  border-color: var(--dm-border) !important;
  background: var(--iaw-light-card) !important;
  color: var(--iaw-light-text-secondary) !important;
}
.image-annotation-workbench--light .iaw-header-icon:hover:not(:disabled),
.image-annotation-workbench--light .iaw-header-icon:focus-visible,
.image-annotation-workbench--light .iaw-theme-switch:hover,
.image-annotation-workbench--light .iaw-theme-switch:focus-visible,
.image-annotation-workbench--light
  :deep(.arp-sample-comment:hover:not(:disabled)),
.image-annotation-workbench--light :deep(.arp-sample-comment:focus-visible) {
  border-color: var(--dm-primary) !important;
  color: var(--dm-primary) !important;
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
.image-annotation-workbench--light .iaw-tools {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-card);
  box-shadow: none;
}
.image-annotation-workbench--light .iaw-tools button {
  color: var(--iaw-light-text-muted);
}
.image-annotation-workbench--light
  .iaw-tools
  button:not(:disabled)
  .iaw-tool-icon {
  background: #000;
}
.image-annotation-workbench--light .iaw-tools button:disabled {
  color: var(--iaw-light-text-disabled);
  opacity: 0.55;
}
.image-annotation-workbench--light .iaw-tools .iaw-tool--active {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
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
  background: color-mix(
    in srgb,
    var(--ac-label-color, var(--dm-primary)) 8%,
    transparent
  );
}
.image-annotation-workbench--light :deep(.ac-result span) {
  background: var(--ac-label-color, var(--dm-primary));
  color: #fff;
}
.image-annotation-workbench--light
  :deep(.ac-result--selected.ac-result--rectangle) {
  border-color: var(--ac-label-color, var(--dm-primary-active));
}
.image-annotation-workbench--light :deep(.annotation-result-panel) {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-card);
  color: var(--dm-text);
  box-shadow: none;
}
.image-annotation-workbench--light :deep(.arp-content),
.image-annotation-workbench--light :deep(.arp-global-group) {
  background: var(--iaw-light-card);
}
.image-annotation-workbench--light :deep(.arp-tabs) {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-background);
}
.image-annotation-workbench--light :deep(.arp-tabs button),
.image-annotation-workbench--light :deep(.arp-close-button),
.image-annotation-workbench--light :deep(.arp-group-eye),
.image-annotation-workbench--light :deep(.arp-group-toggle),
.image-annotation-workbench--light :deep(.arp-filter-button),
.image-annotation-workbench--light :deep(.arp-result-delete),
.image-annotation-workbench--light :deep(.arp-comment-delete),
.image-annotation-workbench--light :deep(.arp-visible) {
  color: var(--iaw-light-text-muted);
}
.image-annotation-workbench--light :deep(.arp-tabs .arp-tab--active) {
  color: var(--dm-primary);
}
.image-annotation-workbench--light :deep(.arp-header),
.image-annotation-workbench--light :deep(.arp-list),
.image-annotation-workbench--light :deep(.arp-comments-list),
.image-annotation-workbench--light :deep(.arp-global-group) {
  border-color: var(--iaw-light-border);
}
.image-annotation-workbench--light :deep(.arp-comments-list) {
  --arp-review-border: var(--iaw-light-border);
  --arp-review-background: var(--iaw-light-card);
  --arp-review-header-background: var(--iaw-light-background);
  --arp-review-text: var(--iaw-light-text-primary);
  --arp-review-muted: var(--iaw-light-text-secondary);
  --arp-deleted-text: #bfbfbf;
  --arp-deleted-background: #f5f5f5;
}
.image-annotation-workbench--light :deep(.arp-header strong),
.image-annotation-workbench--light :deep(.arp-group h3),
.image-annotation-workbench--light :deep(.arp-comment-label) {
  color: var(--arp-comment-color, var(--dm-text));
}
.image-annotation-workbench--light :deep(.arp-search),
.image-annotation-workbench--light :deep(.arp-filter-button),
.image-annotation-workbench--light :deep(.arp-result) {
  border-color: var(--dm-border);
  background: var(--iaw-light-card);
  color: var(--iaw-light-text-secondary);
}
.image-annotation-workbench--light :deep(.arp-search input) {
  color: var(--iaw-light-text-primary);
}
.image-annotation-workbench--light :deep(.arp-search input::placeholder) {
  color: var(--iaw-light-text-muted);
}
.image-annotation-workbench--light :deep(.arp-group em),
.image-annotation-workbench--light :deep(.arp-empty .ant-empty-description) {
  color: var(--iaw-light-text-muted);
}
.image-annotation-workbench--light :deep(.arp-comment),
.image-annotation-workbench--light :deep(.arp-comment-header),
.image-annotation-workbench--light :deep(.arp-comment-label) {
  color: var(--arp-comment-color, var(--iaw-light-text-primary));
}
.image-annotation-workbench--light :deep(.arp-comment-reason) {
  color: var(--arp-comment-color, var(--iaw-light-text-secondary));
}
.image-annotation-workbench--light :deep(.arp-group-dot) {
  background: var(--dm-primary);
}
.image-annotation-workbench--light :deep(.arp-result--selected) {
  border-color: var(--dm-primary);
  background: var(--dm-primary-bg);
  color: var(--dm-primary-active);
}
.image-annotation-workbench--light :deep(.arp-result-index) {
  background: var(--dm-primary-bg);
  color: var(--dm-primary-active);
}
.image-annotation-workbench--light :deep(.arp-result-source--manual) {
  color: var(--dm-success);
}
.image-annotation-workbench--light :deep(.arp-global-header) {
  background: transparent;
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.annotation-detail-panel) {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-card);
  color: var(--dm-text);
  box-shadow: none;
}
.image-annotation-workbench--light :deep(.adp-header) {
  border-color: var(--iaw-light-border);
}
.image-annotation-workbench--light :deep(.adp-quality-comment-divider) {
  background: var(--iaw-light-border);
}
.image-annotation-workbench--light :deep(.adp-quality-comment-header) {
  color: var(--dm-text);
}
.image-annotation-workbench--light :deep(.adp-footer) {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-card);
}
.image-annotation-workbench--light :deep(.adp-field),
.image-annotation-workbench--light :deep(.adp-fieldset),
.image-annotation-workbench--light :deep(.adp-option) {
  color: var(--iaw-light-text-secondary);
}
.image-annotation-workbench--light :deep(.adp-close-button) {
  color: var(--iaw-light-text-muted);
}
.image-annotation-workbench--light :deep(.adp-field .ant-input),
.image-annotation-workbench--light :deep(.adp-field .ant-input-number),
.image-annotation-workbench--light :deep(.adp-field .ant-input-number-input),
.image-annotation-workbench--light :deep(.adp-field .ant-select-selector) {
  border-color: var(--dm-border) !important;
  background: var(--iaw-light-card) !important;
  color: var(--iaw-light-text-primary) !important;
}
.image-annotation-workbench--light :deep(.adp-quality-comment-button) {
  border-color: var(--dm-primary);
  background: var(--dm-primary);
}
.image-annotation-workbench--light :deep(.adp-quality-comment-button:hover) {
  border-color: var(--dm-primary-hover);
  background: var(--dm-primary-hover);
}
</style>
