<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

// 内部复用自包含交付页，公开地址及鉴权统一交给平台路由。
// 保留已编码的查询串与锚点，避免任务上下文二次编码或遗漏。
const workbenchSrc = computed(
  () =>
    `${import.meta.env.BASE_URL}designs/vla-workbench-v2/workbench.html${route.fullPath.slice(route.path.length)}`,
);
</script>

<template>
  <iframe
    class="vla-annotation-workbench"
    :src="workbenchSrc"
    :title="$t('vlaWorkbench.title')"
    allow="fullscreen"
  />
</template>

<style scoped>
/* 独立工作台覆盖视口，不继承主布局间距或额外滚动区域。 */
.vla-annotation-workbench {
  position: fixed;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
</style>
