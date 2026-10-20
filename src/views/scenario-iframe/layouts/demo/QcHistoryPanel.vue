<template>
  <DemoQcHistory :items="DEMO_QUALITY_HISTORY" @select="handleSelect" />
</template>
<script setup lang="ts">
import DemoQcHistory from "./templates/QcHistory.vue";
import { DEMO_QUALITY_HISTORY } from "./mock";
const emit = defineEmits<{
  (event: "annotation-activate", payload: { annotationId: string }): void;
  (
    event: "quality-view",
    payload: { qcId: string; annotationId: string },
  ): void;
}>();
/** 样本级不发激活，查看事件由宿主清空选择并打开弹框。 */
function handleSelect(record: { qcId: string; annotationId: string }) {
  emit("annotation-activate", { annotationId: record.annotationId ?? null });
  if (!record.annotationId) {
    emit("quality-view", {
      qcId: record.qcId,
      annotationId: record.annotationId,
    });
  }
}
</script>
