<script setup lang="ts">
import { computed } from "vue";
import type {
  AnnotationSkeleton,
  ImageAnnotationPoint,
  SkeletonPointState,
} from "../types";

const props = defineProps<{
  definition: AnnotationSkeleton;
  points: ImageAnnotationPoint[];
  pointStates?: Record<string, SkeletonPointState>;
  zoom: number;
  active?: boolean;
  ghost?: boolean;
  editable?: boolean;
}>();
const emit = defineEmits<{
  pointPointerDown: [event: PointerEvent, index: number];
}>();
/** 仅已选中整体的骨骼节点截获按下；首次点击交由对象包围范围选中整体。 */
function handlePointPointerDown(event: PointerEvent, index: number): void {
  if (!props.editable) return;
  event.stopPropagation();
  emit("pointPointerDown", event, index);
}
// 拓扑只按模板ID查找，不按点击相邻次序自动连接。
const nodes = computed(() =>
  props.points.flatMap((position, index) => {
    const definition = props.definition.points[index];
    // 旧对象及绘制草稿缺少状态时按可见展示，不补写业务数据。
    return definition
      ? [
          {
            ...definition,
            ...position,
            state: props.pointStates?.[definition.id] ?? "visible",
          },
        ]
      : [];
  }),
);
const edges = computed(() =>
  props.definition.edges.flatMap((edge) => {
    const start = nodes.value.find((point) => point.id === edge.startId);
    const end = nodes.value.find((point) => point.id === edge.endId);
    // 两端均已确认才展示，空白连接行不会产生额外的边。
    return start && end
      ? [{ ...edge, color: edge.color || props.definition.color, start, end }]
      : [];
  }),
);
// 填充放在点和连线下面，跟随结果不透明度，不改变模板本身的颜色。
const bounds = computed(() => {
  if (!nodes.value.length) return undefined;
  const xs = nodes.value.map((point) => point.x),
    ys = nodes.value.map((point) => point.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
});
/** 点保持固定屏幕直径及正圆形，避免非等比SVG坐标和画布缩放拉伸。 */
function nodeStyle(point: (typeof nodes.value)[number]) {
  return {
    left: `${point.x}%`,
    top: `${point.y}%`,
    backgroundColor: point.color,
    transform: `translate(-50%, -50%) scale(${1 / props.zoom})`,
  };
}
</script>

<template>
  <div
    class="annotation-skeleton-layer"
    :class="{ 'asl-active': active, 'asl-ghost': ghost }"
    aria-hidden="true"
  >
    <svg class="asl-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
      <rect
        v-if="editable && bounds"
        v-bind="bounds"
        class="asl-bounds-fill"
        :fill="definition.color"
      />
      <line
        v-for="edge in edges"
        :key="edge.id"
        :x1="edge.start.x"
        :y1="edge.start.y"
        :x2="edge.end.x"
        :y2="edge.end.y"
        :stroke="edge.color"
      />
    </svg>
    <span
      v-for="(point, index) in nodes"
      :key="point.id"
      class="asl-point"
      :class="{ 'asl-point--editable': editable }"
      :data-point-name="point.name"
      :data-point-state="point.state"
      :style="nodeStyle(point)"
      @pointerdown="handlePointPointerDown($event, index)"
    >
      <svg
        v-if="point.state !== 'visible'"
        class="asl-point-state"
        viewBox="0 0 10 10"
        fill="none"
        stroke="#fff"
        stroke-width="1.5"
        stroke-linecap="round"
      >
        <line x1="2" y1="2" x2="8" y2="8" />
        <line v-if="point.state === 'occluded'" x1="8" y1="2" x2="2" y2="8" />
      </svg>
    </span>
  </div>
</template>

<style scoped lang="less">
.annotation-skeleton-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.asl-lines {
  position: absolute;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.asl-lines line {
  stroke-width: var(--ac-border-width, 1);
  vector-effect: non-scaling-stroke;
}
.asl-bounds-fill {
  fill-opacity: var(--ac-result-opacity, 0);
}
.asl-point {
  position: absolute;
  width: 10px;
  height: 10px;
  border: 0;
  border-radius: 50%;
  box-sizing: border-box;
}
/* 标记随固定直径的圆点缩放，居中覆盖且不干扰节点拖拽。 */
.asl-point-state {
  position: absolute;
  width: 10px;
  height: 10px;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
/* 只有已选中且可编辑的节点显示白边，悬停和审核状态保持实心无边框。 */
.asl-point--editable {
  z-index: 9;
  border: 1px solid #fff;
  pointer-events: auto;
  cursor: move;
  touch-action: none;
}
.asl-active .asl-lines {
  filter: brightness(1.15);
}
.asl-ghost {
  opacity: 0.4;
}
</style>
