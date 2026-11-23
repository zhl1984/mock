<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import {
  AppstoreOutlined,
  DeploymentUnitOutlined,
  DatabaseOutlined,
  AimOutlined,
} from "@ant-design/icons-vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ScenarioOverview from "./components/ScenarioOverview.vue";
import ScenarioProjects from "./components/ScenarioProjects.vue";
import ScenarioDatasets from "./components/ScenarioDatasets.vue";
import ScenarioTasks from "./components/ScenarioTasks.vue";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const activeTab = ref("overview");
// 保持图示顺序；本轮未实现的工作流及模型模块不展示入口。
const tabs = computed(() => [
  {
    key: "overview",
    title: t("scenarioDetail.tabs.overview"),
    icon: AppstoreOutlined,
  },
  {
    key: "datasets",
    title: t("scenarioDetail.tabs.datasets"),
    icon: DatabaseOutlined,
  },
  {
    key: "projects",
    title: t("scenarioDetail.tabs.projects"),
    icon: DeploymentUnitOutlined,
  },
  { key: "tasks", title: t("scenarioDetail.tabs.tasks"), icon: AimOutlined },
]);

/** 切换场景时回到总览，面包屑始终提供列表返回入口。 */
function resetScenario(): void {
  activeTab.value = "overview";
  void setLayoutPath?.(() => [
    { path: "/scenario-config", title: t("navigation.menus.scenarioConfig") },
    { path: route.fullPath, title: t("navigation.pages.scenarioView") },
  ]);
}

watch(() => route.params.id, resetScenario, { immediate: true });
</script>

<template>
  <main class="scenario-detail-page">
    <a-tabs
      v-model:active-key="activeTab"
      class="sdp-tabs"
      :tab-bar-gutter="32"
    >
      <a-tab-pane v-for="tab in tabs" :key="tab.key">
        <template #tab>
          <span class="inline-flex items-center gap-8">
            <component :is="tab.icon" aria-hidden="true" />
            {{ tab.title }}
          </span>
        </template>
        <ScenarioOverview v-if="tab.key === 'overview'" />
        <ScenarioDatasets v-else-if="tab.key === 'datasets'" />
        <ScenarioProjects v-else-if="tab.key === 'projects'" />
        <ScenarioTasks v-else-if="tab.key === 'tasks'" />
      </a-tab-pane>
    </a-tabs>
  </main>
</template>

<style scoped lang="less">
.scenario-detail-page {
  min-width: 0;
  color: var(--dm-text);
}

/* 标签与卡片之间保留设计稿留白，不显示整行底边。 */
.sdp-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 24px;
}
.sdp-tabs :deep(.ant-tabs-nav::before) {
  border-bottom: none;
}
.sdp-tabs :deep(.ant-tabs-tab .anticon) {
  margin-right: 0;
}
</style>
