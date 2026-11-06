<script setup lang="ts">
import { computed } from "vue";
import { useData } from "vitepress";
import DefaultTheme from "vitepress/theme";
import { theme } from "ant-design-vue";
import zhCN from "ant-design-vue/es/locale/zh_CN";
import SidebarNav from "./SidebarNav.vue";

const { isDark } = useData();
const Layout = DefaultTheme.Layout;
// 两套组件共享文档站的主题状态，不引入业务项目的全局样式。
const antdTheme = computed(() => ({
  algorithm: isDark.value ? theme.darkAlgorithm : theme.defaultAlgorithm,
  token: {
    colorPrimary: isDark.value ? "#69b1ff" : "#1677ff",
    borderRadius: 8,
  },
}));
</script>

<template>
  <a-config-provider :theme="antdTheme" :locale="zhCN"
    ><Layout
      ><template #sidebar-nav-before><SidebarNav /></template></Layout
  ></a-config-provider>
</template>
