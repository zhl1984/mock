<script setup lang="ts">
import ImageAnnotationWorkbench from "@/views/image-annotation-workbench/index.vue";
import { LANE_LINE_SAMPLES } from "@/api/lane-line-project-task";
import { LANE_LINE_CHOICE_FIELDS, LANE_LINE_LABELS } from "./labels";
import firstScene1 from "@/assets/lane-line-samples/20240314_115839_i-scene-1.jpg";
import firstScene2 from "@/assets/lane-line-samples/20240314_115839_i-scene-2.jpg";
import firstScene3 from "@/assets/lane-line-samples/20240314_115839_i-scene-3.jpg";
import secondScene1 from "@/assets/lane-line-samples/merged_1148293069913718784_i-scene-1.jpg";
import secondScene2 from "@/assets/lane-line-samples/merged_1148293069913718784_i-scene-2.jpg";
import secondScene3 from "@/assets/lane-line-samples/merged_1148293069913718784_i-scene-3.jpg";

const scenePhotos = {
  "20240314_115839_i": [firstScene1, firstScene2, firstScene3],
  merged_1148293069913718784_i: [secondScene1, secondScene2, secondScene3],
};
</script>

<template>
  <ImageAnnotationWorkbench
    :lane-line-samples="LANE_LINE_SAMPLES"
    :lane-line-scene-photos="scenePhotos"
    :tool-labels="LANE_LINE_LABELS"
    :choice-fields="LANE_LINE_CHOICE_FIELDS"
  />
</template>
