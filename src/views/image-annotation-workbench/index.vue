<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { i18n } from "@/locales";
import utils from "@/utils";
import { useUserStore } from "@/stores/user";
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BulbOutlined,
  CloudUploadOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  RedoOutlined,
  SaveOutlined,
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
const userStore = useUserStore();
const currentReviewer = computed(
  () => userStore.user?.userName || userStore.user?.loginName || "",
);
const isQualityMode = computed(() => route.name === "image-annotation-quality");
const activeTool = ref<ImageAnnotationTool | null>("move");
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

// 工具按钮、Q 和拖放共用工具状态；切到移动模式不沿用绘制后的选中对象。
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
const currentSampleProgressText = computed(
  () => `${currentSampleIndex.value + 1} / ${IMAGE_ANNOTATION_SAMPLES.length}`,
);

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
  handleResultSelect(createdResult.id);
}

/** 同步画布、结果列表和详情面板的当前对象，并恢复标注结果内容区。 */
function handleResultSelect(resultId: string): void {
  selectedResultId.value = resultId || undefined;
  syncQualityCommentDraft(resultId || undefined);
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result) void resultPanel.value?.focusResult(result);
}

/** 画布选中对象时只更新对象属性，不切换右侧当前功能页签。 */
function handleCanvasResultSelect(resultId: string): void {
  selectedResultId.value = resultId || undefined;
  syncQualityCommentDraft(resultId || undefined);
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result)
    void resultPanel.value?.focusResult(result, { preserveTab: true });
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
  handleCanvasResultSelect(result.id);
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

/** 删除对象及全部帧轨迹，审核和样本存储期间不允许修改。 */
function handleResultDelete(resultId: string): void {
  if (isQualityMode.value || storageBusy.value) return;
  if (sequence.deleteResult(resultId)) isSaved.value = false;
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

/** 仅开放移动、矩形和多边形，画布根据工具类型选择创建策略。 */
function handleToolChange(tool: ImageAnnotationTool): void {
  if (tool !== "move" && tool !== "rectangle" && tool !== "polygon") return;
  activeTool.value = activeTool.value === tool ? null : tool;
}

/** 拖放仅启用当前开放的移动、矩形和多边形工具。 */
function handleToolDrop(tool: ImageAnnotationTool): void {
  if (tool === "move") clearObjectSelection();
  if (tool === "move" || tool === "rectangle" || tool === "polygon")
    activeTool.value = tool;
}

/** 工具及对象删除按键与帮助面板一致；输入、弹窗和审核期间保留原有键盘行为。 */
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
  if (isQualityMode.value) return;
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest(
        "input, textarea, select, [contenteditable], [role='textbox'], [role='combobox'], [role='dialog']",
      ))
  )
    return;
  // 共用行内删除入口，包含整条轨迹、撤回历史及自动暂存，不删除全局标签。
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
    q: "move",
    "1": "rectangle",
    "2": "polygon",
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
          id: `review-${crypto.randomUUID()}`,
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
      id: existingComment?.id ?? `comment-${crypto.randomUUID()}`,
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

/** 在标注模式与审核模式两条独立工作台路由之间切换。 */
function handleModeChange(): void {
  handleQualityModeChange(!isQualityMode.value);
}

/** 配置开关与顶部入口共用模式切换，保留当前样本及画布状态。 */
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
          />{{ isSaved ? "已保存" : "未保存" }}
        </div>
        <span class="iaw-divider" />
        <button
          type="button"
          draggable="true"
          :disabled="!history.length"
          title="撤回"
          @click="handleUndo"
        >
          <UndoOutlined />撤回
        </button>
        <button
          type="button"
          :disabled="!redoHistory.length"
          title="恢复"
          @click="handleRedo"
        >
          <RedoOutlined />恢复
        </button>
        <template v-if="!isQualityMode">
          <button type="button" :disabled="storageBusy" @click="handleSave">
            <SaveOutlined />保存
          </button>
          <button
            class="iaw-submit"
            type="button"
            :disabled="storageBusy"
            @click="handleSubmit"
          >
            <CloudUploadOutlined />提交
          </button>
        </template>
        <template v-else>
          <button
            type="button"
            class="iaw-reject"
            :disabled="storageBusy"
            @click="handleReject"
          >
            <CloseCircleOutlined />驳回
          </button>
          <button
            type="button"
            class="iaw-pass"
            :disabled="storageBusy"
            @click="handlePass"
          >
            <CheckCircleOutlined />通过
          </button>
        </template>
        <time class="iaw-elapsed-time" aria-label="本次作业时长">
          {{ elapsedTimeText }}
        </time>
      </div>
      <div class="iaw-samples">
        <button
          type="button"
          :disabled="!canGoPrevious || storageBusy"
          @click="handleSampleMove(-1)"
        >
          <ArrowLeftOutlined />上一样本
        </button>
        <span class="iaw-sample-name">{{ currentSample.name }}</span>
        <span class="iaw-sample-progress">{{ currentSampleProgressText }}</span>
        <button
          type="button"
          :disabled="!canGoNext || storageBusy"
          @click="handleSampleMove(1)"
        >
          下一样本<ArrowRightOutlined />
        </button>
      </div>
      <div class="iaw-header-tools">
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
        <button
          type="button"
          class="iaw-mode-switch"
          :aria-label="`切换到${isQualityMode ? '标注模式' : '审核模式'}`"
          @click="handleModeChange"
        >
          <span class="iaw-mode-switch__dot" />{{ modeLabel }}
        </button>
      </div>
    </header>
    <section class="iaw-workspace">
      <aside class="iaw-tools" aria-label="标注工具栏">
        <button
          type="button"
          draggable="true"
          title="移动工具"
          aria-label="移动工具"
          :class="{ 'iaw-tool--active': activeTool === 'move' }"
          @click="handleMoveToolClick"
          @dragstart="handleToolDragStart($event, 'move')"
        >
          <span class="iaw-tool-icon iaw-tool-icon--move" aria-hidden="true" />
        </button>
        <template v-if="!isQualityMode">
          <button
            type="button"
            draggable="true"
            title="矩形工具"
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
            title="立体框工具"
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
            title="多边形工具（2）"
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
            title="线段工具"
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
            title="骨骼点工具"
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
            title="点工具"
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
          :key="sampleId"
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
        />
      </div>
      <AnnotationResultPanel
        ref="resultPanel"
        :results="panelResults"
        :comments="comments"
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
</template>

<style scoped lang="less">
.image-annotation-workbench {
  box-sizing: border-box;
  display: flex;
  width: 100vw;
  min-width: 1000px;
  height: 100vh;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
  padding: 10px;
  background: #08111f;
  color: #d8e5f4;
  // 全屏页面不经过主布局，需明确基准字号以防组件图标继承 html 的 rem 基线。
  font-size: 14px;
  font-family: Inter, "PingFang SC", "Microsoft YaHei", sans-serif;
}
.iaw-header {
  display: grid;
  height: 52px;
  min-height: 52px;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 0 16px;
  border: 1px solid #20314a;
  border-radius: 8px;
  background: #0d1829;
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
}
.iaw-actions,
.iaw-samples,
.iaw-status {
  display: flex;
  align-items: center;
}
.iaw-actions {
  gap: 5px;
}
.iaw-elapsed-time {
  min-width: 52px;
  margin-left: 5px;
  color: #a7b8ce;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  line-height: 30px;
  text-align: center;
}
.iaw-actions button,
.iaw-samples button {
  display: inline-flex;
  height: 30px;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: #a7b8ce;
  cursor: pointer;
  font-size: 12px;
}
.iaw-actions button:hover:not(:disabled),
.iaw-samples button:hover:not(:disabled) {
  border-color: #314662;
  background: #16253a;
  color: #e7f4ff;
}
.iaw-actions button:disabled,
.iaw-samples button:disabled {
  color: #4d6078;
  cursor: not-allowed;
}
.iaw-submit {
  border-color: var(--dm-primary) !important;
  background: var(--dm-primary) !important;
  color: #fff !important;
}
.iaw-reject {
  border-color: var(--dm-error) !important;
  background: var(--dm-error) !important;
  color: #fff !important;
}
.iaw-pass {
  border-color: var(--dm-primary) !important;
  background: var(--dm-primary) !important;
  color: #fff !important;
}
.iaw-submit:hover:not(:disabled),
.iaw-pass:hover:not(:disabled) {
  border-color: var(--dm-primary-hover) !important;
  background: var(--dm-primary-hover) !important;
}
.iaw-mode-switch {
  display: inline-flex;
  align-items: center;
  justify-self: end;
  gap: 7px;
  padding: 6px 10px;
  border: 1px solid #30445f;
  border-radius: 4px;
  background: #121f32;
  color: #d7e5f4;
  cursor: pointer;
  font-size: 12px;
}
.iaw-mode-switch:hover {
  border-color: var(--dm-primary);
  color: var(--dm-primary-hover);
}
.iaw-mode-switch__dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--dm-primary);
}
.iaw-header-tools {
  display: inline-flex;
  justify-self: end;
  align-items: center;
  gap: 8px;
}
.iaw-theme-switch {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 1px solid #30445f;
  border-radius: 4px;
  background: #121f32;
  color: #b9c9da;
  cursor: pointer;
  font-size: 16px;
}
.iaw-theme-switch:hover {
  border-color: var(--dm-primary);
  color: var(--dm-primary-hover);
}
.iaw-quality-comment-form {
  padding-top: 8px;
}
.iaw-quality-comment-form :deep(.ant-form-item-label > label) {
  color: #b9c9da;
}
.iaw-quality-comment-form :deep(.ant-input),
.iaw-quality-comment-form :deep(.ant-input-textarea textarea) {
  border-color: #344861;
  background: #0d1726;
  color: #dbe7f6;
}
.iaw-quality-comment-form :deep(.ant-radio-wrapper) {
  color: #b9c9da;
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
  border: 1px solid #263c58;
  border-radius: 8px;
  background: #111c2c;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
}
:global(.iaw-quality-comment-modal .ant-modal-header) {
  border-bottom: 1px solid #263c58;
  background: #111c2c;
}
:global(.iaw-quality-comment-modal .ant-modal-title) {
  color: #e7effb;
  font-size: 18px;
}
:global(.iaw-quality-comment-modal .ant-modal-close) {
  color: #8297b0;
}
:global(.iaw-quality-comment-modal .ant-modal-close:hover) {
  color: #dbe9f8;
}
:global(.iaw-quality-comment-modal .ant-modal-body) {
  background: #111c2c;
  color: #dbe7f6;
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
  border-top: 1px solid #263c58;
}
:global(
  .iaw-sample-comment-modal.iaw-quality-comment-modal--light .ant-modal-footer
) {
  border-color: var(--dm-border);
}
:global(.iaw-quality-comment-modal .ant-input) {
  border-color: #344861;
  background: #0d1726;
  color: #dbe7f6;
}
:global(.iaw-quality-comment-modal .ant-input::placeholder) {
  color: #60748e;
}
:global(.iaw-quality-comment-modal .ant-radio-wrapper) {
  color: #b9c9da;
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
  margin: 0 5px;
  background: #273a55;
}
.iaw-samples {
  justify-self: center;
  gap: 8px;
}
.iaw-sample-name,
.iaw-sample-progress {
  display: inline-flex;
  height: 30px;
  align-items: center;
  border: 1px solid #30445f;
  border-radius: 3px;
  background: #121f32;
  font-size: 12px;
}
.iaw-sample-name {
  min-width: 88px;
  justify-content: center;
  padding: 0 12px;
  color: #d6e3ef;
  font-weight: 600;
}
.iaw-sample-progress {
  min-width: 58px;
  justify-content: center;
  padding: 0 10px;
  color: #7086a1;
}
.iaw-status {
  gap: 7px;
  color: #9db2ca;
  font-size: 12px;
}
.iaw-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #e6a325;
  box-shadow: 0 0 7px rgba(230, 163, 37, 0.7);
}
.iaw-status-dot--saved {
  background: var(--dm-primary);
  box-shadow: 0 0 7px color-mix(in srgb, var(--dm-primary) 70%, transparent);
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
  width: 42px;
  flex: 0 0 42px;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  overflow-y: auto;
  padding: 4px 0;
  border: 1px solid #20314a;
  border-radius: 8px;
  background: #101c2d;
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
}
.iaw-tools button {
  box-sizing: border-box;
  display: flex;
  width: 32px;
  height: 32px;
  min-height: 32px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: #91a5bd;
  cursor: pointer;
}
.iaw-tools button:disabled {
  color: #697386;
  cursor: not-allowed;
  opacity: 0.45;
}
.iaw-tool-icon {
  display: block;
  width: 16px;
  height: 16px;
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
  background: color-mix(in srgb, var(--dm-primary) 20%, #0d1829);
  color: var(--dm-primary-hover);
  box-shadow: inset 0 0 18px
    color-mix(in srgb, var(--dm-primary) 8%, transparent);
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
.image-annotation-workbench--light .iaw-actions button,
.image-annotation-workbench--light .iaw-samples button {
  color: var(--iaw-light-text-secondary);
}
.image-annotation-workbench--light .iaw-elapsed-time {
  color: var(--iaw-light-text-muted);
}
.image-annotation-workbench--light .iaw-actions button:disabled,
.image-annotation-workbench--light .iaw-samples button:disabled {
  color: var(--iaw-light-text-disabled);
}
.image-annotation-workbench--light .iaw-actions button:hover:not(:disabled),
.image-annotation-workbench--light .iaw-samples button:hover:not(:disabled) {
  border-color: var(--dm-primary-border);
  background: var(--dm-primary-bg);
  color: var(--dm-primary-active);
}
.image-annotation-workbench--light .iaw-submit,
.image-annotation-workbench--light .iaw-pass {
  border-color: var(--dm-primary) !important;
  background: var(--dm-primary) !important;
  color: var(--dm-text-bg) !important;
}
.image-annotation-workbench--light .iaw-submit:hover,
.image-annotation-workbench--light .iaw-pass:hover {
  border-color: var(--dm-primary-hover) !important;
  background: var(--dm-primary-hover) !important;
}
.image-annotation-workbench--light .iaw-divider {
  background: var(--iaw-light-border);
}
.image-annotation-workbench--light .iaw-sample-name,
.image-annotation-workbench--light .iaw-sample-progress,
.image-annotation-workbench--light .iaw-mode-switch,
.image-annotation-workbench--light .iaw-theme-switch {
  border-color: var(--dm-border) !important;
  background: var(--iaw-light-card) !important;
  color: var(--iaw-light-text-secondary) !important;
}
.image-annotation-workbench--light .iaw-mode-switch:hover,
.image-annotation-workbench--light .iaw-theme-switch:hover {
  border-color: var(--dm-primary) !important;
  color: var(--dm-primary) !important;
}
.image-annotation-workbench--light .iaw-mode-switch__dot,
.image-annotation-workbench--light .iaw-status-dot--saved {
  background: var(--dm-primary);
  box-shadow: 0 0 7px rgb(22 119 255 / 36%);
}
.image-annotation-workbench--light .iaw-status,
.image-annotation-workbench--light .iaw-sample-progress {
  color: var(--iaw-light-text-muted);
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
.image-annotation-workbench--light :deep(.ac-toolbar) {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-card);
  box-shadow: none;
}
.image-annotation-workbench--light :deep(.ac-zoom-controls) {
  color: var(--iaw-light-text-muted);
}
.image-annotation-workbench--light :deep(.ac-stage) {
  border-color: var(--iaw-light-border);
  background: var(--iaw-light-background);
  box-shadow: none;
}
.image-annotation-workbench--light :deep(.annotation-timeline) {
  border: 1px solid var(--iaw-light-border);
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
.image-annotation-workbench--light :deep(.ac-label-select .ant-select-selector),
.image-annotation-workbench--light :deep(.ac-zoom-controls button) {
  border-color: var(--dm-border) !important;
  background: var(--iaw-light-card) !important;
  color: var(--iaw-light-text-secondary) !important;
}
.image-annotation-workbench--light
  :deep(.ac-label-select .ant-select-selection-item) {
  color: var(--iaw-light-text-primary);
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
  color: var(--dm-text-bg);
}
.image-annotation-workbench--light :deep(.ac-result--selected) {
  box-shadow: 0 0 0 2px rgb(22 119 255 / 22%);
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
.image-annotation-workbench--light :deep(.annotation-result-panel::before) {
  background: var(--iaw-light-background);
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
  background: var(--iaw-light-card);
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
}
.image-annotation-workbench--light :deep(.arp-header strong),
.image-annotation-workbench--light :deep(.arp-group h3),
.image-annotation-workbench--light :deep(.arp-comment-label) {
  color: var(--dm-text);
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
  color: var(--iaw-light-text-primary);
}
.image-annotation-workbench--light :deep(.arp-comment-reason) {
  color: var(--iaw-light-text-secondary);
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
