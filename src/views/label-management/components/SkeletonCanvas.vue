<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  SKELETON_WIDTH,
  SKELETON_HEIGHT,
  DEFAULT_SKELETON_EDGE_COLOR,
  clampSkeletonPosition,
  type SkeletonConfig,
  type SkeletonPosition,
} from "../skeleton-model";

export type SkeletonTool = "point" | "line" | "move";
const props = defineProps<{
  config: SkeletonConfig;
  tool: SkeletonTool | null;
}>();
const emit = defineEmits<{
  add: [position: SkeletonPosition];
  move: [id: string, position: SkeletonPosition];
  connect: [startId: string, endId: string];
}>();
const { t } = useI18n();
const canvas = ref<SVGSVGElement>();
// 无工具时不附加编辑光标，维持普通查看状态。
const toolClass = computed(() =>
  props.tool ? `skc-canvas--${props.tool}` : undefined,
);
const gesture = ref<{
  tool: "line" | "move";
  pointerId: number;
  pointId: string;
  origin: SkeletonPosition;
  cursor: SkeletonPosition;
}>();
const edges = computed(() =>
  props.config.edges.flatMap((edge) => {
    const start = props.config.points.find(
      (point) => point.id === edge.startId,
    );
    const end = props.config.points.find((point) => point.id === edge.endId);
    return start && end ? [{ ...edge, start, end }] : [];
  }),
);
const preview = computed(() => {
  if (props.tool !== "line" || !gesture.value) return null;
  const start = props.config.points.find(
    (point) => point.id === gesture.value?.pointId,
  );
  return start ? { start, end: gesture.value.cursor } : null;
});

/** 使用SVG变换矩阵换算逻辑坐标，保持缩放后的点击和拖动准确。 */
function position(event: PointerEvent): SkeletonPosition | null {
  const matrix = canvas.value?.getScreenCTM();
  if (!matrix) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
    matrix.inverse(),
  );
  return { x: point.x, y: point.y };
}

/** 以屏幕像素命中点，窄屏下仍保留足够的连接和移动范围。 */
function hitPoint(value: SkeletonPosition) {
  const scale = canvas.value?.getScreenCTM()?.a || 1;
  let distance = 14 / scale;
  let result: SkeletonConfig["points"][number] | undefined;
  for (const point of props.config.points) {
    const next = Math.hypot(point.x - value.x, point.y - value.y);
    if (next <= distance) {
      result = point;
      distance = next;
    }
  }
  return result;
}

/** 未选工具时不处理画布手势；点工具点击新增，边和移动仅从现有点开始。 */
function handleDown(event: PointerEvent): void {
  if (!props.tool || event.button !== 0 || !event.isPrimary || gesture.value)
    return;
  const value = position(event);
  if (
    !value ||
    value.x < 0 ||
    value.x > SKELETON_WIDTH ||
    value.y < 0 ||
    value.y > SKELETON_HEIGHT
  )
    return;
  event.preventDefault();
  canvas.value?.focus();
  if (props.tool === "point") {
    emit("add", clampSkeletonPosition(value));
    return;
  }
  const point = hitPoint(value);
  if (!point) return;
  gesture.value = {
    tool: props.tool,
    pointerId: event.pointerId,
    pointId: point.id,
    origin: { x: point.x, y: point.y },
    cursor: value,
  };
  canvas.value?.setPointerCapture(event.pointerId);
}

/** 移动实时更新坐标；连线只改变临时预览，不提前写入草稿。 */
function handleMove(event: PointerEvent): void {
  if (!gesture.value || gesture.value.pointerId !== event.pointerId) return;
  const value = position(event);
  if (!value) return;
  const next = clampSkeletonPosition(value);
  gesture.value.cursor = next;
  if (gesture.value.tool === "move") emit("move", gesture.value.pointId, next);
}

/** 释放左键时仅在命中第二个点时建立边，空白释放不会生成残边。 */
function handleUp(event: PointerEvent): void {
  const current = gesture.value;
  if (!current || current.pointerId !== event.pointerId) return;
  if (current.tool === "line") {
    const value = position(event),
      target = value && hitPoint(value);
    if (target) emit("connect", current.pointId, target.id);
  } else handleMove(event);
  gesture.value = undefined;
  if (canvas.value?.hasPointerCapture(event.pointerId))
    canvas.value.releasePointerCapture(event.pointerId);
}

/** Esc、系统取消或工具切换撤销未完成拖动，保留此前已确认坐标。 */
function cancelGesture(): void {
  const current = gesture.value;
  if (!current) return;
  gesture.value = undefined;
  if (current.tool === "move") emit("move", current.pointId, current.origin);
  if (canvas.value?.hasPointerCapture(current.pointerId))
    canvas.value.releasePointerCapture(current.pointerId);
}
watch(() => props.tool, cancelGesture);
</script>

<template>
  <div class="skc-stage">
    <div class="skc-toolbar"><slot name="toolbar" /></div>
    <svg
      ref="canvas"
      class="skc-canvas"
      :class="toolClass"
      :viewBox="`0 0 ${SKELETON_WIDTH} ${SKELETON_HEIGHT}`"
      tabindex="0"
      role="img"
      :aria-label="t('labelSkeleton.canvas')"
      @pointerdown="handleDown"
      @pointermove="handleMove"
      @pointerup="handleUp"
      @pointercancel="cancelGesture"
      @lostpointercapture="cancelGesture"
      @keydown.esc.prevent="cancelGesture"
    >
      <line
        v-for="edge in edges"
        :key="edge.id"
        :data-skeleton-edge="edge.id"
        :x1="edge.start.x"
        :y1="edge.start.y"
        :x2="edge.end.x"
        :y2="edge.end.y"
        :stroke="edge.color || DEFAULT_SKELETON_EDGE_COLOR"
        stroke-width="2"
      />
      <line
        v-if="preview"
        class="skc-preview"
        :x1="preview.start.x"
        :y1="preview.start.y"
        :x2="preview.end.x"
        :y2="preview.end.y"
      />
      <g
        v-for="point in config.points"
        :key="point.id"
        :data-skeleton-point="point.id"
      >
        <circle
          :cx="point.x"
          :cy="point.y"
          r="6"
          :fill="point.color"
          class="skc-point"
        />
        <text
          v-if="config.showNames"
          :x="point.x > 700 ? point.x - 12 : point.x + 12"
          :y="point.y < 22 ? point.y + 22 : point.y - 12"
          :text-anchor="point.x > 700 ? 'end' : 'start'"
          class="skc-name font-sm"
        >
          {{ point.name }}
        </text>
      </g>
    </svg>
  </div>
</template>

<style scoped lang="less">
/* 固定逻辑尺寸随可用空间等比缩放，空白画布沿用平台中性色。 */
.skc-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-fill-4);
  overflow: hidden;
}
/* 工具位于画布边框内部，但不遮挡SVG，点击工具不会新增点。 */
.skc-toolbar {
  width: 100%;
  padding: 16px;
  box-sizing: border-box;
  background: var(--dm-bg-container);
}
.skc-canvas {
  display: block;
  width: 100%;
  max-width: 800px;
  aspect-ratio: 2 / 1;
  touch-action: none;
  user-select: none;
  background: var(--dm-bg-container);
}
.skc-canvas:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: -2px;
}
.skc-canvas--point,
.skc-canvas--line {
  cursor: crosshair;
}
.skc-canvas--move {
  cursor: grab;
}
.skc-canvas--move:active {
  cursor: grabbing;
}
.skc-point {
  stroke: var(--dm-bg-container);
  stroke-width: 2px;
}
.skc-preview {
  stroke: var(--dm-primary);
  stroke-width: 2px;
  stroke-dasharray: 6 4;
}
.skc-name {
  fill: var(--dm-text);
  paint-order: stroke;
  stroke: var(--dm-bg-container);
  stroke-width: 3px;
  stroke-linejoin: round;
  pointer-events: none;
}
</style>
