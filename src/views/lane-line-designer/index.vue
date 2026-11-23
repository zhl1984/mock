<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

const route = useRoute();
const { t } = useI18n();
const title = computed(() => t("laneLineDesigner.title"));
const designerSrc = computed(() => {
  const params = new URLSearchParams();
  // 只传递业务上下文，设计器默认使用单帧 3D 模式。
  for (const key of ["projectId", "taskId"] as const) {
    const value = route.query[key];
    if (typeof value === "string") params.set(key, value);
  }
  if (import.meta.env.DEV) params.set("localPreview", "1");
  return `${import.meta.env.BASE_URL}lane-line-designer/index.html?${params}`;
});
let previousTitle = "";

// 全屏路由负责宿主标签页标题，返回项目详情时恢复。
onMounted(() => {
  previousTitle = document.title;
  document.title = title.value;
});

onBeforeUnmount(() => {
  document.title = previousTitle;
});
</script>

<template>
  <iframe class="lane-line-designer" :src="designerSrc" :title="title" />
</template>

<style scoped>
.lane-line-designer {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
