<script setup lang="ts">
import { useRoute } from "vue-router";
import MainLayout from "@/layouts/main/index.vue";
import ExternalLayout from "@/layouts/external/index.vue";

// 在应用入口选择布局，不占用 RouterView 深度，业务路由直接作为根路由注册。
const route = useRoute();
</script>

<template>
  <ExternalLayout v-if="route.meta.layout === 'external'" />
  <MainLayout v-else-if="route.meta.layout === 'main'" />
  <RouterView v-else />
</template>
