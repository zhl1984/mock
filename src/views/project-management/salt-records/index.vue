<script setup lang="ts">
import { computed, inject } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { FullscreenOutlined } from "@ant-design/icons-vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import type { ProjectIteration } from "@/api/project";
import ModelIterationPanel from "@/views/project-details/components/ModelIterationPanel.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const projectCode = computed(() => String(route.params.id ?? ""));

const accuracyByRound = [63, 66, 78, 82, 88, 93, 95, 95, 95, 95];
const deltaByRound: Array<number | null> = [null, 3, 12, 4, 6, 5, 2, 0, 0, 0];
const manualCounts = [5, 4, 3, 4, 4, 5, 4, 2, 2, 1];
const modelCounts = [100, 100, 100, 100, 100, 100, 101, 50, 25, 25];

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
      status: "COMPLETED",
      accuracy,
      accuracyDelta: deltaByRound[index] ?? null,
      stopReason: null,
      manualCount: manualCounts[index] ?? 0,
      preLabelCount: modelCounts[index] ?? 0,
    };
  },
);

/** 在新标签页打开向量工作台，保留当前学习记录。 */
function handleOpenVisualization() {
  const target = router.resolve({
    name: "project-salt-visualization",
    params: { id: projectCode.value },
    query: { from: "records" },
  });
  window.open(target.href, "_blank", "noopener,noreferrer");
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
    <ModelIterationPanel :iterations="iterations" :page-size="10">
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
  gap: 16px;
  width: 100%;
  min-height: 100%;
  padding: 20px;
  background: var(--dm-bg-layout);
}
.salt-records-page :deep(.model-iteration-panel) {
  margin-top: 0;
}
</style>
