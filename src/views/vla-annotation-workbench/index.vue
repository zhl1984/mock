<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";

import { useVlaBridge } from "./useVlaBridge";
const route = useRoute();
const workbenchFrame = ref<HTMLIFrameElement | null>(null);
useVlaBridge(workbenchFrame, () => ({
  projectId: String(route.query.projectId ?? ""),
  taskId: String(route.query.taskId ?? ""),
}));

// 内部复用自包含交付页，公开地址及鉴权统一交给平台路由。
// 保留已编码的查询串与锚点，避免任务上下文二次编码或遗漏。
const workbenchSrc = computed(
  () =>
    `${import.meta.env.BASE_URL}designs/vla-workbench-v2/workbench.html${route.fullPath.slice(route.path.length)}`,
);
</script>

<template>
  <iframe
    ref="workbenchFrame"
    class="vla-annotation-workbench"
    :src="workbenchSrc"
    :title="$t('vlaWorkbench.title')"
    allow="fullscreen"
  />
</template>

<style scoped>
/* 随宿主可用区域展示，PRD展开时保留工作台完整宽度及同一标注会话。 */
.vla-annotation-workbench {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
