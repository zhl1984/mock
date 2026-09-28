<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { ReloadOutlined } from "@ant-design/icons-vue";

import MyPerformanceOverview from "./components/MyPerformanceOverview.vue";
import MyProjectTable from "./components/MyProjectTable.vue";
import ProjectReminderCard from "./components/ProjectReminderCard.vue";
import QualityReminderCard from "./components/QualityReminderCard.vue";
import type { WorkOverviewPeriod } from "./types";

const { t } = useI18n();
const period = ref<WorkOverviewPeriod>("7d");
const refreshing = ref(false);

const periodOptions: Array<{ label: string; value: WorkOverviewPeriod }> = [
  { label: t("workOverview.periods.today"), value: "today" },
  { label: t("workOverview.periods.week"), value: "7d" },
  { label: t("workOverview.periods.month"), value: "30d" },
];

/** 按当前周期刷新工作总览，接口接入前仅提供加载状态反馈。 */
function handleRefresh(): void {
  if (refreshing.value) return;
  refreshing.value = true;
  window.setTimeout(() => {
    refreshing.value = false;
  }, 400);
}
</script>

<template>
  <main class="work-overview-page">
    <header class="wop-header">
      <h1>{{ $t("workOverview.title") }}</h1>
      <div class="wop-filters">
        <span>{{ $t("workOverview.period") }}</span>
        <a-select v-model:value="period" :options="periodOptions" />
        <a-button type="primary" :loading="refreshing" @click="handleRefresh">
          <template #icon><ReloadOutlined /></template>
          {{ $t("workOverview.refresh") }}
        </a-button>
      </div>
    </header>
    <div class="wop-grid">
      <MyPerformanceOverview :period="period" />
      <ProjectReminderCard />
      <MyProjectTable />
      <QualityReminderCard />
    </div>
  </main>
</template>

<style scoped lang="less">
.work-overview-page {
  box-sizing: border-box;
  width: 100%;
  max-width: 1520px;
  height: 100%;
  min-height: 0;
  margin: 0 auto;
  padding-top: 40px;
  padding-bottom: 24px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.wop-header {
  display: flex;
  min-height: 72px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 0 24px;
}

.wop-header h1 {
  margin: 0;
  color: var(--dm-text);
  font-size: 24px;
  line-height: 32px;
}

.wop-filters {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--dm-text-3);
  font-size: 12px;
  white-space: nowrap;
}

.wop-filters :deep(.ant-select) {
  width: 120px;
}

.wop-grid {
  display: grid;
  grid-template-columns: minmax(0, 6.5fr) minmax(0, 3.5fr);
  grid-template-rows: 300px minmax(0, 1fr);
  flex: 1;
  min-height: 0;
  align-items: stretch;
  overflow: hidden;
}

@media (max-width: 900px) {
  .wop-header {
    align-items: flex-start;
    flex-direction: column;
    padding-block: 16px;
  }

  .wop-grid {
    grid-template-columns: 1fr;
    grid-template-rows: auto auto auto auto;
    overflow-y: auto;
  }
}

@media (max-width: 560px) {
  .wop-header {
    padding-inline: 16px;
  }

  .wop-filters {
    flex-wrap: wrap;
  }
}
</style>
