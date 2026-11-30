<script setup lang="ts">
import ImageAnnotationWorkbench from "@/views/image-annotation-workbench/index.vue";
import { LANE_LINE_SAMPLES } from "@/api/lane-line-project-task";
import { LANE_LINE_LABELS } from "./labels";
</script>

<template>
  <ImageAnnotationWorkbench
    :lane-line-samples="LANE_LINE_SAMPLES"
    :tool-labels="LANE_LINE_LABELS"
  />
</template>
