<script setup lang="ts">
import { computed } from "vue";
import AnnotationMaskLayer from "./AnnotationMaskLayer.vue";
import AnnotationPointMarker from "./AnnotationPointMarker.vue";
import { useAnnotationLabelColors } from "../useAnnotationLabelColors";
import type { ImageAnnotationResult } from "../types";
import { cuboidFaces } from "../cuboid";
import { rotatedRectangleCorners } from "../rectangleGeometry";

const props = defineProps<{
  result: ImageAnnotationResult;
  zoom?: number;
  imageAspect?: number;
}>();
const { getColor: getImageAnnotationLabelColor } = useAnnotationLabelColors();
const color = computed(() => getImageAnnotationLabelColor(props.result));
const points = computed(
  () => props.result.points?.map((p) => `${p.x},${p.y}`).join(" ") ?? "",
);
const cuboid = computed(() => cuboidFaces(props.result));
const rotatedRectangle = computed(() =>
  props.result.shape === "rectangle" &&
  props.result.rotation &&
  props.imageAspect
    ? rotatedRectangleCorners(props.result, props.imageAspect)
        .map(({ x, y }) => `${x},${y}`)
        .join(" ")
    : "",
);
</script>

<template>
  <div class="annotation-paste-preview" aria-hidden="true">
    <AnnotationMaskLayer
      v-if="result.shape === 'mask' && result.mask"
      :mask="result.mask"
      :color="color"
    />
    <AnnotationPointMarker
      v-else-if="result.shape === 'point'"
      :point="result.points?.[0]"
      :color="color"
      :zoom="zoom"
    />
    <svg
      v-else
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      :style="{ color }"
    >
      <g v-if="result.shape === 'cuboid'">
        <polygon :points="cuboid.front" />
        <polygon :points="cuboid.back" />
        <line
          v-for="(edge, index) in cuboid.edges"
          :key="index"
          v-bind="edge"
        />
      </g>
      <polygon v-else-if="result.shape === 'polygon'" :points="points" />
      <polygon v-else-if="rotatedRectangle" :points="rotatedRectangle" />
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
