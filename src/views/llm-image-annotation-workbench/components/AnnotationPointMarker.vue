<script setup lang="ts">
import type { ImageAnnotationPoint } from "../types";

// 使用屏幕像素而非 SVG 百分比，避免非正方形画布把点拉伸成椭圆。
defineProps<{
  point?: ImageAnnotationPoint;
  color: string;
  zoom?: number;
  ghost?: boolean;
}>();
</script>

<template>
  <span
    v-if="point"
    class="annotation-point-marker"
    :class="{ 'annotation-point-marker--ghost': ghost }"
    :style="{
      left: point.x + '%',
      top: point.y + '%',
      backgroundColor: color,
      transform: 'translate(-50%, -50%) scale(' + 1 / (zoom ?? 1) + ')',
    }"
    aria-hidden="true"
  />
</template>

<style scoped>
.annotation-point-marker {
  position: absolute;
  z-index: 5;
  width: 10px;
  height: 10px;
  border: 0;
  border-radius: 50%;
  pointer-events: none;
}
/* 叠帧只降低整体透明度，点本身保持与当前帧一致的实心圆样式。 */
.annotation-point-marker--ghost {
  opacity: 0.25;
}
</style>
