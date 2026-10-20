<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useAnnotationTransform } from "../useAnnotationTransform";
import { annotationCenter } from "../sequence";
import type {
  AnnotationMotionPath,
  ImageAnnotationGeometry,
  ImageAnnotationPoint,
  ImageAnnotationResult,
  ImageAnnotationTool,
} from "../types";

type Rect = { x: number; y: number; width: number; height: number };
const props = defineProps<{
  tool: ImageAnnotationTool | null;
  results: ImageAnnotationResult[];
  selectedResultId?: string;
  resultPanelOpen?: boolean;
  frame?: number;
  sceneOffset?: number;
  loading?: boolean;
  loadFailed?: boolean;
  ghostResults?: ImageAnnotationResult[];
  nextGhostResults?: ImageAnnotationResult[];
  motionPaths?: AnnotationMotionPath[];
  readonly?: boolean;
}>();
const emit = defineEmits<{
  create: [result: Omit<ImageAnnotationResult, "id" | "order">];
  select: [resultId: string];
  toolDrop: [tool: ImageAnnotationTool];
  retry: [];
  transform: [resultId: string, geometry: ImageAnnotationGeometry];
}>();
const { t } = useI18n();
const frameSceneStyle = computed(() => ({
  "--ac-frame-offset": `${props.sceneOffset ?? 0}%`,
}));
const imageViewport = ref<HTMLElement>();
const {
  results: transformedResults,
  selectedRectangle,
  handles: resizeHandles,
  edges: resizeEdges,
  active: transforming,
  start: startTransform,
  move: moveTransform,
  finish: finishTransform,
  cancel: cancelTransform,
} = useAnnotationTransform(props, imageViewport, handleTransformCommit);
const drawingStart = ref<ImageAnnotationPoint>();
const draft = ref<Rect>();
const polygonPoints = ref<ImageAnnotationPoint[]>([]);
const skeletonPoints = ref<ImageAnnotationPoint[]>([]);
const cursorPoint = ref<ImageAnnotationPoint>();
const cuboidFront = ref<Rect>();
const cuboidDepth = ref<ImageAnnotationPoint>();
const activeLabel = ref("车辆");
const labelOptions = ["车辆", "行人"];
const panOffset = ref({ x: 0, y: 0 });
const zoom = ref(1);
const panStart = ref<{
  clientX: number;
  clientY: number;
  offsetX: number;
  offsetY: number;
}>();
const isPanning = ref(false);
const visibleResults = computed(() =>
  transformedResults.value.filter((item) => item.visible && !item.isGlobalTag),
);
// 叠帧只进入SVG展示层，点击目标仍只来自当前帧的visibleResults。
const geometryResults = computed(() => [
  ...(props.ghostResults ?? [])
    .filter((result) => result.visible && !result.isGlobalTag)
    .map((result) => ({
      result,
      ghost: true,
      key: "ghost-previous-" + result.id,
    })),
  ...(props.nextGhostResults ?? [])
    .filter((result) => result.visible && !result.isGlobalTag)
    .map((result) => ({ result, ghost: true, key: "ghost-next-" + result.id })),
  ...visibleResults.value.map((result) => ({
    result,
    ghost: false,
    key: result.id,
  })),
]);
// 拖拽预览时同步当前帧中心，其他帧轨迹仍来自已提交的跨帧标注。
const motionPathPoints = computed(() =>
  (props.motionPaths ?? []).map((path) => {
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
const zoomLabel = computed(() => `${Math.round(zoom.value * 100)}%`);
const imageTransform = computed(
  () =>
    `translate(${panOffset.value.x}px, ${panOffset.value.y}px) scale(${zoom.value})`,
);
const previewPolygon = computed(() =>
  svgPoints(addCursor(polygonPoints.value)),
);
const previewSkeleton = computed(() =>
  svgPoints(addCursor(skeletonPoints.value)),
);

/** 只在拖拽结束后交给页面写入当前帧几何及一次撤回快照。 */
function handleTransformCommit(
  id: string,
  geometry: ImageAnnotationGeometry,
): void {
  emit("transform", id, geometry);
}

/** 将屏幕坐标映射为当前变换后底图的百分比坐标。 */
function position(event: PointerEvent): ImageAnnotationPoint {
  const bounds = imageViewport.value?.getBoundingClientRect();
  return !bounds
    ? { x: 0, y: 0 }
    : {
        x: ((event.clientX - bounds.left) / bounds.width) * 100,
        y: ((event.clientY - bounds.top) / bounds.height) * 100,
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
    "x" | "y" | "width" | "height" | "points"
  >,
): Rect {
  const points = result.points ?? [];
  if (!points.length)
    return {
      x: result.x,
      y: result.y,
      width: result.width,
      height: result.height,
    };
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.max(3, Math.max(...xs) - x),
    height: Math.max(3, Math.max(...ys) - y),
  };
}
/** 创建非矩形图元，并补齐结果列表需要的基础位置字段。 */
function createGeometry(
  label: string,
  shape: NonNullable<ImageAnnotationResult["shape"]>,
  points: ImageAnnotationPoint[],
  depthOffset?: ImageAnnotationPoint,
): void {
  const box = bounds({ x: 0, y: 0, width: 0, height: 0, points });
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

/** 读取下拉框标签；用户未主动选择时沿用当前工具的默认标签。 */
function handleLabelChange(value: string): void {
  activeLabel.value = value;
}

/** 通过顶部按钮调整缩放比例，并保持与滚轮相同的边界。 */
function changeZoom(step: number): void {
  if (transforming.value) return;
  zoom.value = Math.min(3, Math.max(0.5, zoom.value + step));
}
/** 判断当前点击是否靠近首顶点，以提供单击闭合多边形。 */
function nearFirst(
  point: ImageAnnotationPoint,
  points: ImageAnnotationPoint[],
): boolean {
  const first = points[0];
  return Boolean(first && Math.hypot(point.x - first.x, point.y - first.y) < 2);
}
/** 单击添加多边形顶点；双击或点回首点保存闭合图形。 */
function polygon(point: ImageAnnotationPoint, count: number): void {
  const points = polygonPoints.value;
  if (points.length >= 3 && (count === 2 || nearFirst(point, points))) {
    createGeometry("多边形", "polygon", points);
    polygonPoints.value = [];
    cursorPoint.value = undefined;
    return;
  }
  polygonPoints.value = [...points, point];
}
/** 单击添加骨骼节点，双击后保存当前节点链。 */
function skeleton(point: ImageAnnotationPoint, count: number): void {
  if (count === 2 && skeletonPoints.value.length >= 2) {
    createGeometry("骨骼点", "skeleton", skeletonPoints.value);
    skeletonPoints.value = [];
    cursorPoint.value = undefined;
    return;
  }
  skeletonPoints.value = [...skeletonPoints.value, point];
}
/** 根据正面矩形和鼠标偏移创建立体框。 */
function createCuboid(point: ImageAnnotationPoint): void {
  const front = cuboidFront.value;
  if (!front) return;
  createGeometry(
    "立体框",
    "cuboid",
    [
      { x: front.x, y: front.y },
      { x: front.x + front.width, y: front.y },
      { x: front.x + front.width, y: front.y + front.height },
      { x: front.x, y: front.y + front.height },
    ],
    { x: point.x - front.x, y: point.y - front.y },
  );
  cuboidFront.value = undefined;
  cuboidDepth.value = undefined;
}
/** 分派当前工具的单击、拖拽起点或立体框确认操作。 */
function handlePointerDown(event: PointerEvent): void {
  // 帧资源未准备好时禁止在前一帧场景或空场景上创建几何。
  if (props.loading || props.loadFailed) return;
  if (event.button !== 0) return;
  if (!props.tool || props.tool === "move") {
    panStart.value = {
      clientX: event.clientX,
      clientY: event.clientY,
      offsetX: panOffset.value.x,
      offsetY: panOffset.value.y,
    };
    isPanning.value = true;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    return;
  }
  if (props.readonly) return;
  if (!isOnImage(event)) return;
  const point = position(event);
  if (props.tool === "point") {
    createGeometry("点", "point", [point]);
    return;
  }
  if (props.tool === "polygon") {
    polygon(point, event.detail);
    return;
  }
  if (props.tool === "skeleton-point") {
    skeleton(point, event.detail);
    return;
  }
  if (props.tool === "cuboid" && cuboidFront.value) {
    createCuboid(point);
    return;
  }
  if (props.tool === "ai-rectangle") {
    emit("create", {
      label: activeLabel.value || "AI 建议",
      x: Math.max(0, point.x - 8),
      y: Math.max(0, point.y - 6),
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
/** 处理平移、拖拽草稿、立体框深度和折线预览。 */
function handlePointerMove(event: PointerEvent): void {
  if (transforming.value) {
    moveTransform(event);
    return;
  }
  const point = position(event);
  if (panStart.value) {
    panOffset.value = {
      x: panStart.value.offsetX + event.clientX - panStart.value.clientX,
      y: panStart.value.offsetY + event.clientY - panStart.value.clientY,
    };
    return;
  }
  if (props.tool === "polygon" || props.tool === "skeleton-point")
    cursorPoint.value = point;
  if (props.tool === "cuboid" && cuboidFront.value) {
    cuboidDepth.value = {
      x: point.x - cuboidFront.value.x,
      y: point.y - cuboidFront.value.y,
    };
    return;
  }
  if (drawingStart.value) draft.value = rect(drawingStart.value, point);
}
/** 在线段、矩形或立体框工具释放时确认当前拖拽阶段。 */
function handlePointerUp(event: PointerEvent): void {
  if (transforming.value) {
    finishTransform(event);
    return;
  }
  panStart.value = undefined;
  isPanning.value = false;
  const next = draft.value;
  const tool = props.tool;
  drawingStart.value = undefined;
  draft.value = undefined;
  if (!next || next.width < 1 || next.height < 1) return;
  if (tool === "line") {
    createGeometry("线段", "line", [
      { x: next.x, y: next.y },
      { x: next.x + next.width, y: next.y + next.height },
    ]);
    return;
  }
  if (tool === "cuboid") {
    cuboidFront.value = next;
    return;
  }
  if (tool === "rectangle")
    emit("create", {
      label: activeLabel.value || "车辆",
      ...next,
      visible: true,
      isAiSuggestion: false,
      shape: "rectangle",
    });
}
/** 滚轮缩放范围限制为 50% 至 300%。 */
function handleWheel(event: WheelEvent): void {
  if (transforming.value) return;
  zoom.value = Math.min(3, Math.max(0.5, zoom.value - event.deltaY * 0.001));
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
      "ai-rectangle",
      "polygon",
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
  cancelTransform();
  drawingStart.value = undefined;
  draft.value = undefined;
  panStart.value = undefined;
  isPanning.value = false;
  polygonPoints.value = [];
  skeletonPoints.value = [];
  cursorPoint.value = undefined;
  cuboidFront.value = undefined;
  cuboidDepth.value = undefined;
}
watch(() => props.frame, resetFrameDraft);

/** Esc 取消当前草稿，不影响已创建对象或视口变换。 */
function handleKeyDown(event: KeyboardEvent): void {
  if (event.key === "Escape") resetFrameDraft();
}
/** 点击对象先选择；移动工具从内部开始对象拖拽，空白处才平移底图。 */
function handleResultPointerDown(
  event: PointerEvent,
  result: ImageAnnotationResult,
): void {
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
</script>

<template>
  <section
    class="annotation-canvas"
    :class="{ 'annotation-canvas--panel-open': resultPanelOpen }"
    aria-label="2D 图像标注画布"
    tabindex="0"
    @keydown="handleKeyDown"
  >
    <div class="ac-toolbar" aria-label="绘图区工具设置">
      <div class="ac-toolbar-label">
        <a-select
          v-if="tool && tool !== 'move'"
          class="ac-label-select"
          :value="activeLabel"
          aria-label="选择标注标签"
          @change="handleLabelChange"
        >
          <a-select-option
            v-for="label in labelOptions"
            :key="label"
            :value="label"
            >{{ label }}</a-select-option
          >
        </a-select>
      </div>
      <div
        class="ac-zoom-controls"
        :class="{ 'ac-zoom-controls--panel-open': resultPanelOpen }"
        aria-label="画布缩放"
      >
        <button
          type="button"
          aria-label="缩小"
          title="缩小"
          @click="changeZoom(-0.1)"
        >
          −
        </button>
        <span>{{ zoomLabel }}</span>
        <button
          type="button"
          aria-label="放大"
          title="放大"
          @click="changeZoom(0.1)"
        >
          +
        </button>
      </div>
    </div>
    <div
      class="ac-stage"
      :aria-busy="loading"
      :data-frame="frame"
      :class="{
        'ac-stage--pan-ready': !tool || tool === 'move',
        'ac-stage--panning': isPanning,
      }"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="handlePointerUp"
      @pointercancel="resetFrameDraft"
      @lostpointercapture="cancelTransform"
      @wheel.prevent="handleWheel"
      @dragover="handleToolDragOver"
      @drop="handleToolDrop"
    >
      <div
        v-if="!loading && !loadFailed"
        ref="imageViewport"
        class="ac-image-viewport"
        :style="{ transform: imageTransform }"
      >
        <div class="ac-scene" :style="frameSceneStyle" aria-hidden="true">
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
          <g
            v-for="{ result, ghost, key } in geometryResults"
            :key="key"
            :class="{ 'ac-geometry-ghost': ghost }"
          >
            <rect
              v-if="ghost && (!result.shape || result.shape === 'rectangle')"
              :x="result.x"
              :y="result.y"
              :width="result.width"
              :height="result.height"
              class="ac-geometry"
            />
            <circle
              v-if="result.shape === 'point'"
              :cx="result.points?.[0]?.x"
              :cy="result.points?.[0]?.y"
              r="1.25"
              class="ac-geometry"
            />
            <polyline
              v-else-if="result.shape === 'skeleton' || result.shape === 'line'"
              :points="svgPoints(result.points ?? [])"
              class="ac-geometry ac-geometry--line"
            />
            <polygon
              v-else-if="result.shape === 'polygon'"
              :points="svgPoints(result.points ?? [])"
              class="ac-geometry ac-geometry--polygon"
            />
            <g
              v-else-if="
                result.shape === 'cuboid' && result.points?.length === 4
              "
              class="ac-geometry ac-geometry--cuboid"
            >
              <polygon :points="svgPoints(result.points)" />
              <polygon
                :points="
                  svgPoints(
                    result.points.map((point) => ({
                      x: point.x + (result.depthOffset?.x ?? 0),
                      y: point.y + (result.depthOffset?.y ?? 0),
                    })),
                  )
                "
              />
              <line
                v-for="point in result.points"
                :key="`${result.id}-${point.x}-${point.y}`"
                :x1="point.x"
                :y1="point.y"
                :x2="point.x + (result.depthOffset?.x ?? 0)"
                :y2="point.y + (result.depthOffset?.y ?? 0)"
              />
            </g>
          </g>
          <polyline
            v-if="skeletonPoints.length"
            :points="previewSkeleton"
            class="ac-geometry ac-geometry--draft"
          />
          <polygon
            v-if="polygonPoints.length >= 2"
            :points="previewPolygon"
            class="ac-geometry ac-geometry--draft"
          />
          <g
            v-if="cuboidFront"
            class="ac-geometry ac-geometry--draft ac-geometry--cuboid"
          >
            <rect
              :x="cuboidFront.x"
              :y="cuboidFront.y"
              :width="cuboidFront.width"
              :height="cuboidFront.height"
            />
            <rect
              :x="cuboidFront.x + (cuboidDepth?.x ?? 0)"
              :y="cuboidFront.y + (cuboidDepth?.y ?? 0)"
              :width="cuboidFront.width"
              :height="cuboidFront.height"
            />
            <line
              v-for="point in [
                { x: cuboidFront.x, y: cuboidFront.y },
                { x: cuboidFront.x + cuboidFront.width, y: cuboidFront.y },
                {
                  x: cuboidFront.x + cuboidFront.width,
                  y: cuboidFront.y + cuboidFront.height,
                },
                { x: cuboidFront.x, y: cuboidFront.y + cuboidFront.height },
              ]"
              :key="`cuboid-draft-${point.x}-${point.y}`"
              :x1="point.x"
              :y1="point.y"
              :x2="point.x + (cuboidDepth?.x ?? 0)"
              :y2="point.y + (cuboidDepth?.y ?? 0)"
            />
          </g>
        </svg>
        <span
          v-for="marker in motionMarkers"
          :key="marker.key"
          class="ac-motion-marker"
          :class="{ 'ac-motion-marker--current': marker.current }"
          :style="marker.style"
          aria-hidden="true"
        />
        <button
          v-for="result in visibleResults"
          :key="`target-${result.id}`"
          type="button"
          class="ac-result"
          :class="{
            'ac-result--selected': result.id === selectedResultId,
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
          }"
          @pointerdown="handleResultPointerDown($event, result)"
        >
          <span v-if="!result.shape || result.shape === 'rectangle'">{{
            result.label
          }}</span>
        </button>
        <div
          v-if="selectedRectangle"
          class="ac-transform-bounds"
          :style="{
            left: `${selectedRectangle.x}%`,
            top: `${selectedRectangle.y}%`,
            width: `${selectedRectangle.width}%`,
            height: `${selectedRectangle.height}%`,
            '--ac-handle-size': `${8 / zoom}px`,
          }"
        >
          <span
            v-for="edge in resizeEdges"
            :key="`edge-${edge.mode}`"
            class="ac-transform-edge"
            :class="edge.className"
            :title="t(`imageAnnotationCanvas.resize.${edge.mode}`)"
            @pointerdown.stop="
              startTransform($event, selectedRectangle, edge.mode)
            "
          />
          <span
            v-for="handle in resizeHandles"
            :key="handle.mode"
            class="ac-transform-handle"
            :class="handle.className"
            :title="t(`imageAnnotationCanvas.resize.${handle.mode}`)"
            @pointerdown.stop="
              startTransform($event, selectedRectangle, handle.mode)
            "
          />
        </div>
        <span
          v-if="draft"
          class="ac-result ac-result--draft"
          :style="{
            left: `${draft.x}%`,
            top: `${draft.y}%`,
            width: `${draft.width}%`,
            height: `${draft.height}%`,
          }"
        />
      </div>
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
.annotation-canvas {
  display: flex;
  flex: 1;
  min-width: 420px;
  flex-direction: column;
  gap: 10px;
  margin-right: 58px;
  overflow: visible;
  background: transparent;
  outline: 0;
  transition: margin-right 0.2s ease;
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
  stroke: var(--dm-primary);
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
  margin-right: 368px;
}
.ac-toolbar {
  position: relative;
  display: flex;
  height: 42px;
  min-height: 42px;
  align-items: center;
  justify-content: flex-start;
  padding: 0 12px;
  border: 1px solid #20314a;
  border-radius: 8px;
  background: #0d1829;
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
}
.ac-toolbar-label {
  display: flex;
  min-width: 220px;
  align-items: center;
}
.ac-label-select {
  width: 196px;
}
.ac-label-select :deep(.ant-select-selector) {
  border-color: #344861 !important;
  background: #121f32 !important;
  color: #dbe8f5 !important;
}
.ac-zoom-controls {
  position: absolute;
  right: 8px;
  top: 7px;
  z-index: 2;
  display: flex;
  height: 28px;
  align-items: center;
  gap: 7px;
  color: #a9bad0;
  font-size: 12px;
}
.ac-zoom-controls--panel-open {
  right: 8px;
}
.ac-zoom-controls button {
  display: grid;
  width: 26px;
  height: 26px;
  place-items: center;
  border: 1px solid #344861;
  border-radius: 3px;
  background: #121f32;
  color: #c8d8e9;
  cursor: pointer;
  font-size: 18px;
  line-height: 1;
}
.ac-zoom-controls button:hover {
  border-color: #00c7a8;
  color: #45e7ca;
}
.ac-zoom-controls span {
  min-width: 42px;
  text-align: center;
}
.ac-stage {
  position: relative;
  flex: 1;
  overflow: hidden;
  touch-action: none;
  border: 1px solid #20314a;
  border-radius: 8px;
  background: #0b1420;
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
  cursor: crosshair;
}
.ac-stage--pan-ready {
  cursor: grab;
}
.ac-stage--panning {
  cursor: grabbing;
}
.ac-image-viewport {
  position: absolute;
  inset: 8% 10%;
  transform-origin: center;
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
  fill: #00d2aa;
  fill-opacity: 0.15;
  stroke: #00d2aa;
  stroke-width: 0.45;
  vector-effect: non-scaling-stroke;
}
.ac-geometry--line {
  fill: none;
  stroke-width: 0.55;
}
.ac-geometry--cuboid {
  fill: rgba(0, 210, 170, 0.05);
  stroke: #00d2aa;
  stroke-width: 0.45;
}
.ac-geometry--cuboid polygon,
.ac-geometry--cuboid rect,
.ac-geometry--cuboid line {
  fill: none;
  stroke: inherit;
  vector-effect: non-scaling-stroke;
}
.ac-geometry--draft {
  fill: rgba(100, 168, 255, 0.08);
  stroke: #64a8ff;
  stroke-dasharray: 1 1;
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
  border: 2px solid #00d2aa;
  background: rgba(0, 210, 170, 0.06);
}
.ac-result--movable {
  cursor: move;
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
.ac-result span {
  position: absolute;
  top: -25px;
  left: -2px;
  padding: 3px 7px;
  white-space: nowrap;
  background: #00a98b;
  color: #e6fffb;
  font-size: 12px;
  line-height: 16px;
}
.ac-result--selected {
  box-shadow: 0 0 0 2px rgba(245, 191, 61, 0.45);
}
.ac-result--selected.ac-result--rectangle {
  border-color: #f5bf3d;
}
.ac-result--selected span {
  background: #d4940d;
}
.ac-result--ai {
  border-style: dashed;
  border-color: #64a8ff;
}
.ac-result--ai span {
  background: #3677cf;
}
.ac-result--draft {
  z-index: 7;
  pointer-events: none;
  border: 2px dashed #64a8ff;
}
</style>
