<script setup lang="ts">
import { computed, inject, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { CloudUploadOutlined, PlusOutlined } from "@ant-design/icons-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import { navigation, modulePath, basePath } from "./navigation";
import { useText } from "./useText";
import { metrics } from "./metrics";
import MetricGrid from "./components/MetricGrid.vue";
import ResourcePage from "./components/ResourcePage.vue";
import type { ModuleKey, ResourceModule } from "./types";
const route = useRoute(),
  router = useRouter();
const { tr } = useText();
const breadcrumb = inject(MAIN_LAYOUT_BREADCRUMB);
// 路由使用显式模块参数，不以局部状态伪造页面切换。
const active = computed(
  () => (route.meta.drivingModule ?? "overview") as ModuleKey,
);
const resource = computed(() => active.value as ResourceModule);
const selected = computed(() => [active.value]);
/** 菜单点击使用已登记的模块键，保持浏览器前后退行为。 */
function navigate(info: { key: string | number }): void {
  const item = navigation.find((item) => item.key === info.key);
  if (item) void router.push(modulePath(item.key));
}
/** 首页导入入口直达数据资产并打开原型表单。 */
function importData(): void {
  void router.push(`${basePath}/assets?import=1`);
}
/** 首页创建入口直达项目列表并打开原型表单。 */
function createProject(): void {
  void router.push(`${basePath}/projects?create=1`);
}
/** 根据当前模块提供宿主面包屑，不重复绘制平台头部。 */
function updateBreadcrumb(): void {
  breadcrumb?.(() => [
    { path: "/scene-dashboard", title: tr("sceneDashboard") },
    { path: basePath, title: tr("title") },
    ...(active.value === "overview"
      ? []
      : [{ path: route.path, title: tr(active.value) }]),
  ]);
}
watch(() => route.fullPath, updateBreadcrumb, { immediate: true });
</script>
<template>
  <main class="driving-page">
    <div class="driving-workbench">
      <header class="driving-heading">
        <h1 class="font-xxl">{{ tr("title") }}</h1>
        <a-space v-if="active === 'overview'" :size="8">
          <a-tooltip :title="tr('import')"
            ><a-button :aria-label="tr('import')" @click="importData"
              ><CloudUploadOutlined /></a-button
          ></a-tooltip>
          <a-button type="primary" @click="createProject"
            ><PlusOutlined />{{ tr("createProject") }}</a-button
          >
        </a-space>
      </header>
      <nav :aria-label="tr('title')">
        <a-menu
          mode="horizontal"
          class="driving-nav"
          :selected-keys="selected"
          @click="navigate"
        >
          <a-menu-item
            v-for="item in navigation"
            :key="item.key"
            :class="{ 'driving-nav-item--first': item.key === 'overview' }"
            ><span class="driving-nav-label"
              ><component :is="item.icon" />{{ tr(item.key) }}</span
            ></a-menu-item
          >
        </a-menu>
      </nav>
      <a-card
        v-if="active === 'overview'"
        class="driving-overview"
        :bordered="false"
        :title="tr('overviewTitle')"
        :head-style="{ borderBottom: 0, minHeight: '64px' }"
        :body-style="{ padding: '0 6px 12px' }"
      >
        <MetricGrid :items="metrics.overview" clickable />
      </a-card>
      <ResourcePage v-else :key="active" :module="resource" />
    </div>
  </main>
</template>
<style scoped>
.driving-page {
  height: 100%;
  min-height: 0;
  overflow: auto;
  background: var(--dm-bg-layout);
}
.driving-workbench {
  width: calc(100% - 48px);
  margin: 0 auto;
  padding: 28px 0 72px;
}
.driving-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  min-height: 40px;
  margin-bottom: 24px;
}
.driving-heading h1 {
  margin: 0;
  color: var(--dm-text);
  line-height: 38px;
}
.driving-nav-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.driving-nav {
  background: transparent;
  line-height: 64px;
  margin-bottom: 18px;
}
/* 首项去除默认内缩，同时让选中指示线与内容左边缘对齐。 */
.driving-nav :deep(.driving-nav-item--first) {
  padding-inline-start: 0;
}
.driving-nav :deep(.driving-nav-item--first)::after {
  inset-inline-start: 0;
}
.driving-overview {
  border-radius: 4px;
}
</style>
