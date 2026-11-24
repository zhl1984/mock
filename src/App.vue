<script setup lang="ts">
import { computed } from "vue";
import AppLayout from "@/layouts/index.vue";

import { theme } from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import { storeToRefs } from "pinia";

import { useThemeStore } from "@/stores/theme";

const themeStore = useThemeStore();
const { isDark } = storeToRefs(themeStore);

const antLocale = zhCN;
const themeConfig = computed(() => ({
  algorithm: isDark.value ? theme.darkAlgorithm : theme.defaultAlgorithm,
  token: {
    colorPrimary: "#1677ff",
  },
}));

themeStore.initializeTheme();
</script>

<template>
  <AConfigProvider :locale="antLocale" :theme="themeConfig">
    <AppLayout />
  </AConfigProvider>
</template>
