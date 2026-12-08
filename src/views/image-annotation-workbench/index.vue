<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { ConfigProvider, Spin, message } from "ant-design-vue";
import {
  BranchesOutlined,
  CloseCircleOutlined,
  CommentOutlined,
} from "@ant-design/icons-vue";
import { hasDerivedGeometry } from "./centerLine";
import "@/styles/components/designer-modal.less";
import { i18n } from "@/locales";
import utils from "@/utils";
import { useUserStore } from "@/stores/user";
import { loadAnnotationFrame } from "@/api/image-annotation-workbench";

import AnnotationCanvas from "./components/AnnotationCanvas.vue";
import LaneLineScenePhotos from "@/views/lane-line-designer/LaneLineScenePhotos.vue";
import LaneLineReviewMarkers from "@/views/lane-line-designer/LaneLineReviewMarkers.vue";
import AnnotationResultPanel from "./components/AnnotationResultPanel.vue";
import AnnotationTimeline from "./components/AnnotationTimeline.vue";
import AnnotationWorkbenchHeader from "./components/AnnotationWorkbenchHeader.vue";
import { findNextPendingSample } from "@/components/annotation/sampleWorkflow";
import AnnotationWorkbenchSettings from "./components/AnnotationWorkbenchSettings.vue";
import AnnotationAiPanel from "./components/AnnotationAiPanel.vue";
import AnnotationAttributeSyncModal from "./components/AnnotationAttributeSyncModal.vue";
import type { AttributeSyncOptions } from "./attributeSync";
import {
  runImageAnnotationAssistance,
  type ImageAnnotationAssistanceRequest,
} from "@/api/image-annotation-assistance";
import { createAnnotationDisplaySettings } from "./displaySettings";
import {
  validateAnnotationChoiceFields,
  validateAnnotationObjectNames,
  validateAnnotationIdentity,
} from "./validation";
import {
  applyChoiceAttributes,
  applySequenceChoiceAttributes,
} from "./choiceAttributes";
import {
  IMAGE_ANNOTATION_SAMPLES,
  IMAGE_ANNOTATION_TIMELINE,
  createInitialImageAnnotationComments,
  createInitialImageAnnotationResults,
} from "./mock-data";
import { useAnnotationFrames } from "./useAnnotationFrames";
import { useAnnotationSequence } from "./useAnnotationSequence";
import { useWorkbenchLayout } from "./useWorkbenchLayout";
import { provideAnnotationLabelColors } from "./useAnnotationLabelColors";
import { createSequence } from "./sequence";
import type {
  AnnotationSample,
  AnnotationChoiceFields,
  AnnotationToolLabels,
  ImageAnnotationGeometry,
  ImageAnnotationPoint,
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
  readLaneLineAnnotationMock,
  saveLaneLineAnnotationMock,
  type ImageAnnotationSnapshot,
} from "@/api/image-annotation-mock";

const props = defineProps<{
  laneLineSamples?: readonly AnnotationSample[];
  laneLineScenePhotos?: Readonly<Record<string, readonly string[]>>;
  toolLabels?: AnnotationToolLabels;
  choiceFields?: AnnotationChoiceFields;
}>();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
// 配色会话自行管理刷新及卸载，避免页面初始化依赖单独的配色变量。
const timelineLabelColors = provideAnnotationLabelColors(
  props.toolLabels &&
    Object.values(props.toolLabels)
      .flat()
      .map((option) => ({ ...option, id: option.label })),
);
// 车道线使用单帧样本及独立草稿，公共工作台保留道路数据。
const isLaneLine = props.laneLineSamples !== undefined;
const annotationSamples = computed(
  () => props.laneLineSamples ?? IMAGE_ANNOTATION_SAMPLES,
);
const totalFrames = isLaneLine ? 1 : IMAGE_ANNOTATION_TIMELINE.totalFrames;
const laneTools = new Set<string>([
  "move",
  "rectangle",
  "straight-line",
  "derived-object",
  "line",
  "polygon",
]);
const laneDrafts = new Map<string, ImageAnnotationSnapshot>();
const initialResults = isLaneLine ? () => [] : createInitialImageAnnotationResults;
const initialComments = isLaneLine ? () => [] : createInitialImageAnnotationComments;
// 页面及 Ant 控件共用点云字体；主题上下文同时覆盖挂载到 body 的浮层。
const workbenchTheme = {
  token: { fontFamily: "Avenir, Helvetica, Arial, sans-serif" },
};
const userStore = useUserStore();
const currentReviewer = computed(
  () => userStore.user?.userName || userStore.user?.loginName || "",
);
const laneQualityMode = ref(false);
const isQualityMode = computed(() => isLaneLine ? laneQualityMode.value : route.name === "image-annotation-quality");
const canEditAnnotations = computed(() => !isQualityMode.value && !isSubmitted.value);
const geometryReadonly = computed(() => !canEditAnnotations.value);
const activeTool = ref<ImageAnnotationTool | null>("move");
// 只切换画布文字展示，不改对象可见性及业务暂存数据。
const showCanvasLabels = ref(true);
const showMeasurement = ref(false);
const displaySettings = ref(createAnnotationDisplaySettings());
const annotationCanvas = ref<InstanceType<typeof AnnotationCanvas>>();
const drawingTools = ref<HTMLElement>();
const initialPosition = isLaneLine ? undefined : readImageAnnotationPosition();
const initialSampleId = isLaneLine
  ? route.query.itemId
  : initialPosition?.sampleId;
let initialFrame = initialPosition?.frame;
const currentSampleIndex = ref(
  Math.max(
    0,
    annotationSamples.value.findIndex(
      (sample) => sample.id === initialSampleId,
    ),
  ),
);
const currentSample = computed(
  () =>
    annotationSamples.value[currentSampleIndex.value] ??
    annotationSamples.value[0]!,
);
const sampleId = computed(() => currentSample.value.id);
const scenePhotos = computed(() => props.laneLineScenePhotos?.[sampleId.value]);
const scenePhotosOpen = ref(false);
const {
  currentFrame,
  autoLoad,
  loadedFrames,
  resource,
  loading,
  failed,
  ensureFrame,
  moveToFrame,
} = useAnnotationFrames(
  sampleId,
  totalFrames,
  isLaneLine
    ? (id, frame) => loadAnnotationFrame(id, frame, annotationSamples.value)
    : undefined,
);
const sequence = useAnnotationSequence(sampleId, currentFrame, initialResults);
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
const resultLabelOptions = computed(() => {
  const result = selectedResult.value;
  if (!props.toolLabels || !result) return undefined;
  const shape = result.shape ?? "rectangle";
  const straightLineLabels = props.toolLabels["straight-line"];
  if (shape === "line") {
    const matchingLabels = [straightLineLabels, props.toolLabels["derived-object"]]
      .find((labels) => labels?.some(({ label }) => label === result.label));
    if (matchingLabels) return matchingLabels.map(({ label }) => label);
  }
  return shape === "line" || shape === "rectangle" || shape === "polygon"
    ? props.toolLabels[shape].map(({ label }) => label)
    : undefined;
});
const comments = ref(initialComments());
// 统一检查全样本而非仅当前帧，隐藏对象和其他帧的空名称也会拦截提交。
const validationIssues = computed(() => {
  const allResults = [
    ...sequence.sequence.value.globals,
    ...sequence.sequence.value.tracks.flatMap((track) => [
      ...Object.values(track.keyframes),
      ...Object.values(track.interpolated),
    ]),
  ];
  const issues = [
    ...validateAnnotationObjectNames(allResults),
    ...validateAnnotationIdentity(allResults),
  ];
  if (props.choiceFields)
    issues.push(...validateAnnotationChoiceFields(allResults, props.choiceFields));
  return issues;
});
const selectedChoiceFields = computed(() =>
  props.choiceFields
    ? (props.choiceFields[selectedResult.value?.label ?? ""] ?? [])
    : undefined,
);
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
// 提交属于样本状态，不能由保存反馈、切帧或显示设置推导。
const isSubmitted = computed(() => savedSnapshot.value?.status === "submitted");
const reviewDecision = computed(() => savedSnapshot.value?.review?.decision);
const reviewEditable = computed(() => isQualityMode.value && !reviewDecision.value);
const annotationReadonly = computed(
  () => isQualityMode.value || isSubmitted.value,
);
let loadedSampleId: string | undefined;
let applyingSnapshot = false;
let draftSaveFailed = false;
const storageLoadFailed = ref(false);
// 首次渲染也处于装载中，避免状态恢复前出现可点击的保存或提交入口。
const storageBusy = ref(true);
// 所有标注写入入口共用权限，持久化期间也不允许继续修改几何或属性。
const editingDisabled = computed(
  () =>
    annotationReadonly.value ||
    storageBusy.value ||
    storageLoadFailed.value ||
    loading.value ||
    failed.value,
);
const attributeSyncOpen = ref(false);
const qualityCommentOpen = ref(false);
const sampleCommentOpen = ref(false);
const commentToolSelected = ref(false);
const draftCommentPoint = ref<ImageAnnotationPoint>();
const sampleCommentOpinion = ref("");
const sampleCommentType = ref<"must-fix" | "suggestion">("must-fix");
const helpOpen = ref(false);
const settingsOpen = ref(false);
const aiOpen = ref(false);
const aiRunning = ref(false);
const aiContextKey = computed(
  () =>
    `${sampleId.value}:${currentFrame.value}:${isQualityMode.value}:${isSubmitted.value}`,
);
const aiUnavailable = computed(
  () =>
    annotationReadonly.value ||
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
const continuousAnnotation = ref(false);
const showTrackId = computed(() => !isLaneLine && timelineVisible.value);
const overlayEnabled = ref(false);
// 叠帧只投影所选轨迹；不改当前帧结果、手动显隐或跨帧标注数据。
const selectedOverlays = computed(() => {
  const result = selectedResult.value;
  const id =
    overlayEnabled.value && result?.visible && !result.isGlobalTag
      ? result.id
      : undefined;
  return {
    previous: id ? previousResults.value.filter((item) => item.id === id) : [],
    next: id ? nextResults.value.filter((item) => item.id === id) : [],
    paths: id ? motionPaths.value.filter((path) => path.id === id) : [],
  };
});
const qualityCommentTargetId = ref<string>();
const qualityOpinion = ref("");
const qualityCommentType = ref<"must-fix" | "suggestion">("must-fix");
const rejectModalOpen = ref(false);
const isSaved = ref(false);
const isResultPanelOpen = ref(true);
const resultPanel = ref<InstanceType<typeof AnnotationResultPanel>>();
const isLightTheme = ref(!isLaneLine);
const workbenchRoot = ref<HTMLElement>();
const stageColumn = ref<HTMLElement>();
const { style: workbenchLayoutStyle, startResize: startResultPanelResize } =
  useWorkbenchLayout(
    () => stageColumn.value,
    () => annotationCanvas.value?.element,
    () => isResultPanelOpen.value,
  );
const copiedObject = ref<ImageAnnotationResult>();
const clipboardEnabled = computed(
  () =>
    !annotationReadonly.value &&
    !storageBusy.value &&
    !storageLoadFailed.value &&
    !loading.value &&
    !failed.value &&
    !qualityCommentOpen.value &&
    !sampleCommentOpen.value &&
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
const elapsedTimeText = computed(() =>
  formatWorkbenchElapsedTime(elapsedSeconds.value),
);

// 轨迹采用不可变快照；同步暂存每次已提交编辑，刷新前无需等待防抖定时器。
watch(sequence.sequence, cacheCurrentDraft, { flush: "sync" });
watch([sampleId, currentFrame, storageBusy], cacheCurrentPosition);

/** 就绪后保存查看位置，不将加载过渡期的首帧覆盖上次定位。 */
function cacheCurrentPosition(): void {
  if (isLaneLine) return;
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
  // 新业务草稿只在当前页面内保留，显式保存统一经mock-storage业务API。

  if (
    storageBusy.value ||
    storageLoadFailed.value ||
    applyingSnapshot ||
    loadedSampleId !== sampleId.value
  )
    return;
  const snapshot: ImageAnnotationSnapshot = utils.cloneDeep({
    ...savedSnapshot.value,
    // 显隐仅影响查看，不能解除已提交样本的锁定。
    status: isSubmitted.value ? "submitted" : "draft",
    results: results.value,
    sequence: sequence.sequence.value,
    comments: comments.value,
  });
  try {
    if (isLaneLine) laneDrafts.set(sampleId.value, snapshot);
    else saveImageAnnotationDraft(sampleId.value, snapshot);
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
  document.title = t(
    isLaneLine ? "laneLineProject.workbenchTitle" : "imageAnnotationWorkbench.tabTitle",
  );
  void initializeWorkbench();
  elapsedStartedAt = Date.now();
  updateElapsedTime();
  elapsedTimer = window.setInterval(updateElapsedTime, 1000);
  document.addEventListener("keydown", handleToolShortcut);
});

/** 初始化道路标注样本与原有工作台模式。 */
async function initializeWorkbench(): Promise<void> {
  if (isQualityMode.value)
    void router.replace({ name: "image-annotation-workbench" });
  await loadCurrentSample();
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
  commentToolSelected.value = false;
  clearObjectSelection();
  handleSampleCommentClose();
});

watch(reviewEditable, (editable) => {
  if (!editable) commentToolSelected.value = false;
});

// 切回已提交样本时退出上个样本的绘制工具，仍可用选择工具查看对象。
watch(annotationReadonly, (readonly) => {
  if (readonly) activeTool.value = "move";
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
  const createdResult = sequence.createResult(
    props.choiceFields
      ? applyChoiceAttributes(result, props.choiceFields)
      : result,
  );
  if (!createdResult) {
    message.warning(i18n.global.t("imageAnnotationTimeline.incompatible"));
    return;
  }
  isSaved.value = false;
  // 手动切换工具会清除选中，因此先切工具，再选中本次绘制的对象。
  if (!continuousAnnotation.value) activeTool.value = "move";
  handleCanvasResultSelect(createdResult.id);
}

/** 同步当前对象并恢复结果内容区。 */
function handleResultSelect(resultId: string): void {
  selectedResultId.value = resultId || undefined;
  syncQualityCommentDraft(resultId || undefined);
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result) void resultPanel.value?.focusResult(result);
}

/** 保留当前页签和属性显隐；仅创建等显式入口请求打开属性。 */
function handleCanvasResultSelect(resultId: string, openDetail = false): void {
  selectedResultId.value = resultId || undefined;
  syncQualityCommentDraft(resultId || undefined);
  const result = panelResults.value.find((item) => item.id === resultId);
  if (result)
    void resultPanel.value?.focusResult(result, {
      preserveTab: true,
      preserveFocus: true,
      openDetail,
    });
}

/** 异常定位保持功能页签；跨帧对象先导航到最近的已有绘制帧。 */
function handleValidationSelect(resultId: string): void {
  if (!panelResults.value.some((result) => result.id === resultId)) {
    const track = sequence.sequence.value.tracks.find(
      (item) => item.id === resultId,
    );
    // 校验覆盖整个样本，不能把其他帧的几何当作当前帧对象展示。
    if (!track) return;
    const frames = [
      ...Object.keys(track.keyframes),
      ...Object.keys(track.interpolated),
    ].map(Number);
    frames.sort(
      (a, b) =>
        Math.abs(a - currentFrame.value) - Math.abs(b - currentFrame.value) ||
        a - b,
    );
    if (!frames.length) return;
    moveToFrame(frames[0]!);
  }
  handleCanvasResultSelect(resultId);
}

let commentNavigation = 0;

/** 点位和样本批注直接定位到底图坐标。 */
function handleCommentPointSelect(point: ImageAnnotationPoint): void {
  commentNavigation++;
  annotationCanvas.value?.centerOnPoint(point);
}

/** 对象批注定位到当前帧，或等待最近的对象帧加载后再居中。 */
async function handleCommentSelect(labelName: string): Promise<void> {
  if (labelName === t("imageAnnotationWorkbench.sampleName")) {
    handleCommentPointSelect({ x: 50, y: 50 });
    return;
  }
  const request = ++commentNavigation;
  const sample = sampleId.value;
  const matches = (item: ImageAnnotationResult) =>
    (item.labelName ?? `${item.label}${item.order}`) === labelName;
  let result = results.value.find(matches);
  if (!result) {
    const candidates = sequence.sequence.value.tracks.flatMap((track) =>
      [track.keyframes, track.interpolated].flatMap((frames) =>
        Object.entries(frames)
          .filter(([, item]) => matches(item))
          .map(([frame]) => Number(frame)),
      ),
    );
    candidates.sort(
      (a, b) => Math.abs(a - currentFrame.value) - Math.abs(b - currentFrame.value),
    );
    const frame = candidates[0];
    if (frame !== undefined) {
      moveToFrame(frame);
      await ensureFrame(frame);
      if (request !== commentNavigation || sample !== sampleId.value ||
          frame !== currentFrame.value || failed.value) return;
      result = results.value.find(matches);
    }
  }
  if (!result) {
    message.warning("标签对象已被删除");
    return;
  }
  handleCanvasResultSelect(result.id);
  const frame = currentFrame.value;
  await nextTick();
  if (!result.isGlobalTag && request === commentNavigation &&
      sample === sampleId.value && frame === currentFrame.value)
    annotationCanvas.value?.centerOnResult(result);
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
  if (!canEditAnnotations.value || storageBusy.value) return;
  if (sequence.deleteResult(resultId)) isSaved.value = false;
}

/** 时间轴完成二次确认后删除指定对象全部帧，繁忙及审核期间保持只读。 */
function handleTrackDelete(resultId: string): void {
  if (editingDisabled.value) return;
  if (sequence.deleteTrack(resultId)) isSaved.value = false;
}

/** 写入对象属性面板的字段变化，并保留一次可撤销快照。 */
function handleResultUpdate(patch: Partial<ImageAnnotationResult>): void {
  if (!selectedResultId.value || !canEditAnnotations.value || storageBusy.value)
    return;
  const current = results.value.find(
    (result) => result.id === selectedResultId.value,
  );
  if (patch.singleCenterLineSource && current && isLaneLine) {
    if (!editingDisabled.value &&
      sequence.updateSingleCenterLine(current.id, patch.singleCenterLineSource))
      isSaved.value = false;
    return;
  }
  // 车道线工具只有单帧，类型切换和属性重置写入同一条撤销记录。
  if (props.choiceFields && current) {
    if (editingDisabled.value) return;
    const label = hasDerivedGeometry(current) ? current.label : (patch.label ?? current.label);
    const sameLabel = label === current.label;
    const normalized = applyChoiceAttributes(
      {
        label,
        labelName: patch.labelName ?? current.labelName,
        choiceAttributes: sameLabel
          ? (patch.choiceAttributes ?? current.choiceAttributes)
          : undefined,
        subLines: sameLabel ? (patch.subLines ?? current.subLines) : undefined,
      },
      props.choiceFields,
    );
    sequence.updateResult(current.id, normalized);
    isSaved.value = false;
    return;
  }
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
    annotationReadonly.value ||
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
    totalFrames,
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
  if (props.choiceFields && "subLines" in geometry) {
    const current = results.value.find((result) => result.id === id);
    if (!current) return;
    const normalized = applyChoiceAttributes(
      { ...current, ...geometry },
      props.choiceFields,
    );
    geometry = {
      ...geometry,
      subLines: normalized.subLines,
      choiceAttributes: normalized.choiceAttributes,
    };
  }
  if (sequence.updateGeometry(id, geometry)) isSaved.value = false;
}

/** 保存三角滑块调整后的基线范围。 */
function handleCenterLineRangeChange(
  ...args: Parameters<typeof sequence.updateCenterLineRanges>
): void {
  if (editingDisabled.value || !isLaneLine) return;
  if (sequence.updateCenterLineRanges(...args)) isSaved.value = false;
}

/** 使用最近快照撤回一次编辑，空历史时不执行任何变化。 */
function handleUndo(): void {
  if (!canEditAnnotations.value || storageBusy.value) return;
  sequence.undo();
  isSaved.value = false;
}

/** 恢复最近撤回的编辑，保持撤回与恢复之间的双向历史。 */
function handleRedo(): void {
  if (!canEditAnnotations.value || storageBusy.value) return;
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
  qualityCommentOpen.value = false;
  sampleCommentOpen.value = false;
  draftCommentPoint.value = undefined;
  commentToolSelected.value = false;
  rejectModalOpen.value = false;
  try {
    const id = sampleId.value;
    const snapshot = await readSampleSnapshot(id);
    const loaded = snapshot.sequence ?? createSequence(snapshot.results);
    const fields = props.choiceFields;
    sequence.restore(
      fields ? applySequenceChoiceAttributes(loaded, fields) : loaded,
    );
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

async function readSampleSnapshot(id: string): Promise<ImageAnnotationSnapshot> {
  return isLaneLine
    ? laneDrafts.get(id) ?? (await readLaneLineAnnotationMock(id))
    : await readImageAnnotationMock(id);
}

async function advancePendingSample(): Promise<void> {
  storageBusy.value = true;
  try {
    const index = await findNextPendingSample(
      currentSampleIndex.value, annotationSamples.value.length, isQualityMode.value,
      async (index) => {
        const snapshot = await readSampleSnapshot(annotationSamples.value[index]!.id);
        return { submitted: snapshot.status === "submitted", reviewDecision: snapshot.review?.decision };
      },
    );
    if (index !== undefined) {
      currentSampleIndex.value = index;
      await loadCurrentSample();
      return;
    }
    message.info("后续暂无待处理样本");
  } catch {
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
    const id = sampleId.value;
    if (isLaneLine) {
      await saveLaneLineAnnotationMock(id, snapshot);
      laneDrafts.delete(id);
    } else {
      await saveImageAnnotationMock(id, snapshot);
    }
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
  if (editingDisabled.value) return;
  if (!(await persistCurrentSample({ status: "saved" }))) return;
  message.success("标注结果已保存");
}

/** 校验成功后停留本样本并锁定；失败时保留未提交状态供修复。 */
async function handleSubmit(): Promise<void> {
  if (editingDisabled.value || aiRunning.value) return;
  if (validationIssues.value.length) {
    if (props.choiceFields) resultPanel.value?.openValidation?.();
    message.error(
      t(
        props.choiceFields
          ? "imageAnnotationValidation.submitAttributesMissing"
          : "imageAnnotationValidation.submitFailed",
      ),
    );
    return;
  }

  if (!(await persistCurrentSample({ status: "submitted" }))) return;
  activeTool.value = "move";
  annotationCanvas.value?.cancelPaste();
  message.success("提交成功");
  await advancePendingSample();
}

/** 只有显式编辑才能解除样本锁定，保存失败不提前开放编辑。 */
async function handleEdit(): Promise<void> {
  if (isQualityMode.value) {
    if (!reviewDecision.value || storageBusy.value) return;
    await persistCurrentSample({ review: undefined, activeReview: undefined });
    return;
  }
  if (!isSubmitted.value || isQualityMode.value || storageBusy.value) return;
  // 解锁不改变已保存的标注内容，刷新后也应维持已保存状态。
  if (!(await persistCurrentSample({ status: "saved" }))) return;
  activeTool.value = "move";
}

/** 审核模式先二次确认，忙碌时不重复打开驳回入口。 */
function handleReject(): void {
  if (!reviewEditable.value || storageBusy.value) return;
  rejectModalOpen.value = true;
}

/** 取消只关闭确认框，保存期间不允许中途取消审核操作。 */
function handleRejectClose(): void {
  if (storageBusy.value) return;
  rejectModalOpen.value = false;
}

/** 保存道路样本的驳回结论，失败保留草稿。 */
async function handleRejectConfirm(): Promise<void> {
  if (!rejectModalOpen.value || !reviewEditable.value || storageBusy.value)
    return;

  if (
    !(await persistCurrentSample({
      activeReview: undefined,
      review: {
        decision: "reject",
        reason: "",
        type: "must-fix",
      },
    }))
  )
    return;
  message.warning(t("imageAnnotationWorkbench.rejected"));
  handleRejectClose();
  await advancePendingSample();
}

/** 保存当前样本的通过结论后再给出操作反馈。 */
async function handlePass(): Promise<void> {
  if (!reviewEditable.value || storageBusy.value) return;
  if (
    !(await persistCurrentSample({
      activeReview: undefined,
      review: { decision: "pass", reason: "", type: "must-fix" },
    }))
  )
    return;
  message.success("样本已通过");
  await advancePendingSample();
}

/** 在有效范围内切换样本，不让下标越过首尾边界。 */
function handleInterpolate(): void {
  if (editingDisabled.value) return;
  sequence.interpolate();
  isSaved.value = false;
}

/** 显式标记关键帧并将变化留在待保存草稿中。 */
function handleKeyframeChange(enabled: boolean): void {
  if (editingDisabled.value) return;
  sequence.setKeyframe(enabled);
  isSaved.value = false;
}

/** 在有效范围内切换样本，不让下标越过首尾边界。 */
async function handleSampleMove(step: number): Promise<void> {
  if (storageBusy.value) return;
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
    // 设计演示保留短暂可见的推理过程；加载遮罩阻止期间的重复操作。
    await new Promise<void>((resolve) => window.setTimeout(resolve, 700));
    if (version !== aiRequestVersion || aiUnavailable.value) return;
    const inputs = await runImageAnnotationAssistance(request);
    if (version !== aiRequestVersion || aiUnavailable.value) return;
    const created = sequence.addAiResults(inputs);
    if (!created.length) {
      message.info(t("imageAnnotationAi.empty"));
      return;
    }
    isSaved.value = false;
    handleCanvasResultSelect(created[0]!.id);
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
  if ((tool === "straight-line" || tool === "derived-object") && !isLaneLine)
    return;
  if (isLaneLine && !laneTools.has(tool)) return;
  if (tool !== "move" && annotationReadonly.value) return;
  if (
    tool !== "move" &&
    tool !== "rectangle" &&
    tool !== "polygon" &&
    tool !== "line" &&
    tool !== "straight-line" &&
    tool !== "derived-object" &&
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
      tool === "straight-line" ||
      tool === "derived-object" ||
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

/** 拖放仅启用当前工作台开放的工具。 */
function handleToolDrop(tool: ImageAnnotationTool): void {
  if ((tool === "straight-line" || tool === "derived-object") && !isLaneLine)
    return;
  if (isLaneLine && !laneTools.has(tool)) return;
  if (tool !== "move" && annotationReadonly.value) return;
  if (tool === "move") clearObjectSelection();
  if (
    tool === "move" ||
    tool === "rectangle" ||
    tool === "polygon" ||
    tool === "line" ||
    tool === "straight-line" ||
    tool === "derived-object" ||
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
  } else if (
    key === "v" &&
    copiedObject.value &&
    !hasDerivedGeometry(copiedObject.value)
  ) {
    event.preventDefault();
    annotationCanvas.value?.startPaste(copiedObject.value);
  }
}

/** 粘贴保留当前工具和属性面板显隐，按原轨迹流程提交及暂存。 */
function handlePasteResult(result: ImageAnnotationResult): void {
  if (!clipboardEnabled.value) return;
  if (isLaneLine && !laneTools.has(result.shape ?? "rectangle")) return;
  const created = sequence.pasteResult(
    props.choiceFields
      ? applyChoiceAttributes(result, props.choiceFields)
      : result,
  );
  if (!created) return;
  isSaved.value = false;
  handleCanvasResultSelect(created.id);
}

/** 画布按钮与N快捷键共用显示偏好，不修改对象自身的可见性。 */
function handleOnlySelectedChange(value: boolean): void {
  displaySettings.value = { ...displaySettings.value, onlySelected: value };
}
/** 保留对象和标签组的显隐，仅在画布展示层应用总开关。 */
function handleShowAnnotationsChange(value: boolean): void {
  displaySettings.value = { ...displaySettings.value, showAnnotations: value };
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
    qualityCommentOpen.value ||
    sampleCommentOpen.value ||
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
  if (!isLaneLine && event.key.toLowerCase() === "m") {
    event.preventDefault();
    showCanvasLabels.value = !showCanvasLabels.value;
    return;
  }
  if (event.key.toLowerCase() === "n") {
    event.preventDefault();
    // 与结果设置共用会话偏好，取消选择后由画布自动恢复全部对象。
    handleOnlySelectedChange(!displaySettings.value.onlySelected);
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
  if (!tool || (isLaneLine && !laneTools.has(tool))) return;
  event.preventDefault();
  // 快捷键只选中工具，重复按同一个键不会取消当前工具。
  if (tool === "move") clearObjectSelection();
  activeTool.value = tool;
}

/** 审核模式将移动工具设为默认操作，标注模式仍允许再次点击取消。 */
function handleMoveToolClick(): void {
  if (isQualityMode.value) {
    commentToolSelected.value = false;
    activeTool.value = "move";
    return;
  }
  handleToolChange("move");
}

/** 点击审核画布中的标注对象后打开审核批注表单。 */
function handleQualityComment(resultId: string): void {
  if (!reviewEditable.value || storageBusy.value) return;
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

/** 点位每次新增，样本和对象按本批次及名称更新。 */
async function persistReviewComment(
  targetLabelName: string,
  reason: string,
  type: "must-fix" | "suggestion",
  point?: ImageAnnotationPoint,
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
  const existingComment =
    !point && previousReview?.reviewer === reviewer
      ? comments.value.find(
          (comment) =>
            !comment.point &&
            comment.review?.id === previousReview.id &&
            comment.labelName === targetLabelName,
        )
      : undefined;
  const nextComments = [
    ...comments.value.filter((comment) => comment !== existingComment),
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
      ...(point ? { point } : {}),
    },
  ];
  return persistCurrentSample({ comments: nextComments, activeReview: review });
}

/** 保存对象批注成功后同步属性草稿并打开审核卡片。 */
async function handleQualityCommentSave(): Promise<void> {
  if (!reviewEditable.value || storageBusy.value) return;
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
  if (!reviewEditable.value || storageBusy.value) return;
  draftCommentPoint.value = undefined;
  const review = savedSnapshot.value?.activeReview;
  const comment =
    review?.reviewer === currentReviewer.value
      ? comments.value.find(
          (item) =>
            item.review?.id === review.id &&
            !item.point &&
            item.labelName === t("imageAnnotationWorkbench.sampleName"),
        )
      : undefined;
  sampleCommentOpinion.value = comment?.reason ?? "";
  sampleCommentType.value = comment?.type ?? "must-fix";
  sampleCommentOpen.value = true;
}

/** 选择批注模式时关闭对象选中态，等待画布落点。 */
function handleCommentToolClick(): void {
  if (!reviewEditable.value || storageBusy.value) return;
  activeTool.value = "move";
  clearObjectSelection();
  commentToolSelected.value = true;
}

/** 画布点位共用样本批注表单，每次打开空白草稿。 */
function handleReviewCommentPoint(point: ImageAnnotationPoint): void {
  if (!commentToolSelected.value || !reviewEditable.value || storageBusy.value)
    return;
  draftCommentPoint.value = point;
  sampleCommentOpinion.value = "";
  sampleCommentType.value = "must-fix";
  sampleCommentOpen.value = true;
}

/** 取消样本批注仅清空弹窗草稿，不改变已保存的审核记录。 */
function handleSampleCommentClose(): void {
  if (storageBusy.value) return;
  sampleCommentOpen.value = false;
  draftCommentPoint.value = undefined;
  sampleCommentOpinion.value = "";
  sampleCommentType.value = "must-fix";
}

/** 保存样本或点位批注，失败时保留点位和输入以便重试。 */
async function handleSampleCommentSave(): Promise<void> {
  if (!reviewEditable.value || storageBusy.value) return;
  if (
    !(await persistReviewComment(
      draftCommentPoint.value ? "" : t("imageAnnotationWorkbench.sampleName"),
      sampleCommentOpinion.value,
      sampleCommentType.value,
      draftCommentPoint.value,
    ))
  )
    return;
  message.success(t("imageAnnotationWorkbench.sampleCommentSaved"));
  handleSampleCommentClose();
  resultPanel.value?.openComments();
}

/** 仅允许审核删除审核中卡片的批注，保存失败时保留原列表。 */
async function handleCommentDelete(commentId: string): Promise<void> {
  if (!reviewEditable.value || storageBusy.value) return;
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
  if (isLaneLine) {
    laneQualityMode.value = enabled;
    return;
  }
  void router.push({
    name: enabled ? "image-annotation-quality" : "image-annotation-workbench",
    query: route.query,
  });
}

/** 一并暂存空标注和初始审核批注，成功后应用，失败保留当前样本原数据。 */
async function handleClearData(): Promise<void> {
  if (editingDisabled.value) return;
  const emptyResults = initialResults();
  const saved = await persistCurrentSample({
    sequence: createSequence(emptyResults),
    results: emptyResults,
    comments: initialComments(),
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
  if (tool !== "move" && annotationReadonly.value) {
    event.preventDefault();
    return;
  }
  if (
    tool !== "move" &&
    tool !== "rectangle" &&
    tool !== "polygon" &&
    tool !== "line" &&
    tool !== "straight-line" &&
    tool !== "cuboid" &&
    tool !== "mask"
  ) {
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
      class="image-annotation-workbench annotation-workbench"
      :style="workbenchLayoutStyle"
      :class="{
        'image-annotation-workbench--light': isLightTheme,
        'annotation-workbench--light': isLightTheme,
      }"
      :aria-busy="storageBusy"
    >
      <AnnotationWorkbenchHeader
        v-model:input-sample="inputSample"
        :is-saved="isSaved"
        :is-submitted="isSubmitted"
        :review-decision="reviewDecision"
        :is-quality-mode="isQualityMode"
        :elapsed-time-text="elapsedTimeText"
        :can-go-previous="canGoPrevious"
        :can-go-next="canGoNext"
        :storage-busy="storageBusy || aiRunning"
        :can-undo="!editingDisabled && Boolean(history.length)"
        :can-redo="!editingDisabled && Boolean(redoHistory.length)"
        :total-samples="totalSamples"
        :sample-name="currentSample.name"
        :is-light-theme="isLightTheme"
        :lane-line="isLaneLine"
        @sample-move="handleSampleMove"
        @sample-commit="handleSampleInputCommit"
        @undo="handleUndo"
        @redo="handleRedo"
        @save="handleSave"
        @submit="handleSubmit"
        @edit="handleEdit"
        @reject="handleReject"
        @pass="handlePass"
        @theme-change="isLightTheme = !isLightTheme"
        @help-open-change="helpOpen = $event"
      />

      <section class="iaw-workspace">
        <aside ref="drawingTools" class="iaw-tools" aria-label="标注工具栏">
          <button
            type="button"
            draggable="true"
            title="移动工具（1）"
            aria-label="移动工具"
            :class="{ 'iaw-tool--active': activeTool === 'move' && !commentToolSelected }"
            @click="handleMoveToolClick"
            @dragstart="handleToolDragStart($event, 'move')"
          >
            <span
              class="iaw-tool-icon iaw-tool-icon--move"
              aria-hidden="true"
            />
          </button>
          <button
            v-if="isLaneLine && isQualityMode"
            type="button"
            :title="t('laneLineProject.commentTool')"
            :aria-label="t('laneLineProject.commentTool')"
            :aria-pressed="commentToolSelected"
            :class="{ 'iaw-tool--active': commentToolSelected }"
            :disabled="!reviewEditable || storageBusy || storageLoadFailed || loading || failed"
            @click="handleCommentToolClick"
          >
            <CommentOutlined aria-hidden="true" />
          </button>
          <template v-if="!isQualityMode">
            <button
              type="button"
              :disabled="isSubmitted"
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
              :disabled="isSubmitted"
              draggable="true"
              v-if="!isLaneLine"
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
              v-if="isLaneLine"
              type="button"
              :disabled="isSubmitted"
              draggable="true"
              :title="t('laneLineProject.straightLineTool')"
              :aria-label="t('laneLineProject.straightLineTool')"
              :class="{ 'iaw-tool--active': activeTool === 'straight-line' }"
              @click="handleToolChange('straight-line')"
              @dragstart="handleToolDragStart($event, 'straight-line')"
            >
              <span
                class="iaw-tool-icon iaw-tool-icon--straight-line"
                aria-hidden="true"
              />
            </button>
            <button
              v-if="isLaneLine"
              type="button"
              :disabled="isSubmitted"
              draggable="true"
              :title="t('laneLineProject.polylineTool') + '（4）'"
              :aria-label="t('laneLineProject.polylineTool')"
              :class="{ 'iaw-tool--active': activeTool === 'line' }"
              @click="handleToolChange('line')"
              @dragstart="handleToolDragStart($event, 'line')"
            >
              <span class="iaw-tool-icon iaw-tool-icon--line" aria-hidden="true" />
            </button>
            <button
              type="button"
              :disabled="isSubmitted"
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
              v-if="isLaneLine"
              type="button"
              :disabled="isSubmitted"
              draggable="true"
              :title="t('laneLineProject.createDerivedObject')"
              :aria-label="t('laneLineProject.createDerivedObject')"
              :aria-pressed="activeTool === 'derived-object'"
              :class="{ 'iaw-tool--active': activeTool === 'derived-object' }"
              @click="handleToolChange('derived-object')"
              @dragstart="handleToolDragStart($event, 'derived-object')"
            >
              <BranchesOutlined class="font-lg" aria-hidden="true" />
            </button>
            <button
              type="button"
              :disabled="isSubmitted"
              draggable="true"
              v-if="!isLaneLine"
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
              :disabled="isSubmitted"
              draggable="false"
              v-if="!isLaneLine"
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
              :disabled="isSubmitted"
              draggable="true"
              v-if="!isLaneLine"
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
              :disabled="isSubmitted"
              draggable="true"
              v-if="!isLaneLine"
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
            v-if="!isQualityMode && !isLaneLine"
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
            :clear-disabled="annotationReadonly"
            :light="isLightTheme"
            :display-settings="displaySettings"
            :show-labels="showCanvasLabels"
            :show-measurement="showMeasurement"
            :quality-mode="isQualityMode"
            :timeline-visible="timelineVisible"
            :continuous-annotation="continuousAnnotation"
            @continuous-annotation-change="continuousAnnotation = $event"
            :show-track-id="showTrackId"
            :busy="storageBusy || storageLoadFailed || loading"
            @quality-mode-change="handleQualityModeChange"
            @timeline-change="timelineVisible = $event"
            @clear-data="handleClearData"
            @open-change="settingsOpen = $event"
            @display-settings-change="displaySettings = $event"
            @show-labels-change="showCanvasLabels = $event"
            @show-measurement-change="showMeasurement = $event"
          />
        </aside>
        <div ref="stageColumn" class="iaw-stage-column">
          <AnnotationCanvas
            ref="annotationCanvas"
            :key="sampleId"
            show-view-controls
            :show-track-id="showTrackId"
            :wheel-zoom-at-pointer="isLaneLine"
            :outline-selection="isLaneLine"
            :placing-review-comment="commentToolSelected"
            :show-labels="showCanvasLabels"
            :show-measurement="showMeasurement"
            :display-settings="displaySettings"
            :light="isLightTheme"
            :tools-element="drawingTools"
            :tool="activeTool"
            :line-tool-name="isLaneLine ? t('laneLineProject.polyline') : undefined"
            :tool-labels="toolLabels"
            :results="results"
            :ghost-results="selectedOverlays.previous"
            :next-ghost-results="selectedOverlays.next"
            :motion-paths="selectedOverlays.paths"
            :frame="currentFrame"
            :scene-offset="resource?.sceneOffset ?? 0"
            :image-url="resource?.imageUrl"
            :image-name="resource?.imageName"
            :image-width="resource?.imageWidth"
            :image-height="resource?.imageHeight"
            :loading="loading"
            :load-failed="failed || storageLoadFailed"
            :selected-result-id="selectedResultId"
            :readonly="editingDisabled"
            :result-panel-open="isResultPanelOpen"
            :scene-photos-open="
              scenePhotos?.length ? scenePhotosOpen : undefined
            "
            @show-labels-change="showCanvasLabels = $event"
            @only-selected-change="handleOnlySelectedChange"
            @show-annotations-change="handleShowAnnotationsChange"
            @retry="moveToFrame(currentFrame)"
            @create="handleCreateResult"
            @paste="handlePasteResult"
            @select="handleCanvasResultSelect"
            @transform="handleGeometryUpdate"
            @center-line-range-change="handleCenterLineRangeChange"
            @mask-delete="handleResultDelete"
            @mask-error="
              message.warning(
                t('imageAnnotationWorkbench.mask.imageUnavailable'),
              )
            "
            @tool-drop="handleToolDrop"
            @review-comment-point="handleReviewCommentPoint"
            @toggle-scene-photos="scenePhotosOpen = !scenePhotosOpen"
          >
            <template #image-overlay="{ zoom }">
              <LaneLineReviewMarkers
                v-if="isLaneLine"
                :comments="comments"
                :draft-point="draftCommentPoint"
                :zoom="zoom"
                :light="isLightTheme"
              />
            </template>
            <template #overlay>
              <LaneLineScenePhotos
                v-if="scenePhotosOpen && scenePhotos?.length"
                :photos="scenePhotos"
                :light="isLightTheme"
                @close="scenePhotosOpen = false"
              />
            </template>
          </AnnotationCanvas>
          <AnnotationTimeline
            v-if="timelineVisible"
            :key="currentSample.id"
            :light="isLightTheme"
            :total-frames="totalFrames"
            :loaded-frames="loadedFrames"
            :current-frame="currentFrame"
            :auto-load="autoLoad"
            :selected-result="selectedResult"
            :track-color="
              selectedResult && timelineLabelColors.getColor(selectedResult)
            "
            :keyframes="keyframes"
            :interpolated-frames="interpolatedFrames"
            :can-interpolate="canInterpolate"
            :is-keyframe="isKeyframe"
            :can-toggle-keyframe="canToggleKeyframe"
            :delete-disabled="storageBusy || storageLoadFailed"
            :loading="loading"
            :load-failed="failed"
            :overlay="overlayEnabled"
            :readonly="editingDisabled"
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
          :label-options="resultLabelOptions"
          :choice-fields="selectedChoiceFields"
          dockable
          resizable
          show-validation
          :validation-issues="validationIssues"
          :light="isLightTheme"
          :canvas-element="annotationCanvas?.element"
          :results="panelResults"
          :comments="comments"
          :hide-comment-object-names="isLaneLine"
          :hide-object-comment-editor="isLaneLine"
          :existing-result-names="existingCommentTargetNames"
          :is-quality-mode="reviewEditable"
          :readonly="annotationReadonly"
          :active-review-id="savedSnapshot?.activeReview?.id"
          :current-reviewer="currentReviewer"
          :storage-busy="storageBusy"
          :selected-result-id="selectedResultId"
          :show-attribute-sync="timelineVisible"
          :show-track-id="showTrackId"
          :attribute-sync-disabled="attributeSyncDisabled"
          :quality-comment="{
            reason: qualityOpinion,
            type: qualityCommentType,
          }"
          @resize-start="startResultPanelResize"
          @attribute-sync="handleAttributeSyncOpen"
          @select="handleResultSelect"
          @panel-open-change="isResultPanelOpen = $event"
          @quality-comment="handleQualityComment"
          @quality-comment-update="handleQualityCommentUpdate"
          @quality-comment-save="handleQualityCommentSave"
          @sample-comment="handleSampleCommentOpen"
          @comment-select="handleCommentSelect"
          @comment-point-select="handleCommentPointSelect"
          @validation-select="handleValidationSelect"
          @delete-comment="handleCommentDelete"
          @delete-result="handleResultDelete"
          @visibility-change="handleVisibilityChange"
          @group-visibility-change="handleGroupVisibilityChange"
          @update-result="handleResultUpdate"
        />
      </section>
      <AnnotationAttributeSyncModal
        v-if="attributeSyncSource"
        :open="attributeSyncOpen"
        :result="attributeSyncSource"
        :current-frame="currentFrame"
        :total-frames="totalFrames"
        :light="isLightTheme"
        :busy="storageBusy"
        @cancel="attributeSyncOpen = false"
        @confirm="handleAttributeSyncConfirm"
      />
      <a-modal
        :open="sampleCommentOpen"
        :title="draftCommentPoint ? t('laneLineProject.reviewComment') : t('imageAnnotationWorkbench.sampleComment')"
        :ok-text="t('imageAnnotationWorkbench.saveComment')"
        :cancel-text="t('common.cancel')"
        :confirm-loading="storageBusy"
        :cancel-button-props="{ disabled: storageBusy }"
        :closable="!storageBusy"
        :mask-closable="!storageBusy"
        :keyboard="!storageBusy"
        :wrap-class-name="`designer-modal designer-modal--2d iaw-sample-comment-modal iaw-quality-comment-modal${isLightTheme ? ' designer-modal--light iaw-quality-comment-modal--light' : ''}`"
        centered
        @ok="handleSampleCommentSave"
        @cancel="handleSampleCommentClose"
      >
        <template #closeIcon><CloseCircleOutlined /></template>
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
        :wrap-class-name="`designer-modal designer-modal--2d iaw-quality-comment-modal${isLightTheme ? ' designer-modal--light iaw-quality-comment-modal--light' : ''}`"
        centered
        @cancel="handleQualityCommentClose"
      >
        <template #closeIcon><CloseCircleOutlined /></template>
        <template #footer>
          <a-button
            type="primary"
            :loading="storageBusy"
            @click="handleQualityCommentSave"
          >
            保存
          </a-button>
        </template>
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
        </a-form>
      </a-modal>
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
        :wrap-class-name="`designer-modal designer-modal--2d iaw-sample-comment-modal iaw-quality-comment-modal${isLightTheme ? ' designer-modal--light iaw-quality-comment-modal--light' : ''}`"
        :width="480"
        centered
        @ok="handleRejectConfirm"
        @cancel="handleRejectClose"
      >
        <template #closeIcon><CloseCircleOutlined /></template>

        {{ t("imageAnnotationWorkbench.rejectMessage") }}
      </a-modal>
      <div
        v-if="aiRunning"
        class="iaw-ai-loading"
        role="status"
        aria-live="polite"
        :aria-label="t('imageAnnotationAi.running')"
      >
        <Spin size="large" :tip="t('imageAnnotationAi.running')" />
      </div>
    </main>
  </ConfigProvider>
</template>

<style lang="less" src="./workbench-tool-rail.less"></style>
<style scoped lang="less">
// 覆盖整个工作台，在演示推理期间统一阻止鼠标操作。
.iaw-ai-loading {
  position: fixed;
  inset: 0;
  z-index: 5000;
  display: grid;
  place-items: center;
  background: rgb(0 0 0 / 35%);
  cursor: wait;
}
@import "./workbench-shared.less";
.image-annotation-workbench {
  // 以 PRD 宿主实际分配的空间布局。
  container: image-workbench / inline-size;
  box-sizing: border-box;
  display: flex;
  width: 100%;
  min-width: 0;
  height: 100%;
  flex-direction: column;
  gap: var(--iaw-card-gap, 12px);
  overflow: hidden;
  padding: var(--iaw-card-gap, 12px);
  background: var(--iaw-page-bg, #070b12);
  color: var(--iaw-text, #dce6f5);
  // 全屏页面不经过主布局，需明确基准字号以防组件图标继承 html 的 rem 基线。
  font-size: 14px;
  font-family: v-bind("workbenchTheme.token.fontFamily");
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
.iaw-workspace {
  position: relative;
  display: flex;
  min-height: 0;
  flex: 1;
  gap: var(--iaw-card-gap, 12px);
}
.iaw-stage-column {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: var(--iaw-card-gap, 12px);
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
