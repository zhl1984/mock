<script setup lang="ts">
import { computed } from "vue";
import type { MedicalMeasurementTool } from "../types";
const props = defineProps<{ tool: MedicalMeasurementTool }>();
// 每种工具使用独立SVG轮廓；图标随按钮currentColor响应共用深浅主题。
const paths: Record<MedicalMeasurementTool, string[]> = {
  length: ["M3 18 18 3l3 3L6 21Z", "m7 14 3 3m0-6 3 3m0-6 3 3"],
  bidirectional: ["M3 17 17 3l4 4L7 21Z", "M3 7 7 3l14 14-4 4Z"],
  annotation: ["M4 4v16h16", "M5 19 19 5m-6 0h6v6"],
  ellipse: ["M21 10a9 6 0 1 1-18 0 9 6 0 1 1 18 0", "M17 17v6m-3-3h6"],
  rectangle: ["M16 19H4V5h16v10", "M19 16v7m-3-3h6"],
  circle: ["M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0"],
  freehand: ["M4 2c9 1-3 13-1 18 2 5 4-6 7-5 5 3 14-8 9-9-4-1-5 13-9 13"],
  spline: [
    "M3 20C6 4 10 16 13 5s9-4 7 7-6 3-9 7-5-3-8 1Z",
    "M2 19h2v2H2Zm10-15h2v2h-2Zm7 7h2v2h-2Z",
  ],
  livewire: [
    "m4 18 2-9 5-5 8 3 2 8-6 5-8-1Z",
    "m8 9 3 1-2 5 5-3m2-7 1-3m4 6 3-1",
  ],
};
const strokes = computed(() => paths[props.tool]);
</script>
<template>
  <svg
    class="medical-measurement-icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.25"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(path, i) in strokes" :key="i" :d="path" />
  </svg>
</template>
<style scoped>
.medical-measurement-icon {
  display: block;
  width: 21px;
  height: 21px;
  flex: 0 0 21px;
}
</style>
