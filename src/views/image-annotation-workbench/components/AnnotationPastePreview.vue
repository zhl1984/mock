<script setup lang="ts">
import { computed } from "vue";
import AnnotationMaskLayer from "./AnnotationMaskLayer.vue";
import { getImageAnnotationLabelColor } from "../labelColors";
import type { ImageAnnotationResult } from "../types";

const props = defineProps<{ result: ImageAnnotationResult }>();
const color = computed(() => getImageAnnotationLabelColor(props.result.label));
const points = computed(
  () => props.result.points?.map((p) => `${p.x},${p.y}`).join(" ") ?? "",
);
const backPoints = computed(
  () =>
    props.result.points
      ?.map(
        (p) =>
          `${p.x + (props.result.depthOffset?.x ?? 0)},${p.y + (props.result.depthOffset?.y ?? 0)}`,
      )
      .join(" ") ?? "",
);
const edges = computed(
  () =>
    props.result.points?.map((p) => ({
      x1: p.x,
      y1: p.y,
      x2: p.x + (props.result.depthOffset?.x ?? 0),
      y2: p.y + (props.result.depthOffset?.y ?? 0),
    })) ?? [],
);
</script>

<template>
  <div class="annotation-paste-preview" aria-hidden="true">
    <AnnotationMaskLayer
      v-if="result.shape === 'mask' && result.mask"
      :mask="result.mask"
      :color="color"
    />
    <svg
      v-else
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      :style="{ color }"
    >
      <g v-if="result.shape === 'cuboid'">
        <polygon :points="points" />
        <polygon :points="backPoints" />
        <line v-for="(edge, index) in edges" :key="index" v-bind="edge" />
      </g>
      <circle
        v-else-if="result.shape === 'point'"
        :cx="result.points?.[0]?.x"
        :cy="result.points?.[0]?.y"
        r="1.25"
      />
      <polygon v-else-if="result.shape === 'polygon'" :points="points" />
      <polyline v-else-if="result.points?.length" :points="points" />
      <rect
        v-else
        :x="result.x"
        :y="result.y"
        :width="result.width"
        :height="result.height"
      />
    </svg>
  </div>
</template>

<style scoped>
.annotation-paste-preview {
  position: absolute;
  inset: 0;
  z-index: 9;
  pointer-events: none;
}
.annotation-paste-preview svg {
  width: 100%;
  height: 100%;
  overflow: visible;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5px;
}
.annotation-paste-preview svg * {
  vector-effect: non-scaling-stroke;
}
</style>
