<script setup lang="ts">
import { computed } from "vue";
import { useData, useRoute } from "vitepress";
import type { DefaultTheme } from "vitepress/theme";
import SidebarBranch from "./SidebarBranch.vue";
const { theme } = useData();
const route = useRoute();
// 多级导航由同一递归组件处理，路由切换重置为所属分组。
const groups = computed(
  () => theme.value.sidebar as DefaultTheme.SidebarItem[],
);
</script>
<template>
  <nav :key="route.path" class="docs-sidebar-nav" aria-label="文档目录">
    <SidebarBranch :items="groups" />
  </nav>
</template>
<style scoped>
.docs-sidebar-nav {
  padding-top: 8px;
}
</style>
