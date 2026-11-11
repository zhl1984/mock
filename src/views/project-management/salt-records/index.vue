<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { FullscreenOutlined } from "@ant-design/icons-vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import type { ProjectIteration } from "@/api/project";
import ModelIterationPanel from "@/views/project-details/components/ModelIterationPanel.vue";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const projectCode = computed(() => String(route.params.id ?? ""));

const accuracyByRound = [63, 66, 78, 82, 88, 93, 95, 95, 95, 95];
const deltaByRound: Array<number | null> = [null, 3, 12, 4, 6, 5, 2, 0, 0, 0];
const manualCounts = [5, 4, 3, 4, 4, 5, 4, 2, 2, 1];
const modelCounts = [100, 100, 100, 100, 100, 100, 101, 50, 25, 25];
// 前五轮覆盖设计所需的完整状态，其余轮次保留已完成样例。
const statusByRound: ProjectIteration["status"][] = [
  "SELECTING",
  "PRE_LABELING",
  "MANUAL_REVIEWING",
  "TRAINING",
  "COMPLETED",
];

const iterations: ProjectIteration[] = accuracyByRound.map(
  (accuracy, index) => {
    const roundNo = index + 1;
    return {
      iterationId: roundNo,
      projectCode: projectCode.value,
      runId: 1000 + roundNo,
      roundNo,
      modelId: 2000 + roundNo,
      modelVersionNo: `v${roundNo}.0.0`,
      nextModelVersionNo: `v${roundNo + 1}.0.0`,
      status: statusByRound[index] ?? "COMPLETED",
      accuracy,
      accuracyDelta: deltaByRound[index] ?? null,
      stopReason: null,
      manualCount: manualCounts[index] ?? 0,
      preLabelCount: modelCounts[index] ?? 0,
    };
  },
);

/** 在新标签页打开指定自主学习云图服务，保留当前学习记录。 */
function handleOpenVisualization(): void {
  window.open(
    "http://sc.dev.whdei.com:8190/vectoratlas/#/sampling",
    "_blank",
    "noopener,noreferrer",
  );
}

setLayoutPath?.(() => [
  {
    path: "/project-management",
    title: t("navigation.menus.projectManagement"),
  },
  {
    path: `/project-management/${projectCode.value}/salt-records`,
    title: t("projectManagement.saltRecords.title"),
  },
]);
</script>

<template>
  <main class="salt-records-page">
    <ModelIterationPanel
      class="salt-records-panel"
      :iterations="iterations"
      :page-size="10"
    >
      <template #extra
        ><a-button type="primary" @click="handleOpenVisualization"
          ><FullscreenOutlined />{{
            t("projectManagement.saltVisualization.open")
          }}</a-button
        ></template
      >
    </ModelIterationPanel>
  </main>
</template>

<style scoped>
.salt-records-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--dm-bg-layout);
  overflow: hidden;
}
.salt-records-page :deep(.model-iteration-panel) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  margin-top: 0;
}
.salt-records-page :deep(.mip-header) {
  flex: 0 0 auto;
  padding-bottom: 0;
}
.salt-records-page :deep(.mip-content) {
  flex: 1 1 auto;
  min-height: 0;
  padding-top: 18.5px;
}
.salt-records-page :deep(.mip-top-row) {
  flex: 0 0 300px;
  height: 300px;
}
.salt-records-page :deep(.mip-segment-card),
.salt-records-page :deep(.mip-chart) {
  height: 300px;
  box-sizing: border-box;
}
.salt-records-page :deep(.mip-chart-canvas) {
  height: 240px;
}
.salt-records-page :deep(.mip-table) {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}
.salt-records-page :deep(.mip-table-body) {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}
.salt-records-page :deep(.mip-pagination) {
  flex: 0 0 auto;
}
@media (width <= 768px) {
  .salt-records-page :deep(.mip-top-row) {
    flex-basis: auto;
    height: auto;
  }
}
</style>
