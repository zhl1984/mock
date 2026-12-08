<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useSkeletonToolLabels } from "../useSkeletonToolLabels";
import { useSkeletonDrawing } from "../useSkeletonDrawing";
import AnnotationSkeletonLayer from "./AnnotationSkeletonLayer.vue";
import AnnotationToolPanel from "./AnnotationToolPanel.vue";
import AnnotationCanvasControls from "./AnnotationCanvasControls.vue";
import {
  clampAnnotationZoom,
  MAX_ANNOTATION_ZOOM,
  MIN_ANNOTATION_ZOOM,
  stepAnnotationZoom,
  wheelAnnotationZoom,
} from "@/constants/annotation-zoom";
import AnnotationMaskLayer from "./AnnotationMaskLayer.vue";
import AnnotationPastePreview from "./AnnotationPastePreview.vue";
import AnnotationPointMarker from "./AnnotationPointMarker.vue";
import { useAnnotationPaste } from "../useAnnotationPaste";
import { useMaskEditing } from "../useMaskEditing";
import { maskBounds } from "../mask";
import { useAnnotationTransform } from "../useAnnotationTransform";
import {
  createCenterLine,
  createGuideLine,
  createSingleCenterLine,
  hasDerivedGeometry,
  isCenterLine,
  pointBounds,
  projectLineCut,
  resizeCenterLine,
  sliceLineRange,
} from "../centerLine";
import { guideLinePath, sampleGuideLine } from "../guideLine";
import {
  isSubLineSplit,
  removeSubLineVertex,
  reverseSubLines,
  toggleSubLineSplit,
} from "../annotationSubLines";
import { annotationCenter } from "../sequence";
import { cuboidFaces, cuboidVertices, rectangleCorners } from "../cuboid";
import {
  rotatedRectangleCorners,
  rotateRectanglePoint,
} from "../rectangleGeometry";
import type { AnnotationDisplaySettings } from "../displaySettings";
import { formatLabelDisplay, getLabelDisplayItems } from "../labelDisplay";
import { IMAGE_ANNOTATION_LABELS } from "../labelColors";
import { useAnnotationLabelColors } from "../useAnnotationLabelColors";
import type {
  AnnotationLineRange,
  AnnotationMotionPath,
  AnnotationToolLabels,
  ImageAnnotationGeometry,
  ImageAnnotationPoint,
  ImageAnnotationResult,
  ImageAnnotationTool,
  MaskTool,
  SkeletonDrawingMethod,
} from "../types";

type Rect = { x: number; y: number; width: number; height: number };
const props = withDefaults(
  defineProps<{
    tool: ImageAnnotationTool | null;
    lineToolName?: string;
    results: ImageAnnotationResult[];
    selectedResultId?: string;
    showLabels?: boolean;
    /** 轮廓模式下用图形描边命中对象，并隐藏画布标签。 */
    outlineSelection?: boolean;
    /** 各工作台按需启用共用的画布视图操作。 */
    showViewControls?: boolean;
    scenePhotosOpen?: boolean;
    showTrackId?: boolean;
    showMeasurement?: boolean;
    resultPanelOpen?: boolean;
    frame?: number;
    sceneOffset?: number;
    imageUrl?: string;
    imageName?: string;
    imageWidth?: number;
    imageHeight?: number;
    loading?: boolean;
    loadFailed?: boolean;
    ghostResults?: ImageAnnotationResult[];
    nextGhostResults?: ImageAnnotationResult[];
    motionPaths?: AnnotationMotionPath[];
    readonly?: boolean;
    light?: boolean;
    toolsElement?: HTMLElement;
    /** 医疗复用百分比画布，但只开放医疗标签及滚轮切层。 */
    labels?: string[];
    toolLabels?: AnnotationToolLabels;
    wheelNavigation?: boolean;
    /** 将滚轮缩放的锚点设为指针所在位置。 */
    wheelZoomAtPointer?: boolean;
    /** 医疗选择工具使用右键纵向拖动缩放，默认2D仍为右键平移。 */
    medicalNavigation?: boolean;
    /** 由画布上的自定义工具接管指针，滚轮和视图按钮仍由画布处理。 */
    externalPointerInteraction?: boolean;
    placingReviewComment?: boolean;
    /** 2D显示偏好；未传入时保留医疗共享画布现有外观。 */
    displaySettings?: AnnotationDisplaySettings;
  }>(),
  { scenePhotosOpen: undefined, placingReviewComment: false },
);
const emit = defineEmits<{
  create: [result: Omit<ImageAnnotationResult, "id" | "order">];
  select: [resultId: string];
  toolDrop: [tool: ImageAnnotationTool];
  retry: [];
  transform: [resultId: string, geometry: ImageAnnotationGeometry];
  centerLineRangeChange: [resultId: string, ranges: AnnotationLineRange[]];
  maskDelete: [resultId: string];
  maskError: [];
  paste: [result: ImageAnnotationResult];
  sliceStep: [direction: number];
  showLabelsChange: [value: boolean];
  onlySelectedChange: [value: boolean];
  showAnnotationsChange: [value: boolean];
  toggleScenePhotos: [];
  reviewCommentPoint: [point: ImageAnnotationPoint];
}>();
const { t } = useI18n();
const { getColor: getImageAnnotationLabelColor } = useAnnotationLabelColors();
const frameSceneStyle = computed(() => ({
  "--ac-frame-offset": `${props.sceneOffset ?? 0}%`,
}));
// 图片与图形共享同一比例区域，避免宽屏或面板切换导致图片拉伸及框位偏移。
const imageViewportStyle = computed(() => ({
  transform: imageTransform.value,
  "--ac-viewport-zoom": zoom.value,
  "--ac-outline-hit-width": `${pathHitWidth.value / zoom.value}px`,
  "--ac-image-aspect-ratio":
    (props.imageWidth ?? 2560) / (props.imageHeight ?? 1440),
  // 轮廓用屏幕像素；不修改几何尺寸，缩放后仍可精确选择与编辑。
  "--ac-border-width": props.displaySettings
    ? `${props.displaySettings.borderWidth}px`
    : undefined,
  "--ac-result-opacity": props.displaySettings?.opacity,
  "--ac-result-fill": props.displaySettings
    ? `${props.displaySettings.opacity * 100}%`
    : undefined,
}));
const pathHitWidth = computed(() =>
  Math.max(8, props.displaySettings?.borderWidth ?? 0),
);
// CSS滤镜仅挂在底图上，不让标签文字、框线和白色辅助线发生色彩变化。
const imageAppearanceStyle = computed(() => ({
  filter: props.displaySettings
    ? `brightness(${1 + props.displaySettings.brightness / 100}) contrast(${1 + props.displaySettings.contrast / 100})`
    : undefined,
  imageRendering:
    props.displaySettings?.imageSmoothing === false
      ? ("pixelated" as const)
      : ("auto" as const),
}));
const imageViewport = ref<HTMLElement>();
const arrowViewportSize = ref({ width: 0, height: 0 });
watch(
  () => (props.outlineSelection ? imageViewport.value : undefined),
  (viewport, _, onCleanup) => {
    if (!viewport) return;
    const update = () => {
      const { width, height } = viewport.getBoundingClientRect();
      arrowViewportSize.value = {
        width: width / zoom.value,
        height: height / zoom.value,
      };
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    onCleanup(() => observer.disconnect());
  },
  { flush: "post" },
);
const canvasRoot = ref<HTMLElement>();
const measurementPosition = ref<ImageAnnotationPoint>();
const maskCursorPosition = ref<ImageAnnotationPoint>();
const measurementVisible = computed(
  () =>
    props.showMeasurement &&
    measurementPosition.value &&
    !props.loading &&
    !props.loadFailed,
);
const measurementStyle = computed(() => ({
  "--ac-measurement-x": `${measurementPosition.value?.x ?? 0}px`,
  "--ac-measurement-y": `${measurementPosition.value?.y ?? 0}px`,
}));
/** 辅助线和笔刷光标使用画布屏幕坐标，保持与底图缩放无关的像素尺寸。 */
function handleStagePointerMove(event: PointerEvent): void {
  paste.move(event);
  const stage = event.currentTarget;
  if (!(stage instanceof HTMLElement)) return;
  if (props.loading || props.loadFailed || event.pointerType === "touch") {
    clearPointerPosition();
    return;
  }
  const rect = stage.getBoundingClientRect();
  const x = event.clientX - rect.left - stage.clientLeft;
  const y = event.clientY - rect.top - stage.clientTop;
  measurementPosition.value =
    x >= 0 && y >= 0 && x <= stage.clientWidth && y <= stage.clientHeight
      ? { x, y }
      : undefined;
  const image = imageViewport.value?.getBoundingClientRect();
  // 仅真实图像内显示落笔范围，留白区及捕获指针移出图像时恢复系统光标。
  maskCursorPosition.value =
    image &&
    event.clientX >= image.left &&
    event.clientX < image.right &&
    event.clientY >= image.top &&
    event.clientY < image.bottom
      ? { x, y }
      : undefined;
}
/** 离开画布或加载新帧后丢弃旧鼠标位置，重新进入再显示。 */
function clearPointerPosition(): void {
  paste.leave();
  measurementPosition.value = undefined;
  maskCursorPosition.value = undefined;
}
watch(
  () => [props.loading, props.loadFailed, props.imageUrl, props.frame],
  clearPointerPosition,
);
const toolPanelOpen = ref(false);
const skeletonLabels = useSkeletonToolLabels();
// 与其他绘制工具独立保存派生对象的配置，关闭面板后可继续调整。
const derivedLabel = ref(
  props.toolLabels?.["derived-object"]?.[0]?.label ?? "",
);
const centerLineDrawing = ref<"bilateral" | "unilateral">("bilateral");
const centerLineTruncation = ref<"full" | "truncated">("full");
const firstBoundaryId = ref<string>();
const firstRange = ref<AnnotationLineRange>();
const pendingCut = ref<{
  id: string;
  position: number;
  point: ImageAnnotationPoint;
  color: string;
}>();
const centerLineFailed = ref(false);
const derivedMode = computed(() => {
  if (
    !props.outlineSelection ||
    props.tool !== "derived-object" ||
    props.readonly ||
    props.loading ||
    props.loadFailed ||
    props.externalPointerInteraction
  )
    return undefined;
  if (derivedLabel.value === t("laneLineProject.guideLine")) return "guide";
  if (derivedLabel.value === t("laneLineProject.centerLine"))
    return centerLineDrawing.value === "unilateral" ? "single" : "center";
  return undefined;
});
const choosingCuts = computed(() =>
  Boolean(
    derivedMode.value &&
      derivedMode.value !== "guide" &&
      centerLineTruncation.value === "truncated",
  ),
);
const cutStep = computed(
  () => (firstRange.value ? 2 : 0) + (pendingCut.value ? 1 : 0) + 1,
);
const centerLinePrompt = computed(() =>
  choosingCuts.value
    ? t("laneLineProject.selectBoundaryCut", {
        line: firstRange.value ? 2 : 1,
        point: pendingCut.value ? 2 : 1,
        step: cutStep.value,
        total: derivedMode.value === "single" ? 2 : 4,
      })
    : derivedMode.value === "guide"
      ? t(
          centerLineFailed.value
            ? "laneLineProject.guideLineFailed"
            : firstBoundaryId.value
              ? "laneLineProject.selectGuideEnd"
              : "laneLineProject.selectGuideStart",
        )
      : t(
          centerLineFailed.value
            ? "laneLineProject.centerLineFailed"
            : derivedMode.value === "single"
              ? "laneLineProject.selectSingleBoundary"
              : firstBoundaryId.value
                ? "laneLineProject.selectSecondBoundary"
                : "laneLineProject.selectFirstBoundary",
        ),
);
watch([derivedMode, choosingCuts], clearCenterLineSelection);
const panelLabel = computed(() =>
  props.tool === "derived-object"
    ? derivedLabel.value
    : props.tool === "skeleton-point"
      ? skeletonLabels.selected.value
      : activeLabel.value,
);
const isLineTool = computed(
  () => props.tool === "line" || props.tool === "straight-line",
);
const panelTool = computed(() => {
  const tool = props.tool === "straight-line" ? "line" : props.tool;
  return tool === "rectangle" ||
    tool === "polygon" ||
    tool === "line" ||
    tool === "derived-object" ||
    tool === "cuboid" ||
    tool === "mask" ||
    tool === "point" ||
    tool === "skeleton-point"
    ? tool
    : null;
});
const panelTitle = computed(() => {
  if (props.tool === "derived-object")
    return t("laneLineProject.createDerivedObject");
  if (props.tool === "straight-line")
    return t("laneLineProject.createStraightLine");
  if (props.tool === "line" && props.lineToolName)
    return t("laneLineProject.createPolyline");
  return undefined;
});
/** 重新点击已选绘制工具时仅打开配置，不取消当前工具。 */
function openToolPanel(): void {
  toolPanelOpen.value = Boolean(panelTool.value && !props.readonly);
  if (toolPanelOpen.value && props.tool === "skeleton-point")
    void skeletonLabels.refresh();
}
/** 开始绘制、外部操作及 Esc 只收起临时配置，保留已选标签。 */
function closeToolPanel(): void {
  toolPanelOpen.value = false;
  skeletonLabels.cancel();
}
/** 医疗工具按钮重复点击只切换配置面板，不改变工具或未完成的绘制。 */
function toggleToolPanel(): void {
  if (toolPanelOpen.value) closeToolPanel();
  else openToolPanel();
}
/** 浮层优先响应 Esc；收起后同一按键继续保留原画布草稿取消行为。 */
function handlePanelEscape(event: KeyboardEvent): void {
  if (!toolPanelOpen.value || event.key !== "Escape" || event.isComposing)
    return;
  event.preventDefault();
  event.stopPropagation();
  closeToolPanel();
}
onMounted(() => document.addEventListener("keydown", handlePanelEscape, true));
onBeforeUnmount(() =>
  document.removeEventListener("keydown", handlePanelEscape, true),
);
watch(() => [props.tool, props.readonly], openToolPanel, { immediate: true });
const {
  results: transformedResults,
  selectedRectangle,
  selectedPolygon,
  selectedSkeleton,
  selectedCuboid,
  handles: resizeHandles,
  edges: resizeEdges,
  active: transforming,
  start: startTransform,
  move: moveTransform,
  finish: finishTransform,
  cancel: cancelTransform,
} = useAnnotationTransform(props, imageViewport, handleTransformCommit);
// 立体框复用多点图元控制点，保持相同的尺寸、颜色及拖拽行为。
const selectedVertexResult = computed(() =>
  props.displaySettings?.showAnnotations === false || derivedMode.value
    ? undefined
    : (selectedPolygon.value ?? selectedCuboid.value),
);
// 车道线多边形与矩形手柄共用屏幕尺寸，绘制和编辑时都保持方形。
const lanePolygonDraft = computed(
  () => props.outlineSelection && props.tool === "polygon",
);
const lanePolygonSelected = computed(
  () =>
    props.outlineSelection && selectedVertexResult.value?.shape === "polygon",
);
const squareHandleSize = computed(() => 7 / zoom.value);
const selectedBox = computed(() =>
  props.displaySettings?.showAnnotations === false || derivedMode.value
    ? undefined
    : (selectedRectangle.value ?? selectedSkeleton.value),
);
// 外框直接使用节点极值；线宽与普通矩形、骨骼连线共用设置，随底图同步缩放。
const selectedBoxStyle = computed(() => {
  const result = selectedBox.value;
  if (!result) return undefined;
  const box = result.shape === "skeleton" ? bounds(result) : result;
  return {
    left: `${box.x}%`,
    top: `${box.y}%`,
    width: `${box.width}%`,
    height: `${box.height}%`,
    transform: result.rotation ? `rotate(${result.rotation}deg)` : undefined,
    "--ac-handle-size": `${8 / zoom.value}px`,
    "--ac-skeleton-stroke": `${props.displaySettings?.borderWidth ?? 1}px`,
    "--ac-handle-stroke": `${1 / zoom.value}px`,
    "--ac-skeleton-color": getImageAnnotationLabelColor(result),
  };
});
const laneRectangleTool = computed(
  () => props.outlineSelection && props.tool === "rectangle",
);
const rectangleDraft = ref<Rect>();
const rectangleKeypoints = ref<ImageAnnotationPoint[]>([]);
const drawingStart = ref<ImageAnnotationPoint>();
const draft = ref<Rect>();
const laneRectanglePreview = computed(() =>
  annotationsVisible.value && laneRectangleTool.value
    ? (rectangleDraft.value ?? draft.value)
    : undefined,
);
const drawingPrompt = computed(() => {
  if (derivedMode.value) return centerLinePrompt.value;
  if (
    !laneRectangleTool.value ||
    props.readonly ||
    props.loading ||
    props.loadFailed
  )
    return "";
  return t(
    rectangleDraft.value
      ? "laneLineProject.addRectangleKeypoints"
      : "laneLineProject.drawRectangle",
  );
});
// 轮廓、边线热区和缩放点使用相同的图像坐标。
const laneRectangleSelection = computed(() => {
  const box = selectedBox.value;
  if (
    !props.outlineSelection ||
    !box ||
    box.shape === "skeleton" ||
    !isResultDisplayed(box.id)
  )
    return;
  const corners = rotatedRectangleCorners(box, viewportAspect());
  const edges = (["n", "e", "s", "w"] as const).map((mode, index) => ({
    mode,
    start: corners[index]!,
    end: corners[(index + 1) % 4]!,
  }));
  const handles: Array<
    ImageAnnotationPoint & {
      mode: (typeof resizeHandles)[number]["mode"] | "rotate";
    }
  > = (["nw", "ne", "se", "sw"] as const).map((mode, index) => ({
    mode,
    ...corners[index]!,
  }));
  for (const { mode, start, end } of edges) {
    handles.push({ mode, x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 });
  }
  const { height } = arrowViewportSize.value;
  if (height)
    handles.push({
      mode: "rotate",
      ...rotateRectanglePoint(
        box,
        { x: box.x + box.width / 2, y: box.y - 1600 / (height * zoom.value) },
        viewportAspect(),
      ),
    });
  return { box, handles, color: getImageAnnotationLabelColor(box) };
});
const polygonPoints = ref<ImageAnnotationPoint[]>([]);
const skeletonDrawing = useSkeletonDrawing(
  () =>
    skeletonLabels.options.value.find(
      (item) => item.id === skeletonLabels.selected.value,
    ),
  (result) => emit("create", result),
);
const skeletonMethod = skeletonDrawing.method;
const skeletonDefinition = skeletonDrawing.definition;
const skeletonDraftPoints = computed(() => {
  // 拖框草稿由多个工具共用，骨骼预览只消费当前骨骼工具的草稿。
  if (props.tool !== "skeleton-point") return [];
  return skeletonMethod.value === "whole" && draft.value
    ? skeletonDrawing.fit(draft.value)
    : skeletonDrawing.points.value;
});
const skeletonCursor = computed(() =>
  props.tool === "skeleton-point" &&
  skeletonMethod.value === "point-by-point" &&
  !props.readonly &&
  !props.loading &&
  !props.loadFailed &&
  !isPanning.value &&
  !paste.active.value &&
  maskCursorPosition.value &&
  skeletonDrawing.nextPoint.value
    ? {
        ...maskCursorPosition.value,
        ...skeletonDrawing.nextPoint.value,
        screenX: maskCursorPosition.value.x,
        screenY: maskCursorPosition.value.y,
      }
    : undefined,
);
const cursorPoint = ref<ImageAnnotationPoint>();
const cuboidFront = ref<Rect>();
// 第二面独立拖框，只有两面均完成后才提交一个对象。
const cuboidPreviewEdges = computed(() =>
  cuboidFront.value && draft.value
    ? cuboidFaces({
        points: [
          ...rectangleCorners(cuboidFront.value),
          ...rectangleCorners(draft.value),
        ],
      }).edges
    : [],
);
const labelOptions = computed(() => {
  const tool = props.tool;
  if (
    tool === "rectangle" ||
    tool === "line" ||
    tool === "straight-line" ||
    tool === "derived-object" ||
    tool === "polygon"
  ) {
    const options = props.toolLabels?.[tool];
    if (options) return options.map(({ label }) => label);
  }
  return props.labels ?? IMAGE_ANNOTATION_LABELS;
});
const selectedLabel = ref(labelOptions.value[0]);
const activeLabel = computed({
  get: () => {
    const label = selectedLabel.value;
    return !props.toolLabels || labelOptions.value.includes(label)
      ? label
      : labelOptions.value[0];
  },
  set: (label: string) => {
    selectedLabel.value = label;
  },
});
const activeLabelStyle = computed(() => ({
  "--ac-label-color": getImageAnnotationLabelColor(activeLabel.value),
}));
const panOffset = ref({ x: 0, y: 0 });
let centerAnimation: number | undefined;

/** Stop automatic centering when the user takes control of the viewport. */
function stopCenterAnimation(): void {
  if (centerAnimation === undefined) return;
  cancelAnimationFrame(centerAnimation);
  centerAnimation = undefined;
}

/** Move the image anchor to the center of the visible canvas without changing zoom. */
function centerOnPoint(point: ImageAnnotationPoint): void {
  const viewport = imageViewport.value;
  const image = viewport?.getBoundingClientRect();
  const stage = viewport?.parentElement?.getBoundingClientRect();
  if (!image?.width || !image.height || !stage?.width || !stage.height) return;
  stopCenterAnimation();
  finishPan();
  const start = panOffset.value;
  const dx = stage.left + stage.width / 2 - image.left - image.width * point.x / 100;
  const dy = stage.top + stage.height / 2 - image.top - image.height * point.y / 100;
  if (Math.hypot(dx, dy) < 0.5) return;
  const startedAt = performance.now();
  const animate = (now: number) => {
    const progress = Math.min(1, (now - startedAt) / 320);
    const eased = progress * (2 - progress);
    panOffset.value = { x: start.x + dx * eased, y: start.y + dy * eased };
    centerAnimation = progress < 1 ? requestAnimationFrame(animate) : undefined;
  };
  centerAnimation = requestAnimationFrame(animate);
}

/** Use the geometry bounds for objects, including paths and cuboids. */
function centerOnResult(result: ImageAnnotationResult): void {
  const box = bounds(result, 0);
  centerOnPoint({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

onBeforeUnmount(stopCenterAnimation);
const zoom = ref(1);
const panStart = ref<{
  mode: "pan" | "zoom";
  zoom: number;
  pointerId: number;
  target: HTMLElement;
  clientX: number;
  clientY: number;
  offsetX: number;
  offsetY: number;
}>();
const isPanning = ref(false);
const paste = useAnnotationPaste(props, imageViewport, (result) =>
  emit("paste", result),
);
const pastePreview = paste.preview;
/** 粘贴先结束未提交绘制，复制快照不受当前绘制标签影响。 */
function startPaste(result: ImageAnnotationResult): void {
  if (hasDerivedGeometry(result)) return;
  resetFrameDraft();
  closeToolPanel();
  paste.start(result);
  canvasRoot.value?.focus({ preventScroll: true });
}
// 悬停只影响当前画布的视觉，不进入标注数据及撤销历史。
const hoveredResultId = ref<string>();
// 仅隔离当前帧存在的普通对象；无选择、全局标签或缺帧时恢复原可见范围。
const isolatedResultId = computed(() =>
  props.displaySettings?.onlySelected
    ? props.results.find(
        (result) => result.id === props.selectedResultId && !result.isGlobalTag,
      )?.id
    : undefined,
);
// 保留全部业务数据，仅通过最外层显示门控控制当前工作台的标注图层。
const annotationsVisible = computed(
  () => props.displaySettings?.showAnnotations !== false,
);
const rangePreview = ref<ImageAnnotationResult>();
const selectedCenterLine = computed(() =>
  props.outlineSelection && (!props.tool || props.tool === "move")
    ? props.results.find(
        (result) =>
          result.id === props.selectedResultId &&
          result.visible &&
          isCenterLine(result),
      )
    : undefined,
);
const activeCenterLine = computed(
  () => rangePreview.value ?? selectedCenterLine.value,
);
const centerLineBaselines = computed(() => {
  const single = activeCenterLine.value?.singleCenterLineSource;
  const bilateral = activeCenterLine.value?.centerLineSource;
  const ids = single ? [single.boundaryId] : (bilateral?.boundaryIds ?? []);
  const aspect = single
    ? single.imageWidth / single.imageHeight
    : (bilateral?.imageAspectRatio ?? 1);
  const ranges = single ? [single.range] : (bilateral?.ranges ?? []);
  return ids.map((id, index) => ({
    baseline: props.results.find((result) => result.id === id),
    range: ranges[index] ?? ([0, 1] satisfies AnnotationLineRange),
    aspect,
    side: single?.side,
  }));
});
const canDragRange = computed(
  () =>
    !props.readonly &&
    !props.loading &&
    !props.loadFailed &&
    !props.externalPointerInteraction &&
    !paste.active.value,
);
const rangeHandles = computed(() => {
  const center = activeCenterLine.value;
  const { width, height } = arrowViewportSize.value;
  if (!center?.points || !isResultDisplayed(center.id) || !width || !height)
    return [];
  const scaleX = (width * zoom.value) / 100;
  const scaleY = (height * zoom.value) / 100;
  const stroke = getImageAnnotationLabelColor(center);
  return centerLineBaselines.value.flatMap(
    ({ baseline, range, aspect, side }, index) => {
      if (
        !baseline?.visible ||
        !baseline.points ||
        !isResultDisplayed(baseline.id)
      )
        return [];
      const cut = sliceLineRange(baseline.points, aspect, range);
      if (cut.length < 2) return [];
      return ([0, 1] as const).flatMap((edge) => {
        const tip = edge === 0 ? cut[0]! : cut.at(-1)!;
        const neighbor =
          edge === 0
            ? cut.find((point) => point.x !== tip.x || point.y !== tip.y)
            : [...cut]
                .reverse()
                .find((point) => point.x !== tip.x || point.y !== tip.y);
        if (!neighbor) return [];
        const dx = (neighbor.x - tip.x) * scaleX;
        const dy = (neighbor.y - tip.y) * scaleY;
        const length = Math.hypot(dx, dy);
        const tangent = { x: dx / length, y: dy / length };
        // 左法线以基线行进方向为准，终点处的相邻点朝反向。
        const normal = { x: tangent.y, y: -tangent.x };
        const nearest = projectLineCut(
          center.points!,
          tip,
          scaleX / scaleY,
        )?.point;
        const towardCenter = nearest
          ? (nearest.x - tip.x) * scaleX * normal.x +
            (nearest.y - tip.y) * scaleY * normal.y
          : 0;
        const direction = side
          ? (side === "left" ? 1 : -1) * (edge === 0 ? 1 : -1)
          : towardCenter < 0
            ? -1
            : 1;
        const base = (along: number) => ({
          x: tip.x + (normal.x * direction * 10 + tangent.x * along) / scaleX,
          y: tip.y + (normal.y * direction * 10 + tangent.y * along) / scaleY,
        });
        return [
          {
            key: `${baseline.id}-${edge}`,
            index,
            edge,
            tip,
            stroke,
            points: svgPoints([tip, base(-5), base(5)]),
          },
        ];
      });
    },
  );
});

type RangeHandle = (typeof rangeHandles.value)[number];
const rangeDrag = ref<{
  handle: RangeHandle;
  result: ImageAnnotationResult;
  target: SVGPolygonElement;
  pointerId: number;
  origin: ImageAnnotationPoint;
  ranges: AnnotationLineRange[];
  nextRanges?: AnnotationLineRange[];
}>();

/** 捕获滑块的指针，保留当前基线和鼠标与尖角的相对起点。 */
function startRangeDrag(event: PointerEvent, handle: RangeHandle): void {
  const result = selectedCenterLine.value;
  if (
    !result ||
    !canDragRange.value ||
    event.button !== 0 ||
    event.isPrimary === false ||
    rangeDrag.value ||
    panStart.value ||
    transforming.value
  )
    return;
  event.preventDefault();
  const target = event.currentTarget as SVGPolygonElement;
  rangeDrag.value = {
    handle,
    result,
    target,
    pointerId: event.pointerId,
    origin: position(event),
    ranges: centerLineBaselines.value.map(({ range }) => range),
  };
  canvasRoot.value?.focus({ preventScroll: true });
  target.setPointerCapture(event.pointerId);
}

/** 将指针投影回该滑块的基线，并限制两个端点的前后顺序。 */
function moveRangeDrag(event: PointerEvent): void {
  const drag = rangeDrag.value;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const { index, edge, tip } = drag.handle;
  const source = centerLineBaselines.value[index];
  const original = drag.ranges[index];
  if (!source?.baseline?.points || !original) return;
  const current = position(event);
  const projection = projectLineCut(
    source.baseline.points,
    {
      x: tip.x + current.x - drag.origin.x,
      y: tip.y + current.y - drag.origin.y,
    },
    source.aspect,
  );
  if (!projection) return;
  const [start, end] = original;
  const gap = Math.min(1e-6, (end - start) / 2);
  const projected = Math.min(1, Math.max(0, projection.position));
  const next =
    edge === 0
      ? Math.min(projected, end - gap)
      : Math.max(projected, start + gap);
  if (Math.abs(next - original[edge]) < 1e-9) {
    rangePreview.value = undefined;
    drag.nextRanges = undefined;
    return;
  }
  const ranges = [...drag.ranges];
  ranges[index] = edge === 0 ? [next, end] : [start, next];
  const preview = resizeCenterLine(drag.result, ranges, props.results);
  if (!preview) return;
  rangePreview.value = preview;
  drag.nextRanges = ranges;
}

/** 释放滑块捕获并清理临时几何。 */
function cancelRangeDrag(): void {
  const drag = rangeDrag.value;
  rangeDrag.value = undefined;
  rangePreview.value = undefined;
  if (drag?.target.hasPointerCapture?.(drag.pointerId))
    drag.target.releasePointerCapture(drag.pointerId);
}

/** 松手才提交范围，整个拖动共用一次撤销记录。 */
function finishRangeDrag(event: PointerEvent): void {
  const drag = rangeDrag.value;
  if (!drag || event.pointerId !== drag.pointerId) return;
  moveRangeDrag(event);
  const ranges = drag.nextRanges;
  cancelRangeDrag();
  if (ranges) emit("centerLineRangeChange", drag.result.id, ranges);
}

watch([selectedCenterLine, canDragRange, () => props.results], cancelRangeDrag);
onBeforeUnmount(cancelRangeDrag);
/** 总开关先屏蔽所有对象，之后再按选中隔离；不修改visible或Mask覆盖数据。 */
function isResultDisplayed(id: string): boolean {
  return (
    props.displaySettings?.showAnnotations !== false &&
    (!isolatedResultId.value || id === isolatedResultId.value)
  );
}
const visibleResults = computed(() =>
  transformedResults.value
    .filter(
      (item) => item.visible && !item.isGlobalTag && isResultDisplayed(item.id),
    )
    .map((item) =>
      rangePreview.value?.id === item.id ? rangePreview.value : item,
    ),
);
// 边界被删除或隐藏后重新从第一条线开始。
watch(visibleResults, (results) => {
  if (
    [firstBoundaryId.value, pendingCut.value?.id].some(
      (sourceId) => sourceId && !results.some(({ id }) => id === sourceId),
    )
  )
    clearCenterLineSelection();
});
// 使用当前可见结果中的贝塞尔点，跟随基线重算和画布显隐。
const selectedGuidePoints = computed(() => {
  if (!props.outlineSelection || derivedMode.value) return [];
  const result = visibleResults.value.find(
    (item) => item.id === props.selectedResultId && item.guideLineSource,
  );
  const editable =
    props.tool === "move" &&
    !props.readonly &&
    !props.externalPointerInteraction &&
    !props.medicalNavigation;
  return (result?.points ?? []).map((point, index) => ({
    ...point,
    index,
    color: result && getImageAnnotationLabelColor(result),
    draggable: editable && (index === 1 || index === 2),
  }));
});
/** 仅在选中的引导线上开始拖动中间贝塞尔点。 */
function handleGuidePointDown(event: PointerEvent, index: number): void {
  if (
    !selectedGuidePoints.value[index]?.draggable ||
    isPanning.value ||
    paste.active.value
  )
    return;
  const result = visibleResults.value.find(
    (item) => item.id === props.selectedResultId,
  );
  if (result) startTransform(event, result, index);
}
const rectangleKeypointMarkers = computed(() => {
  if (!props.outlineSelection || !annotationsVisible.value) return [];
  const markers = visibleResults.value
    .filter((result) => result.id === props.selectedResultId)
    .flatMap((result) =>
      (result.rectangleKeypoints ?? []).map((point, index) => ({
        ...rectanglePoint(result, point),
        key: `${result.id}-keypoint-${index}`,
        color: getImageAnnotationLabelColor(result),
        index,
        draggable: laneRectangleSelection.value?.box.id === result.id,
      })),
    );
  const box = rectangleDraft.value;
  if (box)
    markers.push(
      ...rectangleKeypoints.value.map((point, index) => ({
        ...rectanglePoint(box, point),
        key: `rectangle-draft-keypoint-${index}`,
        color: getImageAnnotationLabelColor(activeLabel.value),
        index,
        draggable: false,
      })),
    );
  return markers;
});
/** 仅移动当前选中矩形的关键点，草稿圆点继续透传绘制事件。 */
function handleRectangleKeypointDown(event: PointerEvent, index: number): void {
  const box = laneRectangleSelection.value?.box;
  if (
    !box ||
    props.externalPointerInteraction ||
    isPanning.value ||
    paste.active.value
  )
    return;
  startTransform(event, box, index);
}
const cutPreview = computed(() => {
  const points = visibleResults.value.find(
    ({ id }) => id === firstBoundaryId.value,
  )?.points;
  if (!firstRange.value || !points) return undefined;
  return svgPoints(
    sliceLineRange(
      points,
      (props.imageWidth ?? 2560) / (props.imageHeight ?? 1440),
      firstRange.value,
    ),
  );
});
const subLineMarkers = computed(() =>
  props.outlineSelection
    ? visibleResults.value.flatMap((result) =>
        result.id === selectedVertexResult.value?.id ||
        result.id !== props.selectedResultId
          ? []
          : (result.subLines ?? []).slice(0, -1).flatMap(({ endIndex }) => {
              const point = result.points?.[endIndex];
              return point
                ? [
                    {
                      ...point,
                      key: `${result.id}-${endIndex}`,
                      color: getImageAnnotationLabelColor(result),
                    },
                  ]
                : [];
            }),
      )
    : [],
);
const polylineArrows = computed(() => {
  if (!props.outlineSelection) return [];
  const { width, height } = arrowViewportSize.value;
  if (!width || !height) return [];
  const scaleX = (width * zoom.value) / 100;
  const scaleY = (height * zoom.value) / 100;
  const spacing = 224;
  return visibleResults.value.flatMap((result) => {
    if (result.shape !== "line" || isStraightLine(result)) return [];
    const points = result.guideLineSource
      ? sampleGuideLine(result.points ?? [])
      : (result.points ?? []);
    const segments = points.slice(1).map((end, index) => {
      const start = points[index]!;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      return {
        start,
        dx,
        dy,
        length: Math.hypot(dx * scaleX, dy * scaleY),
      };
    });
    const totalLength = segments.reduce(
      (sum, segment) => sum + segment.length,
      0,
    );
    if (!totalLength) return [];

    // Carry distance across bends so spacing does not depend on vertex placement.
    const interval =
      totalLength / Math.max(1, Math.round(totalLength / spacing));
    let next = interval / 2;
    let offset = 0;
    let arrowIndex = 0;
    return segments.flatMap(({ start, dx, dy, length }) => {
      if (!length) return [];
      const arrows = [];
      const end = offset + length;
      const unitX = (dx * scaleX) / length;
      const unitY = (dy * scaleY) / length;
      while (next <= end && next < totalLength) {
        const fraction = (next - offset) / length;
        const x = start.x + dx * fraction;
        const y = start.y + dy * fraction;
        // Keep the tip in the polyline's viewBox and size the wings in screen pixels.
        arrows.push({
          id: `${result.id}-${arrowIndex++}`,
          points: [
            {
              x: x - (6 * unitX + 4 * unitY) / scaleX,
              y: y - (6 * unitY - 4 * unitX) / scaleY,
            },
            { x, y },
            {
              x: x - (6 * unitX - 4 * unitY) / scaleX,
              y: y - (6 * unitY + 4 * unitX) / scaleY,
            },
          ],
        });
        next += interval;
      }
      offset = end;
      return arrows;
    });
  });
});
// 列表先按类别首次出现顺序分组，再保留组内创建顺序；反向绘制让列表首项覆盖后项。
const stackedResults = computed(() => {
  // 无2D显示配置的共享调用保留原有对象叠放方式。
  if (!props.displaySettings) return visibleResults.value;
  const groups = new Map<string, ImageAnnotationResult[]>();
  for (const result of transformedResults.value) {
    if (result.isGlobalTag) continue;
    const group = groups.get(result.label) ?? [];
    groups.set(result.label, group);
    // 隐藏对象仍保留类别的排序位置，与右侧列表一致。
    if (result.visible) group.push(result);
  }
  return [...groups.values()].flat().reverse();
});
const maskEditing = useMaskEditing(
  props,
  imageViewport,
  stackedResults,
  activeLabel,
  {
    select: (id) => emit("select", id),
    create: (result) => emit("create", result),
    update: (id, geometry) => emit("transform", id, geometry),
    remove: (id) => emit("maskDelete", id),
    error: () => emit("maskError"),
    canSelect: isResultDisplayed,
  },
);
const {
  subtool: maskTool,
  brushSize,
  tolerance: maskTolerance,
  draft: maskDraft,
  editingId: maskEditingId,
  editingLabel: maskEditingLabel,
  previewResults: maskPreviewResults,
} = maskEditing;
const maskCursorVisible = computed(
  () =>
    props.tool === "mask" &&
    maskTool.value !== "wand" &&
    !props.readonly &&
    !props.loading &&
    !props.loadFailed &&
    !isPanning.value &&
    !paste.active.value &&
    Boolean(maskCursorPosition.value),
);
const maskCursorStyle = computed(() => ({
  left: `${maskCursorPosition.value?.x ?? 0}px`,
  top: `${maskCursorPosition.value?.y ?? 0}px`,
  width: `${brushSize.value}px`,
  height: `${brushSize.value}px`,
}));
onBeforeUnmount(maskEditing.cancel);
// 列表切换选择、显隐或撤销发生时，旧手势不能写回已经变化的对象。
watch(() => props.results, maskEditing.cancel);
watch(
  () => props.selectedResultId,
  (id) => {
    // 选择变化只取消未完成笔迹，不改变对象几何。
    if (id !== maskEditingId.value) maskEditing.cancel();
  },
);
const selectedMaskLabel = computed(
  () =>
    props.results.find(
      (result) =>
        result.id === props.selectedResultId && result.shape === "mask",
    )?.label,
);
// 仅实际选择对象或对象属性改变时同步，重开面板及提交笔迹保留绘制标签。
watch([() => props.selectedResultId, selectedMaskLabel], () => {
  if (selectedMaskLabel.value) activeLabel.value = selectedMaskLabel.value;
});
// 草稿替换当前对象，而不是与旧像素叠加，保证擦除立即可见。
const renderedMasks = computed(() =>
  maskPreviewResults.value.flatMap((result) =>
    result.id !== maskEditingId.value &&
    result.mask &&
    isResultDisplayed(result.id)
      ? [{ ...result, mask: result.mask }]
      : [],
  ),
);
// 补绘和覆盖时属性标签跟随实际像素边界，不停留在提交前的位置。
const resultTargets = computed(() => {
  if (props.outlineSelection) return [];
  return stackedResults.value
    .filter((result) => isResultDisplayed(result.id))
    .flatMap((result) => {
      if (result.shape !== "mask") return [result];
      if (result.id === maskEditingId.value && maskDraft.value) {
        const box = maskBounds(maskDraft.value);
        return box ? [{ ...result, ...box, mask: maskDraft.value }] : [];
      }
      const preview = maskPreviewResults.value.find(
        (item) => item.id === result.id,
      );
      return preview ? [preview] : [];
    });
});
/** 改变绘制方式时丢弃未完成的一笔，之后仍编辑同一选中对象。 */
function handleMaskToolChange(tool: MaskTool): void {
  maskEditing.cancel();
  maskTool.value = tool;
}
// 删除或隐藏对象时同步移除悬停，重新显示后不会残留旧填充。
watch(visibleResults, (results) => {
  if (!results.some((result) => result.id === hoveredResultId.value))
    hoveredResultId.value = undefined;
});
// 叠帧只进入SVG展示层，点击目标仍只来自当前帧的visibleResults。
const pointResults = computed(() =>
  geometryResults.value.filter(({ result }) => result.shape === "point"),
);
const geometryResults = computed(() => [
  ...(props.ghostResults ?? [])
    .filter(
      (result) =>
        result.visible && !result.isGlobalTag && isResultDisplayed(result.id),
    )
    .map((result) => ({
      result,
      ghost: true,
      key: "ghost-previous-" + result.id,
    })),
  ...(props.nextGhostResults ?? [])
    .filter(
      (result) =>
        result.visible && !result.isGlobalTag && isResultDisplayed(result.id),
    )
    .map((result) => ({ result, ghost: true, key: "ghost-next-" + result.id })),
  ...visibleResults.value.map((result) => ({
    result,
    ghost: false,
    key: result.id,
  })),
]);
// 拖拽预览时同步当前帧中心，其他帧轨迹仍来自已提交的跨帧标注。
const motionPathPoints = computed(() =>
  (props.motionPaths ?? [])
    .filter((path) => isResultDisplayed(path.id))
    .map((path) => {
      const current = visibleResults.value.find(
        (result) => result.id === path.id,
      );
      const points = path.points.map((point) =>
        current && point.frame === props.frame
          ? { ...point, ...annotationCenter(current) }
          : point,
      );
      return {
        id: path.id,
        points: svgPoints(points),
        markers: points.map((point) => ({
          key: `${path.id}-${point.frame}`,
          current: Boolean(current && point.frame === props.frame),
          style: {
            left: `${point.x}%`,
            top: `${point.y}%`,
            transform: `translate(-50%, -50%) scale(${1 / zoom.value})`,
          },
        })),
      };
    }),
);
// 独立于SVG的非等比视口渲染圆点，保持正圆及固定屏幕尺寸。
const motionMarkers = computed(() =>
  motionPathPoints.value.flatMap((path) => path.markers),
);
const imageTransform = computed(
  () =>
    `translate(${panOffset.value.x}px, ${panOffset.value.y}px) scale(${zoom.value})`,
);
// 缩放先更新DOM，再以新的图像屏幕范围保持粘贴预览落在鼠标处。
watch(imageTransform, () => {
  void nextTick(() => paste.move());
});
const previewPolygon = computed(() =>
  svgPoints(addCursor(polygonPoints.value)),
);
const skeletonResults = computed(() =>
  geometryResults.value.flatMap(({ result, ghost, key }) =>
    result.shape === "skeleton" && result.skeleton
      ? [
          {
            definition: {
              ...result.skeleton,
              color: getImageAnnotationLabelColor(result),
            },
            points: result.points ?? [],
            pointStates: result.skeletonPointStates,
            ghost,
            key,
            editable: !ghost && result.id === selectedSkeleton.value?.id,
            active:
              !ghost &&
              (result.id === props.selectedResultId ||
                result.id === hoveredResultId.value),
          },
        ]
      : [],
  ),
);

/** 只在拖拽结束后交给页面写入当前帧几何及一次撤回快照。 */
function handleTransformCommit(
  id: string,
  geometry: ImageAnnotationGeometry,
): void {
  emit("transform", id, geometry);
}

/** 将屏幕坐标映射为底图百分比，捕获指针移出后仍将绘制停在图像边界。 */
function position(event: PointerEvent): ImageAnnotationPoint {
  const bounds = imageViewport.value?.getBoundingClientRect();
  return !bounds?.width || !bounds.height
    ? { x: 0, y: 0 }
    : {
        x: Math.min(
          100,
          Math.max(0, ((event.clientX - bounds.left) / bounds.width) * 100),
        ),
        y: Math.min(
          100,
          Math.max(0, ((event.clientY - bounds.top) / bounds.height) * 100),
        ),
      };
}
/** 防止底图范围外产生新的几何标注。 */
function isOnImage(event: PointerEvent): boolean {
  const bounds = imageViewport.value?.getBoundingClientRect();
  return Boolean(
    bounds &&
      event.clientX >= bounds.left &&
      event.clientX <= bounds.right &&
      event.clientY >= bounds.top &&
      event.clientY <= bounds.bottom,
  );
}
/** 生成 SVG 可用的多点坐标字符串。 */
function svgPoints(points: ImageAnnotationPoint[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(" ");
}

/** 共用折线边界上的控制点，按各段的形状和颜色生成画布描边。 */
function lineStrokes(result: ImageAnnotationResult) {
  const points = result.points ?? [];
  const stroke = (
    linePoints: ImageAnnotationPoint[],
    attributes?: ImageAnnotationResult["choiceAttributes"],
  ) => ({
    points: svgPoints(linePoints),
    dashed: attributes?.pattern === "虚线" || attributes?.pattern === "粗虚线",
    color:
      attributes?.color === "白色"
        ? "#fff"
        : attributes?.color === "黄色"
          ? "#ff0"
          : undefined,
  });
  if (!props.outlineSelection || result.shape !== "line") {
    return [stroke(points)];
  }
  if (!result.subLines?.length) {
    return [stroke(points, result.choiceAttributes)];
  }
  return result.subLines.map(
    ({ endIndex, choiceAttributes }, index, segments) =>
      stroke(
        points.slice(segments[index - 1]?.endIndex ?? 0, endIndex + 1),
        choiceAttributes,
      ),
  );
}

function outlinePath(result: ImageAnnotationResult): string | undefined {
  if (result.guideLineSource) return guideLinePath(result.points ?? []);
  if (!result.shape || result.shape === "rectangle") {
    if (result.rotation)
      return `M ${svgPoints(rotatedRectangleCorners(result, viewportAspect()))} Z`;
    const { x, y, width, height } = result;
    return `M ${x},${y} h ${width} v ${height} h ${-width} Z`;
  }
  if (
    (result.shape === "line" || result.shape === "polygon") &&
    result.points?.length
  ) {
    return `M ${svgPoints(result.points)}${result.shape === "polygon" ? " Z" : ""}`;
  }
  return undefined;
}
/** 旋转必须以实际像素宽高比计算，SVG 坐标本身是百分比。 */
function viewportAspect(): number {
  const { width, height } = arrowViewportSize.value;
  return width && height
    ? width / height
    : (props.imageWidth ?? 2560) / (props.imageHeight ?? 1440);
}
/** 将框内相对位置投影到当前矩形上，缩放、平移、旋转共用。 */
function rectanglePoint(
  box: Rect & { rotation?: number },
  point: ImageAnnotationPoint,
) {
  return rotateRectanglePoint(
    box,
    {
      x: box.x + box.width * point.x,
      y: box.y + box.height * point.y,
    },
    viewportAspect(),
  );
}
/** 保存框及其关键点为一个对象，继承现有的创建和撤回流程。 */
function completeRectangle(box: Rect, keypoints?: ImageAnnotationPoint[]) {
  rectangleDraft.value = undefined;
  rectangleKeypoints.value = [];
  emit("create", {
    label: activeLabel.value || labelOptions.value[0],
    ...box,
    ...(keypoints && { rectangleKeypoints: keypoints }),
    visible: true,
    isAiSuggestion: false,
    shape: "rectangle",
  });
}
/** 仅在正在绘制时追加鼠标位置用于折线预览。 */
function addCursor(points: ImageAnnotationPoint[]): ImageAnnotationPoint[] {
  return cursorPoint.value ? [...points, cursorPoint.value] : points;
}
/** 统一规整拖拽两端为矩形边界。 */
function rect(start: ImageAnnotationPoint, end: ImageAnnotationPoint): Rect {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}
/** 计算对象最小包围框，既用于列表对象选择也用于结果基础字段。 */
function bounds(
  result: Pick<
    ImageAnnotationResult,
    "x" | "y" | "width" | "height" | "points" | "shape" | "depthOffset"
  >,
  minimumSize = 3,
): Rect {
  const points =
    result.shape === "cuboid" ? cuboidVertices(result) : (result.points ?? []);
  if (!points.length)
    return {
      x: result.x,
      y: result.y,
      width: result.width,
      height: result.height,
    };
  // 骨骼框不使用其他图元的最小点击范围，以免窄骨骼出现额外空白。
  const minimum =
    result.shape === "skeleton" || result.shape === "cuboid" ? 0 : minimumSize;
  return pointBounds(points, minimum);
}
/** 标签内容与对象属性共用名称回退规则，重命名后随结果实时更新。 */
function resultLabel(result: ImageAnnotationResult): string {
  return formatLabelDisplay(
    result,
    props.displaySettings?.labelFields,
    (field) => t(`imageAnnotationSettings.fields.${field}`),
    // 无显示配置的医疗共享画布沿用原有纯值标签。
    props.displaySettings?.showAttributeNames ?? Boolean(props.displaySettings),
    props.displaySettings?.commonLabelFields,
    props.showTrackId,
  );
}
/** 2D每个所选字段独立展示；医疗共享调用保持一条原有文字标签。 */
function resultLabelItems(result: ImageAnnotationResult) {
  if (!props.displaySettings)
    return [{ field: "label", text: resultLabel(result) }];
  return getLabelDisplayItems(
    result,
    props.displaySettings.labelFields,
    (field) => t(`imageAnnotationSettings.fields.${field}`),
    props.displaySettings.showAttributeNames,
    props.displaySettings.commonLabelFields,
    props.showTrackId,
  );
}
/** 抵消图片缩放及矩形边框内缩，使标签固定尺寸并与对象外边缘对齐。 */
function resultLabelStyle(result: ImageAnnotationResult) {
  // 医疗共享画布没有2D显示配置，继续使用原有标签定位和缩放。
  if (!props.displaySettings && result.shape !== "skeleton") return undefined;
  const borderOffset =
    !result.shape || result.shape === "rectangle"
      ? (props.displaySettings?.borderWidth ?? 0)
      : 0;
  return {
    left: `${-borderOffset}px`,
    top: `${-borderOffset}px`,
    // 先按标签原始尺寸上移，再反向缩放；2px间隔也保持屏幕尺寸。
    transform: `scale(${1 / zoom.value}) translateY(calc(-100% - 2px))`,
  };
}
/** 创建非矩形图元，并补齐结果列表需要的基础位置字段。 */
function createGeometry(
  label: string,
  shape: NonNullable<ImageAnnotationResult["shape"]>,
  points: ImageAnnotationPoint[],
  depthOffset?: ImageAnnotationPoint,
): void {
  const box = bounds({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    points,
    shape,
    depthOffset,
  });
  emit("create", {
    label: activeLabel.value || label,
    ...box,
    visible: true,
    isAiSuggestion: false,
    shape,
    points,
    depthOffset,
  });
}

/** 切换绘制方式时清理尚未提交的点和拖框，保留已创建的对象。 */
function handleSkeletonMethodChange(method: SkeletonDrawingMethod): void {
  resetFrameDraft();
  skeletonMethod.value = method;
}

/** 标签面板只保存绘制类型，修改对象类型仍通过右侧对象属性面板。 */
function handleLabelChange(value: string): void {
  if (props.tool === "derived-object") {
    derivedLabel.value = value;
    return;
  }
  if (props.tool === "skeleton-point") {
    drawingStart.value = undefined;
    draft.value = undefined;
    skeletonDrawing.reset();
    skeletonLabels.select(value);
    return;
  }
  if (props.tool === "mask") maskEditing.cancel();
  activeLabel.value = value;
}

/** 多边形与线段共用逐点草稿，完成时按工具决定是否闭合。 */
function appendPathPoint(point: ImageAnnotationPoint): void {
  const first = polygonPoints.value[0];
  const completingStraightLine = props.tool === "straight-line" && first;
  if (completingStraightLine && first.x === point.x && first.y === point.y)
    return;
  polygonPoints.value = [...polygonPoints.value, point];
  cursorPoint.value = undefined;
  if (completingStraightLine) completePointPath("直线", "line");
}
function completePointPath(label: string, shape: "line" | "polygon"): void {
  createGeometry(label, shape, polygonPoints.value);
  polygonPoints.value = [];
  cursorPoint.value = undefined;
}
/** 第一面只保留草稿，第二面确认后一次性保存八个顶点及整体边界。 */
function completeCuboidFace(face: Rect): void {
  if (!cuboidFront.value) {
    cuboidFront.value = face;
    return;
  }
  createGeometry("立体框", "cuboid", [
    ...rectangleCorners(cuboidFront.value),
    ...rectangleCorners(face),
  ]);
  cuboidFront.value = undefined;
}
/** 捕获视图手势起点；医疗右键缩放与平移共用指针释放及取消流程。 */
function startPan(event: PointerEvent): void {
  stopCenterAnimation();
  const target = event.currentTarget as HTMLElement;
  panStart.value = {
    mode:
      props.medicalNavigation && props.tool === "move" && event.button === 2
        ? "zoom"
        : "pan",
    zoom: zoom.value,
    pointerId: event.pointerId,
    target,
    clientX: event.clientX,
    clientY: event.clientY,
    offsetX: panOffset.value.x,
    offsetY: panOffset.value.y,
  };
  isPanning.value = true;
  target.setPointerCapture(event.pointerId);
  event.preventDefault();
}
/** 先清理平移状态再释放捕获，避免丢失捕获事件重入。 */
function finishPan(): void {
  const previous = panStart.value;
  panStart.value = undefined;
  isPanning.value = false;
  if (previous?.target.hasPointerCapture?.(previous.pointerId))
    previous.target.releasePointerCapture(previous.pointerId);
}
/** 右键捕获优先操作视图，避免对象或控制点把医疗缩放误判为几何编辑。 */
function handlePanPointerDown(event: PointerEvent): void {
  if (rangeDrag.value) return;
  if (props.externalPointerInteraction) return;
  // 批注模式的左键不选中图元，也不触发移动工具平移。
  if (props.placingReviewComment && event.button === 0) {
    event.stopPropagation();
    return;
  }
  if (paste.place(event)) return;
  if (
    event.button === 0 &&
    event.altKey &&
    event.isPrimary !== false &&
    !panStart.value &&
    !transforming.value &&
    splitSelectedPath(event)
  ) {
    event.preventDefault();
    event.stopPropagation();
    canvasRoot.value?.focus({ preventScroll: true });
    return;
  }
  // Mask 在捕获阶段做真实像素命中，允许绘制覆盖其他类型对象。
  if (event.button !== 2) {
    if (
      annotationsVisible.value &&
      !panStart.value &&
      !transforming.value &&
      maskEditing.start(event)
    )
      closeToolPanel();
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  // 已有拖拽或资源尚未就绪时不能开启另一种交互。
  if (
    event.isPrimary === false ||
    props.loading ||
    props.loadFailed ||
    panStart.value ||
    maskEditing.active.value ||
    transforming.value ||
    drawingStart.value
  )
    return;
  closeToolPanel();
  canvasRoot.value?.focus({ preventScroll: true });
  startPan(event);
}

function splitSelectedPath(event: PointerEvent): boolean {
  const result = selectedPolygon.value;
  const target = event.target;
  if (
    !props.outlineSelection ||
    !result ||
    result.shape !== "line" ||
    isStraightLine(result) ||
    !result.points ||
    !(target instanceof Element) ||
    !target.hasAttribute("data-vertex-index")
  )
    return false;
  const index = Number(target.getAttribute("data-vertex-index"));
  if (index > 0 && index < result.points.length - 1) {
    const { x, y, width, height } = result;
    handleTransformCommit(result.id, {
      x,
      y,
      width,
      height,
      ...toggleSubLineSplit(result, index),
    });
  }
  return true;
}
/** 丢失捕获只结束拖拽，不清除已经点击的多边形顶点。 */
function handleLostPointerCapture(): void {
  maskEditing.cancel();
  finishPan();
  cancelTransform();
}
/** 取消右键平移保留多边形草稿，其他指针取消沿用完整重置。 */
function handlePointerCancel(): void {
  clearPointerPosition();
  if (panStart.value) finishPan();
  else resetFrameDraft();
}
onBeforeUnmount(finishPan);

/** 分派左键的单击、平移起点或立体框确认操作；右键由捕获处理。 */
/** 按底图坐标记录点位，超出底图的留白保留真实偏移。 */
function handleReviewCommentClick(event: MouseEvent): void {
  if (!props.placingReviewComment || event.button !== 0) return;
  const bounds = imageViewport.value?.getBoundingClientRect();
  if (props.loading || props.loadFailed || !bounds?.width || !bounds.height)
    return;
  event.stopPropagation();
  emit("reviewCommentPoint", {
    x: ((event.clientX - bounds.left) / bounds.width) * 100,
    y: ((event.clientY - bounds.top) / bounds.height) * 100,
  });
}

function handlePointerDown(event: PointerEvent): void {
  if (props.externalPointerInteraction) return;
  closeToolPanel();
  // 帧资源未准备好时禁止在前一帧场景或空场景上创建几何。
  if (props.loading || props.loadFailed) return;
  if (event.button !== 0 || event.isPrimary === false || panStart.value) return;
  if (!props.tool || props.tool === "move") {
    startPan(event);
    return;
  }
  if (props.readonly) return;
  // 派生对象仅通过已有线条的轮廓命中创建。
  if (props.tool === "derived-object") return;
  if (!isOnImage(event)) return;
  // 主动聚焦画布，使从工具栏进入绘制后可以直接按键闭合。
  (event.currentTarget as HTMLElement)
    .closest<HTMLElement>(".annotation-canvas")
    ?.focus({ preventScroll: true });
  event.preventDefault();
  const point = position(event);
  // 框已确定后只接收框内单击，框外点击不开始第二个矩形。
  const box = rectangleDraft.value;
  if (laneRectangleTool.value && box) {
    const x = (point.x - box.x) / box.width;
    const y = (point.y - box.y) / box.height;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1)
      rectangleKeypoints.value = [...rectangleKeypoints.value, { x, y }];
    return;
  }
  if (props.tool === "point") {
    createGeometry("点", "point", [point]);
    return;
  }
  if (props.tool === "polygon" || isLineTool.value) {
    appendPathPoint(point);
    return;
  }
  if (props.tool === "skeleton-point") {
    if (!skeletonDefinition.value?.points.length) return;
    if (skeletonMethod.value === "point-by-point") {
      skeletonDrawing.append(point);
      return;
    }
  }
  if (props.tool === "ai-rectangle") {
    emit("create", {
      label: activeLabel.value || "AI 建议",
      x: Math.min(84, Math.max(0, point.x - 8)),
      y: Math.min(88, Math.max(0, point.y - 6)),
      width: 16,
      height: 12,
      visible: true,
      // 来源标识表示预标注数据；通过工具新建的对象统一视为人工标注。
      isAiSuggestion: false,
      shape: "rectangle",
    });
    return;
  }
  drawingStart.value = point;
  draft.value = rect(point, point);
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
/** 处理视图平移/缩放、拖拽草稿、立体框深度和折线预览。 */
function handlePointerMove(event: PointerEvent): void {
  if (maskEditing.move(event)) return;
  if (transforming.value) {
    moveTransform(event);
    return;
  }
  const point = position(event);
  if (panStart.value) {
    // 只接收启动平移的同一指针，避免其他触点改变底图位置。
    if (event.pointerId !== panStart.value.pointerId) return;
    // 上拖为正向缩放；只使用纵向位移，水平移动不改变原平移。
    if (panStart.value.mode === "zoom") {
      zoom.value = clampAnnotationZoom(
        panStart.value.zoom *
          Math.exp((panStart.value.clientY - event.clientY) * 0.005),
      );
      return;
    }
    panOffset.value = {
      x: panStart.value.offsetX + event.clientX - panStart.value.clientX,
      y: panStart.value.offsetY + event.clientY - panStart.value.clientY,
    };
    return;
  }
  if (
    props.tool === "polygon" ||
    isLineTool.value ||
    props.tool === "skeleton-point"
  )
    cursorPoint.value = point;
  if (drawingStart.value) draft.value = rect(drawingStart.value, point);
}
/** 平移释放只结束视图拖拽；绘图和对象编辑仍走各自提交入口。 */
function handlePointerUp(event: PointerEvent): void {
  if (maskEditing.finish(event)) return;
  if (panStart.value) {
    if (event.pointerId === panStart.value.pointerId) finishPan();
    return;
  }
  if (transforming.value) {
    finishTransform(event);
    return;
  }
  // 指针捕获期间可能在图像外释放，最后一次 move 缺失时也要约束最终坐标。
  if (drawingStart.value)
    draft.value = rect(drawingStart.value, position(event));
  const next = draft.value;
  const tool = props.tool;
  drawingStart.value = undefined;
  draft.value = undefined;
  if (!next) return;
  if (laneRectangleTool.value) {
    // 按可见像素判断细框，避免放大后仍需拖出底图 1% 的宽高。
    const viewport = imageViewport.value?.getBoundingClientRect();
    if (
      viewport &&
      (next.width / 100) * viewport.width >= 3 &&
      (next.height / 100) * viewport.height >= 3
    )
      rectangleDraft.value = next;
    return;
  }
  if (next.width < 1 || next.height < 1) return;
  if (tool === "skeleton-point") {
    skeletonDrawing.completeWhole(next);
    return;
  }
  if (tool === "cuboid") {
    completeCuboidFace(next);
    return;
  }
  if (tool === "rectangle") completeRectangle(next);
}
// 正在落笔、变形或平移时保持坐标基准，避免按钮缩放中断交互。
const viewControlsDisabled = computed(
  () =>
    props.loading ||
    props.loadFailed ||
    transforming.value ||
    maskEditing.active.value ||
    !!drawingStart.value ||
    !!panStart.value,
);
/** 缩放按钮按当前倍率等比调整。 */
function changeViewZoom(steps: number): void {
  if (viewControlsDisabled.value) return;
  stopCenterAnimation();
  zoom.value = stepAnnotationZoom(zoom.value, steps);
}
/** 自适应恢复初始适配比例和中心位置，不改变标注及绘制草稿。 */
function fitView(): void {
  if (viewControlsDisabled.value) return;
  stopCenterAnimation();
  finishPan();
  zoom.value = 1;
  panOffset.value = { x: 0, y: 0 };
}
/** 滚轮按滚动量调整缩放，并限制在当前工作台的范围内。 */
function handleWheel(event: WheelEvent): void {
  stopCenterAnimation();
  // 医疗序列滚轮用于切层。
  if (props.wheelNavigation) {
    if (event.deltaY) emit("sliceStep", Math.sign(event.deltaY));
    return;
  }
  if (transforming.value || maskEditing.active.value) return;
  const nextZoom = wheelAnnotationZoom(zoom.value, event.deltaY);
  if (nextZoom === zoom.value) return;
  if (props.wheelZoomAtPointer) {
    const bounds = imageViewport.value?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height || panStart.value) return;
    // 补偿缩放导致的屏幕位移，使指针下的图像坐标保持不变。
    const ratioChange = 1 - nextZoom / zoom.value;
    panOffset.value = {
      x:
        panOffset.value.x +
        (event.clientX - (bounds.left + bounds.width / 2)) * ratioChange,
      y:
        panOffset.value.y +
        (event.clientY - (bounds.top + bounds.height / 2)) * ratioChange,
    };
  }
  zoom.value = nextZoom;
}
/** 将拖入的工具类型交由父级更新为当前活动工具。 */
function handleToolDrop(event: DragEvent): void {
  event.preventDefault();
  const tool = event.dataTransfer?.getData("application/x-image-tool");
  if (
    [
      "move",
      "rectangle",
      "point",
      "skeleton-point",
      "line",
      "straight-line",
      "derived-object",
      "ai-rectangle",
      "polygon",
      "mask",
      "cuboid",
    ].includes(tool ?? "")
  )
    emit("toolDrop", tool as ImageAnnotationTool);
}
/** 工具拖入时需明确允许默认被禁止的 drop 事件。 */
function handleToolDragOver(event: DragEvent): void {
  if (event.dataTransfer?.types.includes("application/x-image-tool"))
    event.preventDefault();
}
/** 切帧清理未完成的绘制，保留用户的缩放、平移和工具配置。 */
function resetFrameDraft(): void {
  stopCenterAnimation();
  cancelRangeDrag();
  clearCenterLineSelection();
  paste.cancel();
  maskEditing.cancel();
  hoveredResultId.value = undefined;
  cancelTransform();
  drawingStart.value = undefined;
  draft.value = undefined;
  rectangleDraft.value = undefined;
  rectangleKeypoints.value = [];
  finishPan();
  polygonPoints.value = [];
  skeletonDrawing.reset();
  cursorPoint.value = undefined;
  cuboidFront.value = undefined;
}
watch(
  () => [
    props.frame,
    props.tool,
    props.readonly,
    props.imageUrl,
    props.loading,
    props.loadFailed,
  ],
  resetFrameDraft,
);

/** Enter/Space 在至少三点后闭合，Esc 取消；表单输入保留原按键行为。 */
function handleKeyDown(event: KeyboardEvent): void {
  const target = event.target;
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey
  )
    return;
  // 列表按钮或属性输入仍可能持有焦点；Esc 先取消画布草稿，再交页面取消对象。
  if (event.key === "Escape") {
    if (rangeDrag.value) {
      cancelRangeDrag();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (paste.active.value) {
      paste.cancel();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (
      target instanceof HTMLElement &&
      target.closest(
        '[role="dialog"], [aria-expanded="true"], .ant-select-open',
      )
    )
      return;
    resetFrameDraft();
    return;
  }
  if (
    target instanceof HTMLElement &&
    target.closest(
      'input, textarea, select, button, [contenteditable], [role="combobox"], [role="dialog"]',
    )
  )
    return;
  if (
    !props.readonly &&
    !props.loading &&
    !props.loadFailed &&
    laneRectangleTool.value &&
    rectangleDraft.value &&
    !drawingStart.value &&
    ["Enter", " "].includes(event.key) &&
    !paste.active.value
  ) {
    event.preventDefault();
    completeRectangle(rectangleDraft.value, rectangleKeypoints.value);
    return;
  }
  if (
    (props.tool !== "polygon" && props.tool !== "line") ||
    props.readonly ||
    props.loading ||
    props.loadFailed ||
    !["Enter", " "].includes(event.key)
  )
    return;
  event.preventDefault();
  // 线段至少两点，多边形至少三点；不把首点重复追加到开放线段。
  if (polygonPoints.value.length < (props.tool === "line" ? 2 : 3)) return;
  completePointPath(
    props.tool === "line" ? (props.lineToolName ?? "线段") : "多边形",
    props.tool,
  );
}
/** 点击对象先选择；移动工具从内部开始对象拖拽，空白处才平移底图。 */
function handleSkeletonPointPointerDown(
  event: PointerEvent,
  index: number,
): void {
  const result = selectedSkeleton.value;
  if (result) startTransform(event, result, index);
}

/** 按下对象时选中整体并允许直接拖动，骨骼节点的编辑由独立入口处理。 */
function handleResultPointerDown(
  event: PointerEvent,
  result: ImageAnnotationResult,
): void {
  // Mask 的命中、选择和绘制已由捕获阶段统一处理。
  if (props.tool === "mask" && !props.readonly) return;
  // 单击绘制工具在已有图形上也继续落点，不切走当前绘制流程。
  if (
    (props.tool === "polygon" ||
      isLineTool.value ||
      props.tool === "cuboid" ||
      props.tool === "skeleton-point" ||
      props.tool === "point") &&
    !props.readonly
  )
    return;
  event.stopPropagation();
  if (
    event.button !== 0 ||
    event.isPrimary === false ||
    props.loading ||
    props.loadFailed
  )
    return;
  emit("select", result.id);
  startTransform(event, result);
}

/** 绘制工具由画布接管；选择模式下复用对象选择和拖动。 */
function handleOutlinePointerDown(
  event: PointerEvent,
  result: ImageAnnotationResult,
): void {
  if (derivedMode.value) {
    handleDerivedBoundary(event, result);
    return;
  }
  if (
    !props.outlineSelection ||
    (props.tool && props.tool !== "move" && !props.readonly)
  )
    return;
  if (event.button === 0) canvasRoot.value?.focus({ preventScroll: true });
  const points = result.points;
  if (
    event.shiftKey &&
    event.button === 0 &&
    event.isPrimary !== false &&
    !event.defaultPrevented &&
    props.tool === "move" &&
    !props.readonly &&
    !props.loading &&
    !props.loadFailed &&
    !props.externalPointerInteraction &&
    !transforming.value &&
    !panStart.value &&
    !paste.active.value &&
    !hasDerivedGeometry(result) &&
    result.shape === "line" &&
    points &&
    points.length >= 2 &&
    !isStraightLine(result)
  ) {
    event.stopPropagation();
    event.preventDefault();
    emit("select", result.id);
    const { x, y, width, height } = result;
    handleTransformCommit(result.id, {
      x,
      y,
      width,
      height,
      points: [...points].reverse(),
      ...(result.subLines && { subLines: reverseSubLines(result.subLines) }),
    });
    return;
  }
  handleResultPointerDown(event, result);
}

/** 按派生工具配置识别线条，同时兼容已记录来源的中心线。 */
function isDerivedLine(result: ImageAnnotationResult): boolean {
  return (
    result.shape === "line" &&
    (hasDerivedGeometry(result) ||
      (props.toolLabels?.["derived-object"]?.some(
        ({ label }) => label === result.label,
      ) ??
        false))
  );
}

/** 仅允许折线及以折线点序列保存的曲线作为边界。 */
function isDerivedBoundary(result: ImageAnnotationResult): boolean {
  if (derivedMode.value === "guide")
    return isCenterLine(result) && (result.points?.length ?? 0) >= 2;
  return (
    result.shape === "line" &&
    !isDerivedLine(result) &&
    (result.points?.length ?? 0) >= 2 &&
    !isStraightLine(result)
  );
}

/** 配置切换或取消草稿时，清除当前边界选择和提示。 */
function clearCenterLineSelection(): void {
  firstBoundaryId.value = undefined;
  firstRange.value = undefined;
  pendingCut.value = undefined;
  centerLineFailed.value = false;
}

/** 确认同一条线上的两个截取点，按基线方向排列。 */
function handleBoundaryCut(
  event: PointerEvent,
  result: ImageAnnotationResult,
): AnnotationLineRange | undefined {
  const start = pendingCut.value;
  if ((start && start.id !== result.id) || result.id === firstBoundaryId.value)
    return;
  const cut = projectLineCut(
    result.points!,
    position(event),
    (props.imageWidth ?? 2560) / (props.imageHeight ?? 1440),
  );
  if (!cut) return;
  if (!start) {
    pendingCut.value = {
      id: result.id,
      position: cut.position,
      point: cut.point,
      color: getImageAnnotationLabelColor(result),
    };
    return;
  }
  if (Math.abs(cut.position - start.position) < 1e-6) return;
  pendingCut.value = undefined;
  return [
    Math.min(start.position, cut.position),
    Math.max(start.position, cut.position),
  ];
}

/** 按选择顺序取得两条来源线，再提交对应的派生几何。 */
function handleDerivedBoundary(
  event: PointerEvent,
  result: ImageAnnotationResult,
): void {
  if (
    event.button !== 0 ||
    event.isPrimary === false ||
    event.defaultPrevented ||
    panStart.value ||
    !isDerivedBoundary(result)
  )
    return;

  event.stopPropagation();
  event.preventDefault();
  closeToolPanel();
  canvasRoot.value?.focus({ preventScroll: true });
  const range = choosingCuts.value
    ? handleBoundaryCut(event, result)
    : undefined;
  if (choosingCuts.value && !range) return;
  if (derivedMode.value === "single") {
    const source = {
      boundaryId: result.id,
      imageWidth: props.imageWidth ?? 2560,
      imageHeight: props.imageHeight ?? 1440,
      side: "left" as const,
      distance: 40,
      ...(range && { range }),
    };
    const points = createSingleCenterLine(result.points!, source);
    centerLineFailed.value = points.length < 2;
    if (!centerLineFailed.value) {
      emit("create", {
        label: derivedLabel.value,
        shape: "line",
        points,
        ...pointBounds(points, 3),
        visible: true,
        isAiSuggestion: false,
        singleCenterLineSource: source,
      });
    }
    return;
  }
  if (firstBoundaryId.value === result.id) return;
  centerLineFailed.value = false;
  const first = visibleResults.value.find(
    ({ id }) => id === firstBoundaryId.value,
  );
  if (!first?.points || !isDerivedBoundary(first)) {
    firstBoundaryId.value = result.id;
    firstRange.value = range;
    return;
  }
  const imageAspectRatio =
    (props.imageWidth ?? 2560) / (props.imageHeight ?? 1440);
  const guide = derivedMode.value === "guide";
  const ranges: [AnnotationLineRange, AnnotationLineRange] | undefined =
    firstRange.value && range ? [firstRange.value, range] : undefined;
  const points = guide
    ? createGuideLine(first.points, result.points!, imageAspectRatio)
    : createCenterLine(first.points, result.points!, imageAspectRatio, ranges);
  clearCenterLineSelection();
  if (points.length < 2) {
    centerLineFailed.value = true;
    return;
  }
  emit("create", {
    label: derivedLabel.value,
    shape: "line",
    points,
    ...pointBounds(guide ? sampleGuideLine(points) : points, 3),
    visible: true,
    isAiSuggestion: false,
    [guide ? "guideLineSource" : "centerLineSource"]: {
      boundaryIds: [first.id, result.id],
      imageAspectRatio,
      ...(ranges && { ranges }),
    },
  });
}

function isStraightLine(result: ImageAnnotationResult): boolean {
  return (
    props.toolLabels?.["straight-line"]?.some(
      ({ label }) => label === result.label,
    ) ?? false
  );
}

function editablePath(event: MouseEvent): ImageAnnotationResult | undefined {
  const result = selectedPolygon.value;
  if (
    event.button !== 0 ||
    (props.outlineSelection && (event.shiftKey || event.altKey)) ||
    props.externalPointerInteraction ||
    props.medicalNavigation ||
    transforming.value ||
    paste.active.value ||
    !result ||
    !isResultDisplayed(result.id) ||
    (result.shape === "line" && isStraightLine(result))
  )
    return undefined;
  return result;
}

function commitPathPoints(
  result: ImageAnnotationResult,
  points: ImageAnnotationPoint[],
  subLinePatch: Pick<
    ImageAnnotationGeometry,
    "subLines" | "choiceAttributes"
  > = {},
): void {
  handleTransformCommit(result.id, {
    ...bounds({ ...result, points }),
    points,
    ...subLinePatch,
  });
}

function handleVertexDoubleClick(event: MouseEvent, index: number): void {
  const result = editablePath(event);
  const points = result?.points;
  if (!result || !points?.[index]) return;
  const minimum = result.shape === "polygon" ? 3 : 2;
  if (points.length <= minimum) return;
  event.preventDefault();
  commitPathPoints(
    result,
    points.filter((_, pointIndex) => pointIndex !== index),
    removeSubLineVertex(result, index),
  );
}

/** 在选中对象的最近边上插入顶点，按屏幕像素命中，避免缩放或宽高比改变命中范围。 */
function handlePathDoubleClick(event: MouseEvent): void {
  const result = editablePath(event);
  const points = result?.points;
  const viewport = imageViewport.value?.getBoundingClientRect();
  if (
    !result ||
    !points ||
    points.length < (result.shape === "polygon" ? 3 : 2) ||
    !viewport?.width ||
    !viewport.height ||
    (event.target instanceof Element &&
      event.target.closest(".ac-polygon-vertex, .ac-result-label"))
  )
    return;

  const edgeCount =
    result.shape === "polygon" ? points.length : points.length - 1;
  const scaleX = viewport.width / 100;
  const scaleY = viewport.height / 100;
  const pointerX = event.clientX - viewport.left;
  const pointerY = event.clientY - viewport.top;
  const hitRadius = pathHitWidth.value / 2;
  let nearest:
    | { index: number; fraction: number; distance: number }
    | undefined;
  for (let index = 0; index < edgeCount; index++) {
    const start = points[index]!;
    const end = points[(index + 1) % points.length]!;
    const dx = (end.x - start.x) * scaleX;
    const dy = (end.y - start.y) * scaleY;
    const lengthSquared = dx * dx + dy * dy;
    if (!lengthSquared) continue;
    const x = pointerX - start.x * scaleX;
    const y = pointerY - start.y * scaleY;
    const fraction = Math.max(
      0,
      Math.min(1, (x * dx + y * dy) / lengthSquared),
    );
    const distance = Math.hypot(x - fraction * dx, y - fraction * dy);
    if (!nearest || distance < nearest.distance)
      nearest = { index, fraction, distance };
  }
  if (
    !nearest ||
    nearest.distance > hitRadius ||
    nearest.fraction === 0 ||
    nearest.fraction === 1
  )
    return;
  const { index, fraction } = nearest;
  const start = points[index]!;
  const end = points[(index + 1) % points.length]!;
  const nextPoints = points.slice();
  nextPoints.splice(index + 1, 0, {
    x: start.x + fraction * (end.x - start.x),
    y: start.y + fraction * (end.y - start.y),
  });
  event.preventDefault();
  commitPathPoints(
    result,
    nextPoints,
    result.subLines
      ? {
          subLines: result.subLines.map((segment) => ({
            ...segment,
            endIndex: segment.endIndex + Number(segment.endIndex > index),
          })),
        }
      : {},
  );
}
// 公开画布边界及工具配置入口，绘图状态仍由画布自身管理。
defineExpose({
  element: canvasRoot,
  centerOnPoint,
  centerOnResult,
  openToolPanel,
  closeToolPanel,
  toggleToolPanel,
  startPaste,
  cancelPaste: paste.cancel,
});
</script>

<template>
  <section
    ref="canvasRoot"
    class="annotation-canvas"
    :class="{ 'annotation-canvas--panel-open': resultPanelOpen }"
    :aria-label="wheelNavigation ? '医疗影像标注画布' : '2D 图像标注画布'"
    tabindex="0"
    @keydown="handleKeyDown"
  >
    <AnnotationCanvasControls
      v-if="showViewControls"
      :light="light"
      :show-labels="showLabels !== false"
      :hide-label-toggle="outlineSelection"
      :only-selected="displaySettings?.onlySelected === true"
      :show-annotations="displaySettings?.showAnnotations !== false"
      :view-disabled="viewControlsDisabled"
      :zoom-in-disabled="zoom >= MAX_ANNOTATION_ZOOM"
      :zoom-out-disabled="zoom <= MIN_ANNOTATION_ZOOM"
      :scene-photos-open="scenePhotosOpen"
      @zoom-in="changeViewZoom(1)"
      @zoom-out="changeViewZoom(-1)"
      @fit="fitView"
      @show-labels-change="emit('showLabelsChange', $event)"
      @only-selected-change="emit('onlySelectedChange', $event)"
      @show-annotations-change="emit('showAnnotationsChange', $event)"
      @toggle-scene-photos="emit('toggleScenePhotos')"
    />
    <slot name="overlay" />
    <AnnotationToolPanel
      v-if="toolPanelOpen && panelTool"
      :key="tool ?? undefined"
      v-model:center-line-drawing="centerLineDrawing"
      v-model:center-line-truncation="centerLineTruncation"
      :tool="panelTool"
      :fixed-rectangle-method="outlineSelection"
      :title-override="panelTitle"
      :label="panelLabel"
      :label-options="
        panelTool === 'skeleton-point'
          ? skeletonLabels.options.value
          : undefined
      "
      :loading="panelTool === 'skeleton-point' && skeletonLabels.loading.value"
      :status-message="
        panelTool === 'skeleton-point'
          ? skeletonLabels.message.value
          : undefined
      "
      :labels="labelOptions"
      :light="light"
      :tools-element="toolsElement"
      :canvas-element="canvasRoot"
      :mask-tool="maskTool"
      :brush-size="brushSize"
      :mask-tolerance="maskTolerance"
      :skeleton-method="skeletonMethod"
      @skeleton-method-change="handleSkeletonMethodChange"
      @mask-tool-change="handleMaskToolChange"
      @brush-size-change="brushSize = $event"
      @mask-tolerance-change="maskTolerance = $event"
      @label-change="handleLabelChange"
      @close="closeToolPanel"
    />
    <div
      class="ac-stage"
      :aria-busy="loading"
      :data-frame="frame"
      :class="{
        'ac-stage--pan-ready':
          !placingReviewComment && (!tool || tool === 'move'),
        'ac-stage--review-comment': placingReviewComment,
        'ac-stage--outline-selection':
          outlineSelection && (!tool || tool === 'move'),
        'ac-stage--panning': isPanning,
        'ac-stage--mask-cursor': maskCursorVisible,
        'ac-stage--pasting': paste.active.value,
      }"
      @pointerdown="handlePointerDown"
      @pointerdown.capture="handlePanPointerDown"
      @click.capture="handleReviewCommentClick"
      @pointermove="handlePointerMove"
      @pointermove.capture="handleStagePointerMove"
      @pointerenter="handleStagePointerMove"
      @pointerleave="clearPointerPosition"
      @pointerup="handlePointerUp"
      @pointercancel="handlePointerCancel"
      @lostpointercapture="handleLostPointerCapture"
      @dblclick="handlePathDoubleClick"
      @contextmenu.prevent
      @wheel.prevent="handleWheel"
      @dragover="handleToolDragOver"
      @drop="handleToolDrop"
    >
      <div v-if="drawingPrompt" class="ac-center-line-prompt" role="status">
        {{ drawingPrompt }}
      </div>
      <div
        v-if="!loading && !loadFailed"
        ref="imageViewport"
        class="ac-image-viewport"
        :class="{ 'ac-image-viewport--image': imageUrl }"
        :style="imageViewportStyle"
      >
        <template v-if="imageUrl">
          <slot name="sample-image" :appearance="imageAppearanceStyle">
            <img
              class="ac-sample-image"
              :style="imageAppearanceStyle"
              :src="imageUrl"
              :alt="imageName"
              draggable="false"
            />
          </slot>
        </template>
        <div
          v-else
          class="ac-scene"
          :style="frameSceneStyle"
          aria-hidden="true"
        >
          <span class="ac-scene-road" /><span
            class="ac-scene-lane ac-scene-lane--one"
          /><span class="ac-scene-lane ac-scene-lane--two" /><span
            class="ac-scene-car ac-scene-car--one"
          /><span class="ac-scene-car ac-scene-car--two" /><span
            class="ac-scene-person"
          />
        </div>
        <svg
          class="ac-geometry-layer"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            v-for="path in motionPathPoints"
            :key="`motion-${path.id}`"
            :points="path.points"
            class="ac-motion-path"
          />
          <polyline
            v-if="cutPreview"
            :points="cutPreview"
            class="ac-geometry ac-geometry--line ac-cut-selection"
          />
          <g
            v-for="{ result, ghost, key } in geometryResults"
            :key="key"
            :class="{
              'ac-geometry-ghost': ghost,
              'ac-geometry-derived': outlineSelection && isDerivedLine(result),
              'ac-outline-target': outlineSelection && !ghost,
              'ac-center-line-boundary--selected':
                !ghost && !choosingCuts && result.id === firstBoundaryId,
              'ac-geometry-active':
                !ghost &&
                (result.id === selectedResultId ||
                  result.id === hoveredResultId),
            }"
            :style="{
              '--ac-label-color': getImageAnnotationLabelColor(result),
            }"
            @pointerdown="!ghost && handleOutlinePointerDown($event, result)"
          >
            <path
              v-if="
                outlineSelection &&
                !ghost &&
                (!tool ||
                  tool === 'move' ||
                  readonly ||
                  (derivedMode && isDerivedBoundary(result)))
              "
              :d="outlinePath(result)"
              class="ac-outline-hit"
            />
            <path
              v-if="
                outlineSelection &&
                (!result.shape || result.shape === 'rectangle')
              "
              :d="outlinePath(result)"
              class="ac-geometry ac-geometry--rectangle"
            />
            <rect
              v-else-if="
                ghost && (!result.shape || result.shape === 'rectangle')
              "
              :x="result.x"
              :y="result.y"
              :width="result.width"
              :height="result.height"
              class="ac-geometry"
            />
            <path
              v-if="result.guideLineSource"
              :d="outlinePath(result)"
              class="ac-geometry ac-geometry--line"
            />
            <template
              v-else-if="
                (result.shape === 'skeleton' && !result.skeleton) ||
                result.shape === 'line'
              "
            >
              <polyline
                v-for="(stroke, index) in lineStrokes(result)"
                :key="index"
                :points="stroke.points"
                class="ac-geometry ac-geometry--line"
                :class="{ 'ac-geometry--dashed': stroke.dashed }"
                :style="{ '--ac-label-color': stroke.color }"
              />
            </template>
            <polygon
              v-else-if="result.shape === 'polygon'"
              :points="svgPoints(result.points ?? [])"
              class="ac-geometry ac-geometry--polygon"
            />
            <g
              v-else-if="result.shape === 'cuboid'"
              class="ac-geometry ac-geometry--cuboid"
            >
              <polygon :points="cuboidFaces(result).front" />
              <polygon :points="cuboidFaces(result).back" />
              <polygon
                v-for="(side, index) in cuboidFaces(result).sides"
                :key="'side-' + index"
                :points="side"
                class="ac-cuboid-side"
              />
              <line
                v-for="(edge, index) in cuboidFaces(result).edges"
                :key="index"
                v-bind="edge"
              />
            </g>
          </g>
          <polyline
            v-for="arrow in polylineArrows"
            :key="arrow.id"
            :points="svgPoints(arrow.points)"
            class="ac-polyline-arrow"
          />
          <rect
            v-if="laneRectanglePreview"
            v-bind="laneRectanglePreview"
            class="ac-geometry ac-geometry--rectangle"
            :style="activeLabelStyle"
          />
          <polyline
            v-if="annotationsVisible && polygonPoints.length"
            :points="previewPolygon"
            class="ac-geometry ac-polygon-draft"
            :class="{ 'ac-geometry--line': isLineTool }"
            :style="activeLabelStyle"
          />
          <g
            v-if="annotationsVisible && cuboidFront"
            class="ac-geometry ac-geometry--draft ac-geometry--cuboid"
            :style="activeLabelStyle"
          >
            <rect
              :x="cuboidFront.x"
              :y="cuboidFront.y"
              :width="cuboidFront.width"
              :height="cuboidFront.height"
            />
            <rect v-if="draft" v-bind="draft" />
            <line
              v-for="(edge, index) in cuboidPreviewEdges"
              :key="index"
              v-bind="edge"
            />
          </g>
        </svg>
        <AnnotationPointMarker
          v-for="{ result, ghost, key } in pointResults"
          :key="key"
          :point="result.points?.[0]"
          :color="getImageAnnotationLabelColor(result)"
          :zoom="zoom"
          :ghost="ghost"
        />
        <AnnotationSkeletonLayer
          v-for="skeleton in skeletonResults"
          :key="`skeleton-${skeleton.key}`"
          :definition="skeleton.definition"
          :points="skeleton.points"
          :point-states="skeleton.pointStates"
          :zoom="zoom"
          :ghost="skeleton.ghost"
          :active="skeleton.active"
          :editable="skeleton.editable"
          @point-pointer-down="handleSkeletonPointPointerDown"
        />
        <AnnotationSkeletonLayer
          v-if="
            annotationsVisible &&
            skeletonDefinition &&
            skeletonDraftPoints.length
          "
          :definition="skeletonDefinition"
          :points="skeletonDraftPoints"
          :zoom="zoom"
        />
        <svg
          v-if="rangeHandles.length"
          class="ac-geometry-layer ac-center-line-handles"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon
            v-for="handle in rangeHandles"
            :key="handle.key"
            class="ac-center-line-handle"
            :class="{ 'ac-center-line-handle--draggable': canDragRange }"
            :points="handle.points"
            :stroke="handle.stroke"
            @pointerdown.stop="startRangeDrag($event, handle)"
            @pointermove.stop="moveRangeDrag"
            @pointerup.stop="finishRangeDrag"
            @pointercancel.stop="cancelRangeDrag"
            @lostpointercapture.stop="cancelRangeDrag"
            @dblclick.stop
          />
        </svg>
        <svg
          v-if="
            pendingCut ||
            selectedVertexResult ||
            selectedGuidePoints.length ||
            laneRectangleSelection ||
            rectangleKeypointMarkers.length ||
            subLineMarkers.length ||
            (annotationsVisible && polygonPoints.length)
          "
          class="ac-geometry-layer ac-vertex-layer"
          :class="{
            'ac-vertex-layer--light': light,
            'ac-vertex-layer--lane': outlineSelection,
          }"
          aria-hidden="true"
        >
          <g
            v-if="laneRectangleSelection"
            :stroke="laneRectangleSelection.color"
          >
            <rect
              v-for="handle in laneRectangleSelection.handles"
              :key="handle.mode"
              class="ac-rectangle-handle"
              :class="{ 'ac-rotation-handle': handle.mode === 'rotate' }"
              :x="`${handle.x}%`"
              :y="`${handle.y}%`"
              :width="squareHandleSize"
              :height="squareHandleSize"
              :data-handle="handle.mode"
              @pointerdown.stop="
                startTransform($event, laneRectangleSelection.box, handle.mode)
              "
            >
              <title v-if="handle.mode === 'rotate'">
                {{ t("laneLineProject.rotateRectangle") }}
              </title>
            </rect>
          </g>
          <circle
            v-for="marker in rectangleKeypointMarkers"
            :key="marker.key"
            class="ac-polygon-vertex ac-rectangle-keypoint"
            :class="{ 'ac-polygon-vertex--draft': !marker.draggable }"
            :cx="`${marker.x}%`"
            :cy="`${marker.y}%`"
            :r="3.5 / zoom"
            fill="#fff"
            :style="{ '--ac-point-color': marker.color }"
            @pointerdown.stop="
              handleRectangleKeypointDown($event, marker.index)
            "
          />
          <circle
            v-if="pendingCut"
            class="ac-cut-marker"
            :cx="`${pendingCut.point.x}%`"
            :cy="`${pendingCut.point.y}%`"
            :r="4 / zoom"
            :stroke="pendingCut.color"
          />
          <circle
            v-for="point in selectedGuidePoints"
            :key="point.index"
            class="ac-guide-point"
            :class="{ 'ac-guide-point--draggable': point.draggable }"
            :cx="`${point.x}%`"
            :cy="`${point.y}%`"
            :r="4 / zoom"
            :stroke="point.color"
            @pointerdown.stop="handleGuidePointDown($event, point.index)"
          />
          <template v-if="annotationsVisible && lanePolygonDraft">
            <rect
              v-for="(point, index) in polygonPoints"
              :key="`draft-polygon-handle-${index}`"
              class="ac-polygon-vertex ac-polygon-vertex--draft ac-polygon-handle"
              :x="`${point.x}%`"
              :y="`${point.y}%`"
              :width="squareHandleSize"
              :height="squareHandleSize"
              :style="{
                '--ac-point-color': getImageAnnotationLabelColor(activeLabel),
              }"
            />
          </template>
          <template v-else-if="annotationsVisible">
            <circle
              v-for="(point, index) in polygonPoints"
              :key="`draft-vertex-${index}`"
              class="ac-polygon-vertex ac-polygon-vertex--draft"
              :cx="`${point.x}%`"
              :cy="`${point.y}%`"
              :r="3.5 / zoom"
              :fill="
                outlineSelection
                  ? '#fff'
                  : getImageAnnotationLabelColor(activeLabel)
              "
              :style="{
                '--ac-point-color': getImageAnnotationLabelColor(activeLabel),
              }"
            />
          </template>
          <circle
            v-for="marker in subLineMarkers"
            :key="marker.key"
            class="ac-polygon-vertex ac-polygon-vertex--draft ac-sub-line-marker"
            :cx="`${marker.x}%`"
            :cy="`${marker.y}%`"
            :r="3.5 / zoom"
            fill="#ff4d4f"
            :style="{ '--ac-point-color': marker.color }"
          />
          <template v-if="selectedVertexResult && lanePolygonSelected">
            <rect
              v-for="(point, index) in selectedVertexResult.points"
              :key="`polygon-handle-${selectedVertexResult.id}-${index}`"
              class="ac-polygon-vertex ac-polygon-handle"
              :x="`${point.x}%`"
              :y="`${point.y}%`"
              :width="squareHandleSize"
              :height="squareHandleSize"
              :data-vertex-index="index"
              :style="{
                '--ac-point-color':
                  getImageAnnotationLabelColor(selectedVertexResult),
              }"
              @pointerdown.stop="
                startTransform($event, selectedVertexResult, index)
              "
              @dblclick.stop="handleVertexDoubleClick($event, index)"
            />
          </template>
          <template v-else-if="selectedVertexResult">
            <circle
              v-for="(point, index) in selectedVertexResult.points"
              :key="`vertex-${selectedVertexResult.id}-${index}`"
              class="ac-polygon-vertex"
              :cx="`${point.x}%`"
              :cy="`${point.y}%`"
              :r="3.5 / zoom"
              :data-vertex-index="index"
              :style="{
                '--ac-point-color':
                  getImageAnnotationLabelColor(selectedVertexResult),
              }"
              :fill="
                outlineSelection
                  ? isSubLineSplit(selectedVertexResult, index)
                    ? '#ff4d4f'
                    : '#fff'
                  : getImageAnnotationLabelColor(selectedVertexResult)
              "
              @pointerdown.stop="
                startTransform($event, selectedVertexResult, index)
              "
              @dblclick.stop="handleVertexDoubleClick($event, index)"
            />
          </template>
        </svg>
        <span
          v-for="marker in motionMarkers"
          :key="marker.key"
          class="ac-motion-marker"
          :class="{ 'ac-motion-marker--current': marker.current }"
          :style="marker.style"
          aria-hidden="true"
        />
        <AnnotationMaskLayer
          v-for="result in renderedMasks"
          :key="`mask-${result.id}`"
          :mask="result.mask"
          :color="getImageAnnotationLabelColor(result)"
          :selected="result.id === selectedResultId"
        />
        <AnnotationMaskLayer
          v-if="annotationsVisible && maskDraft"
          :mask="maskDraft"
          :color="getImageAnnotationLabelColor(maskEditingLabel ?? activeLabel)"
          selected
        />
        <button
          v-for="result in resultTargets"
          :key="`target-${result.id}`"
          type="button"
          class="ac-result"
          :class="{
            'ac-result--raised':
              Boolean(displaySettings) && result.id === selectedResultId,
            'ac-result--selected':
              result.id === selectedResultId &&
              result.shape !== 'polygon' &&
              result.shape !== 'line' &&
              result.shape !== 'cuboid' &&
              result.shape !== 'point' &&
              result.shape !== 'mask' &&
              result.shape !== 'skeleton',
            'ac-result--mask': result.shape === 'mask',
            'ac-result--skeleton': result.shape === 'skeleton',
            'ac-result--ai': result.isAiSuggestion,
            'ac-result--movable': tool === 'move' && !readonly,
            'ac-result--rectangle':
              !result.shape || result.shape === 'rectangle',
          }"
          :style="{
            left: `${bounds(result).x}%`,
            top: `${bounds(result).y}%`,
            width: `${bounds(result).width}%`,
            height: `${bounds(result).height}%`,
            '--ac-label-color': getImageAnnotationLabelColor(result),
          }"
          @pointerdown="handleResultPointerDown($event, result)"
          @pointerenter="hoveredResultId = result.id"
          @pointerleave="hoveredResultId = undefined"
        >
          <span
            v-if="
              showLabels !== false &&
              resultLabel(result) &&
              (!result.shape ||
                result.shape === 'rectangle' ||
                result.shape === 'mask' ||
                result.shape === 'polygon' ||
                result.shape === 'line' ||
                result.shape === 'cuboid' ||
                result.shape === 'point' ||
                result.shape === 'skeleton')
            "
            class="ac-result-label"
            :style="resultLabelStyle(result)"
            :class="{
              'ac-result-label--corner':
                Boolean(displaySettings) || result.shape === 'skeleton',
            }"
          >
            <span
              v-for="item in resultLabelItems(result)"
              :key="item.field"
              class="ac-result-label-item"
              >{{ item.text }}</span
            >
          </span>
        </button>
        <div
          v-if="
            selectedBox &&
            (!outlineSelection || selectedBox.shape === 'skeleton')
          "
          class="ac-transform-bounds"
          :class="{
            'ac-transform-bounds--skeleton': Boolean(selectedSkeleton),
          }"
          :style="selectedBoxStyle"
        >
          <span
            v-for="edge in resizeEdges"
            :key="`edge-${edge.mode}`"
            class="ac-transform-edge"
            :class="edge.className"
            :title="t(`imageAnnotationCanvas.resize.${edge.mode}`)"
            @pointerdown.stop="startTransform($event, selectedBox, edge.mode)"
          />
          <span
            v-for="handle in resizeHandles"
            :key="handle.mode"
            class="ac-transform-handle"
            :class="handle.className"
            :title="t(`imageAnnotationCanvas.resize.${handle.mode}`)"
            @pointerdown.stop="startTransform($event, selectedBox, handle.mode)"
          />
        </div>
        <span
          v-if="
            annotationsVisible &&
            draft &&
            !laneRectangleTool &&
            tool !== 'skeleton-point' &&
            !cuboidFront
          "
          class="ac-result ac-result--draft"
          :style="{
            left: `${draft.x}%`,
            top: `${draft.y}%`,
            width: `${draft.width}%`,
            height: `${draft.height}%`,
            ...activeLabelStyle,
          }"
        />
        <slot
          name="image-overlay"
          :viewport="imageViewport"
          :zoom="zoom"
          :annotations-visible="annotationsVisible"
          :isolated-result-id="isolatedResultId"
        />
        <AnnotationPastePreview
          v-if="annotationsVisible && pastePreview"
          :result="pastePreview"
          :zoom="zoom"
          :image-aspect="outlineSelection ? viewportAspect() : undefined"
        />
      </div>
      <div
        v-if="measurementVisible"
        class="ac-measurement"
        :style="measurementStyle"
        aria-hidden="true"
      >
        <div class="ac-measurement-horizontal" />
        <div class="ac-measurement-vertical" />
      </div>
      <div
        v-if="maskCursorVisible"
        class="ac-mask-cursor"
        :style="maskCursorStyle"
        aria-hidden="true"
      />
      <div
        v-if="skeletonCursor"
        class="ac-skeleton-cursor font-sm"
        :style="{
          left: `${skeletonCursor.screenX}px`,
          top: `${skeletonCursor.screenY}px`,
        }"
      >
        <span
          class="ac-skeleton-cursor-dot"
          :style="{ backgroundColor: skeletonCursor.color }"
        />{{ skeletonCursor.name }}
      </div>
      <slot name="stage-overlay" />
      <div v-if="loading || loadFailed" class="ac-frame-state" role="status">
        <span>{{
          t(
            loadFailed
              ? "imageAnnotationTimeline.loadFailed"
              : "imageAnnotationTimeline.loading",
          )
        }}</span>
        <a-button v-if="loadFailed" size="small" @click.stop="emit('retry')">{{
          t("imageAnnotationTimeline.retry")
        }}</a-button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="less">
.ac-skeleton-cursor {
  position: absolute;
  z-index: 15;
  pointer-events: none;
  transform: translate(14px, 14px);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  color: #fff;
  background: #0b1220e6;
  border-radius: 4px;
  white-space: nowrap;
}
.ac-skeleton-cursor-dot {
  width: 8px;
  height: 8px;
  border: 1px solid #fff;
  border-radius: 50%;
}
.annotation-canvas {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: 10px;
  margin-right: calc(
    var(--iaw-function-rail-width, 48px) + var(--iaw-card-gap, 12px)
  );
  overflow: visible;
  background: transparent;
  outline: 0;
  transition: var(--iaw-panel-width-transition, margin-right 0.2s ease);
}
.ac-frame-state {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: inherit;
  background: inherit;
}
.ac-geometry-ghost {
  pointer-events: none;
}
/* 拖影只展示半透明轮廓，内部保持空心，避免遮挡底图。 */
.ac-geometry-ghost .ac-geometry {
  fill: none;
  stroke: var(--ac-label-color, var(--dm-primary));
  stroke-opacity: 0.6;
  stroke-width: 2px;
}
.ac-motion-path {
  fill: none;
  stroke: var(--dm-primary);
  stroke-width: 1.5px;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  pointer-events: none;
}
.ac-motion-marker {
  position: absolute;
  z-index: 7;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--dm-primary);
  opacity: 0.45;
  pointer-events: none;
}
.ac-motion-marker--current {
  opacity: 1;
}
.annotation-canvas--panel-open {
  margin-right: calc(
    var(--iaw-result-panel-width, 358px) + var(--iaw-card-gap, 12px)
  );
}
.ac-stage {
  container-type: size;
  position: relative;
  flex: 1;
  overflow: hidden;
  touch-action: none;
  border: 1px solid var(--iaw-card-border, #20314a);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--iaw-card-bg, #0b1220);
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
  cursor: crosshair;
}
.ac-stage--pan-ready {
  cursor: grab;
}
.ac-stage.ac-stage--review-comment,
.ac-stage.ac-stage--review-comment :deep(*) {
  cursor: crosshair;
}
.ac-stage.ac-stage--pasting,
.ac-stage.ac-stage--pasting :deep(*) {
  cursor: crosshair;
}
/* 圆环放在未缩放的画布层；外径包含边框，并让所有底图/对象使用同一个光标。 */
.ac-stage.ac-stage--mask-cursor,
.ac-stage.ac-stage--mask-cursor :deep(*) {
  cursor: none;
}
.ac-mask-cursor {
  position: absolute;
  z-index: 11;
  box-sizing: border-box;
  border: 1px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 1px #000;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.ac-measurement {
  position: absolute;
  inset: 0;
  z-index: 10;
  pointer-events: none;
}
.ac-measurement-horizontal,
.ac-measurement-vertical {
  position: absolute;
  background: #fff;
}
.ac-measurement-horizontal {
  top: var(--ac-measurement-y);
  left: 0;
  width: 100%;
  height: 1px;
}
.ac-measurement-vertical {
  top: 0;
  left: var(--ac-measurement-x);
  width: 1px;
  height: 100%;
}
.ac-stage--panning {
  cursor: grabbing;
}
.ac-stage--outline-selection,
.ac-stage--outline-selection .ac-polygon-vertex,
.ac-stage--outline-selection .ac-transform-edge,
.ac-stage--outline-selection .ac-transform-handle {
  cursor: default;
}
.ac-image-viewport {
  position: absolute;
  inset: 8% 10%;
  transform-origin: center;
}
.ac-image-viewport--image {
  inset: auto;
  top: 50%;
  left: 50%;
  // 100% 以完整适配绘图区为基准，仅因图片比例保留单个方向的空白。
  width: min(100cqw, calc(100cqh * var(--ac-image-aspect-ratio)));
  aspect-ratio: var(--ac-image-aspect-ratio);
  translate: -50% -50%;
}
.ac-sample-image {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  user-select: none;
  pointer-events: none;
}
.ac-scene {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border: 1px solid #314157;
  background: linear-gradient(
    135deg,
    #6d8493 0 24%,
    #8ba0a7 24% 39%,
    #697982 39% 100%
  );
}
.ac-scene::before {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(255, 255, 255, 0.12) 1px, transparent 1px),
    linear-gradient(0deg, rgba(255, 255, 255, 0.08) 1px, transparent 1px);
  background-size: 44px 44px;
  content: "";
}
.ac-scene-road {
  position: absolute;
  top: -18%;
  left: 36%;
  width: 35%;
  height: 140%;
  transform: rotate(16deg);
  background: #313d46;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.25);
}
.ac-scene-lane {
  position: absolute;
  z-index: 1;
  width: 2px;
  height: 120%;
  background: repeating-linear-gradient(
    to bottom,
    #f7d65a 0 24px,
    transparent 24px 44px
  );
  transform: rotate(16deg);
}
.ac-scene-lane--one {
  top: -9%;
  left: 51%;
}
.ac-scene-lane--two {
  top: -8%;
  left: 58%;
}
.ac-scene-car {
  position: absolute;
  z-index: 2;
  width: 12%;
  height: 20%;
  border-radius: 10px;
  background: #e7edf1;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.32);
}
.ac-scene-car--one {
  top: calc(41% + var(--ac-frame-offset, 0%));
  left: 25%;
  transform: rotate(-22deg);
}
.ac-scene-car--two {
  top: calc(32% - var(--ac-frame-offset, 0%));
  left: 65%;
  transform: rotate(20deg);
  background: #b9c7cd;
}
.ac-scene-person {
  position: absolute;
  z-index: 2;
  top: calc(59% + var(--ac-frame-offset, 0%));
  left: 78%;
  width: 2.5%;
  height: 7%;
  border-radius: 50% 50% 35% 35%;
  background: #202a30;
}
.ac-geometry-layer {
  position: absolute;
  z-index: 5;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.ac-geometry {
  fill: var(--ac-label-color, #00d2aa);
  fill-opacity: var(--ac-result-opacity, 0);
  stroke: var(--ac-label-color, #00d2aa);
  stroke-width: var(--ac-border-width, 0.45);
  vector-effect: non-scaling-stroke;
}
.ac-geometry--line,
.ac-geometry--rectangle {
  /* non-scaling-stroke 抵消 SVG 坐标变换，外层 CSS 缩放需单独补偿。 */
  stroke-width: calc(var(--ac-border-width, 0.55px) / var(--ac-viewport-zoom));
}
.ac-geometry--line {
  fill: none;
}
.ac-geometry-derived {
  --ac-border-width: 2px;
}
.ac-cut-selection {
  --ac-label-color: #69b1ff;
  --ac-border-width: 3px;
}
.ac-cut-marker {
  fill: #fff;
  stroke-width: calc(1px / var(--ac-viewport-zoom));
}
.ac-geometry--dashed {
  stroke-dasharray: calc(8px / var(--ac-viewport-zoom))
    calc(5px / var(--ac-viewport-zoom));
}
.ac-geometry--polygon,
.ac-polygon-draft:not(.ac-geometry--line) {
  stroke-width: calc(var(--ac-border-width, 2px) / var(--ac-viewport-zoom));
}
.ac-polygon-draft {
  fill: none;
}
.ac-outline-hit {
  fill: none;
  stroke: transparent;
  stroke-width: var(--ac-outline-hit-width);
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  pointer-events: stroke;
}
.ac-outline-target:hover > .ac-geometry,
.ac-center-line-boundary--selected > .ac-geometry {
  stroke-width: calc(
    (var(--ac-border-width, 2px) + 1.5px) / var(--ac-viewport-zoom)
  );
}
.ac-center-line-prompt {
  position: absolute;
  z-index: 10;
  top: 12px;
  left: 50%;
  max-width: calc(100% - 24px);
  padding: 6px 12px;
  transform: translateX(-50%);
  border: 1px solid var(--iaw-card-border, #20314a);
  border-radius: 6px;
  background: var(--iaw-card-bg, #0b1220);
  color: var(--iaw-text, #dce6f5);
  text-align: center;
  pointer-events: none;
}
.ac-polyline-arrow {
  fill: none;
  stroke: #fff;
  stroke-width: calc(2px / var(--ac-viewport-zoom));
  vector-effect: non-scaling-stroke;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}
.ac-vertex-layer {
  z-index: 9;
  --ac-vertex-stroke: #000;
}
.ac-center-line-handles {
  z-index: 10;
}
.ac-center-line-handle {
  fill: #fff;
  stroke-width: calc(1.5px / var(--ac-viewport-zoom));
  vector-effect: non-scaling-stroke;
}
.ac-center-line-handle--draggable {
  pointer-events: all;
}
.ac-vertex-layer--light {
  --ac-vertex-stroke: #fff;
}
.ac-polygon-vertex {
  /* 图层与折线使用相同的 SVG 视口。圆半径和描边都抵消画布缩放。 */
  stroke: var(--ac-vertex-stroke);
  stroke-width: calc(1px / var(--ac-viewport-zoom));
  pointer-events: all;
  cursor: move;
  touch-action: none;
}
.ac-polygon-vertex--draft {
  pointer-events: none;
}
.ac-vertex-layer--lane .ac-polygon-vertex {
  stroke: var(--ac-point-color);
}
.ac-guide-point {
  fill: #fff;
  stroke-width: calc(1px / var(--ac-viewport-zoom));
  pointer-events: none;
}
.ac-guide-point--draggable {
  pointer-events: all;
  touch-action: none;
}
.ac-geometry--cuboid {
  fill: var(--ac-label-color, #00d2aa);
  fill-opacity: var(--ac-result-opacity, 0);
  stroke: var(--ac-label-color, #00d2aa);
  stroke-width: var(--ac-border-width, 0.45);
}
.ac-geometry--cuboid polygon,
.ac-geometry--cuboid rect,
.ac-geometry--cuboid line {
  fill: none;
  stroke: inherit;
  vector-effect: non-scaling-stroke;
}
/* 六个面均使用结果不透明度；侧面仅填色，轮廓仍由两矩形及四条连接线绘制。 */
.ac-geometry--cuboid polygon {
  fill: var(--ac-label-color, #00d2aa);
}
.ac-geometry--cuboid .ac-cuboid-side {
  stroke: none;
}
/* 叠帧继续只展示轮廓，不因补齐侧面而遮挡当前帧。 */
.ac-geometry-ghost .ac-geometry--cuboid polygon {
  fill: none;
}
.ac-geometry--draft {
  fill: var(--ac-label-color, #00d2aa);
  fill-opacity: 0.08;
  stroke: var(--ac-label-color, #00d2aa);
  stroke-dasharray: 1 1;
}
/* 选中态沿用显示不透明度；未传设置的共享画布仍只在悬停/选中时淡填充。 */
.ac-geometry-active .ac-geometry--polygon,
.ac-geometry-active .ac-geometry--cuboid polygon {
  fill: var(--ac-label-color);
  fill-opacity: var(--ac-result-opacity, 0.15);
}
.ac-result {
  position: absolute;
  z-index: 6;
  display: block;
  box-sizing: border-box;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.ac-result--rectangle {
  border: var(--ac-border-width, 2px) solid var(--ac-label-color, #00d2aa);
  background: color-mix(
    in srgb,
    var(--ac-label-color, #00d2aa) var(--ac-result-fill, 0%),
    transparent
  );
}
.ac-result--rectangle:hover,
.ac-result--rectangle.ac-result--selected {
  background: color-mix(
    in srgb,
    var(--ac-label-color, #00d2aa) var(--ac-result-fill, 15%),
    transparent
  );
}
.ac-result--movable {
  cursor: move;
}
/* Mask 由真实像素命中；透明包围框不可遮挡其他对象或空洞。 */
.ac-result--mask {
  pointer-events: none;
}
/* 未选中骨骼的边缘节点也命中整体，节点本身不接收编辑手势。 */
.ac-result--skeleton::before {
  content: "";
  position: absolute;
  inset: -6px;
}
.ac-transform-bounds--skeleton {
  box-shadow: 0 0 0 var(--ac-skeleton-stroke) var(--ac-skeleton-color);
}
.ac-transform-bounds--skeleton .ac-transform-handle {
  border-width: var(--ac-handle-stroke);
  border-color: var(--ac-skeleton-color);
}
/* 控制柄置于贴合外框的外侧，让边界上的骨骼点仍能独立拖动。 */
.ac-transform-bounds--skeleton .ac-transform-handle--nw {
  transform: translate(-100%, -100%);
}
.ac-transform-bounds--skeleton .ac-transform-handle--n {
  transform: translate(-50%, -100%);
}
.ac-transform-bounds--skeleton .ac-transform-handle--ne {
  transform: translate(0, -100%);
}
.ac-transform-bounds--skeleton .ac-transform-handle--e {
  transform: translate(0, -50%);
}
.ac-transform-bounds--skeleton .ac-transform-handle--se {
  transform: translate(0, 0);
}
.ac-transform-bounds--skeleton .ac-transform-handle--s {
  transform: translate(-50%, 0);
}
.ac-transform-bounds--skeleton .ac-transform-handle--sw {
  transform: translate(-100%, 0);
}
.ac-transform-bounds--skeleton .ac-transform-handle--w {
  transform: translate(-100%, -50%);
}
/* 仅临时提升当前选择；编辑控制点仍位于更高层，不影响顶点和缩放操作。 */
.ac-result--raised {
  z-index: 7;
}
.ac-transform-bounds {
  position: absolute;
  z-index: 8;
  pointer-events: none;
}
.ac-transform-handle,
.ac-transform-edge {
  position: absolute;
  box-sizing: border-box;
  pointer-events: auto;
  touch-action: none;
}
.ac-transform-handle {
  width: var(--ac-handle-size);
  height: var(--ac-handle-size);
  border: 1px solid var(--dm-primary);
  background: var(--atl-panel, #fff);
  transform: translate(-50%, -50%);
}
.ac-rectangle-handle,
.ac-polygon-handle {
  fill: #fff;
  stroke-width: calc(1px / var(--ac-viewport-zoom));
  transform-box: fill-box;
  transform: translate(-50%, -50%);
  cursor: default;
  pointer-events: all;
  touch-action: none;
}
.ac-polygon-handle.ac-polygon-vertex--draft {
  pointer-events: none;
}
.ac-transform-edge {
  transform: translate(-50%, -50%);
}
.ac-transform-edge.ac-transform-handle--n,
.ac-transform-edge.ac-transform-handle--s {
  width: 100%;
  height: var(--ac-handle-size);
}
.ac-transform-edge.ac-transform-handle--e,
.ac-transform-edge.ac-transform-handle--w {
  width: var(--ac-handle-size);
  height: 100%;
}
.ac-transform-handle--nw {
  left: 0;
  top: 0;
  cursor: nwse-resize;
}
.ac-transform-handle--n {
  left: 50%;
  top: 0;
  cursor: ns-resize;
}
.ac-transform-handle--ne {
  left: 100%;
  top: 0;
  cursor: nesw-resize;
}
.ac-transform-handle--e {
  left: 100%;
  top: 50%;
  cursor: ew-resize;
}
.ac-transform-handle--se {
  left: 100%;
  top: 100%;
  cursor: nwse-resize;
}
.ac-transform-handle--s {
  left: 50%;
  top: 100%;
  cursor: ns-resize;
}
.ac-transform-handle--sw {
  left: 0;
  top: 100%;
  cursor: nesw-resize;
}
.ac-transform-handle--w {
  left: 0;
  top: 50%;
  cursor: ew-resize;
}
.ac-result-label {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  padding: 3px 7px;
  white-space: nowrap;
  background: var(--ac-label-color, #00a98b);
  color: #fff;
  font-size: 12px;
  line-height: 16px;
}
.ac-result--selected {
  box-shadow: 0 0 0 1px var(--ac-label-color, #00d2aa);
}
/* 各字段在图形上方独立排列，外侧标签不改变绘制及拖拽命中区域。 */
.ac-result .ac-result-label--corner {
  top: 0;
  left: 0;
  display: flex;
  gap: 4px;
  padding: 0;
  background: transparent;
  transform-origin: top left;
  pointer-events: none;
}
.ac-result-label--corner .ac-result-label-item {
  padding: 3px 7px;
  border: 1px solid #fff;
  border-radius: 4px;
  background: var(--ac-label-color, #00a98b);
  color: #fff;
}
.ac-result--selected.ac-result--rectangle {
  border-color: var(--ac-label-color, #00d2aa);
}
.ac-result--selected .ac-result-label:not(.ac-result-label--corner) {
  background: var(--ac-label-color, #00a98b);
}
.ac-result--ai {
  border-style: solid;
  border-color: var(--ac-label-color, #64a8ff);
}
.ac-result--ai .ac-result-label:not(.ac-result-label--corner) {
  background: var(--ac-label-color, #00a98b);
}
.ac-result--draft {
  z-index: 7;
  pointer-events: none;
  border: var(--ac-border-width, 2px) dashed var(--ac-label-color, #00d2aa);
}
</style>
