<script setup lang="ts">
import { computed, ref } from "vue";

import { ReloadOutlined } from "@ant-design/icons-vue";
import { useUserStore } from "@/stores/user";

import ExecutiveDataOverview from "./components/ExecutiveDataOverview.vue";
import ExecutiveOverview from "./components/ExecutiveOverview.vue";
import ExecutiveProjectOverview from "./components/ExecutiveProjectOverview.vue";
import ExecutiveRiskOverview from "./components/ExecutiveRiskOverview.vue";

type SelectOption = { label: string; value: string };

const statisticScope = ref("all");
const projectType = ref("all");
const statisticPeriod = ref("7d");
const refreshing = ref(false);
const userStore = useUserStore();
/** 仅为指定账号保留面板静态数据，其余账号统一展示零值。 */
const showStaticData = computed(() =>
  [98, 99, 65].includes(userStore.user?.id ?? 0),
);

const scopeOptions: SelectOption[] = [
  { label: "全部项目", value: "all" },
  { label: "指定项目", value: "project" },
];
const projectTypeOptions: SelectOption[] = [
  { label: "全部类型", value: "all" },
  { label: "自动驾驶", value: "autonomous-driving" },
  { label: "医疗影像", value: "medical-imaging" },
  { label: "具身智能", value: "embodied-ai" },
];
const periodOptions: SelectOption[] = [
  { label: "7天", value: "7d" },
  { label: "30天", value: "30d" },
  { label: "3个月", value: "3m" },
  { label: "6个月", value: "6m" },
  { label: "1年", value: "1y" },
];

/** 触发看板数据刷新；接口接入前仅保留短暂 loading 反馈。 */
function handleRefresh() {
  if (refreshing.value) return;
  refreshing.value = true;
  window.setTimeout(() => {
    refreshing.value = false;
  }, 400);
}
</script>

<template>
  <div class="executive-dashboard">
    <header class="ed-header">
      <div class="ed-title-group">
        <h1 class="ed-title">{{ $t("executiveDashboard.title") }}</h1>
        <span class="ed-badge">{{ $t("executiveDashboard.badge") }}</span>
      </div>

      <div
        class="ed-filters"
        :aria-label="$t('executiveDashboard.filters.ariaLabel')"
      >
        <label class="ed-filter">
          <span>{{ $t("executiveDashboard.filters.scope") }}</span>
          <a-select v-model:value="statisticScope" :options="scopeOptions" />
        </label>
        <label class="ed-filter">
          <span>{{ $t("executiveDashboard.filters.projectType") }}</span>
          <a-select v-model:value="projectType" :options="projectTypeOptions" />
        </label>
        <label class="ed-filter">
          <span>{{ $t("executiveDashboard.filters.period") }}</span>
          <a-select v-model:value="statisticPeriod" :options="periodOptions" />
        </label>
        <a-button type="primary" :loading="refreshing" @click="handleRefresh">
          <template #icon><ReloadOutlined /></template>
          {{ $t("executiveDashboard.filters.refresh") }}
        </a-button>
      </div>
    </header>

    <ExecutiveOverview :show-static-data="showStaticData" />
    <ExecutiveDataOverview :show-static-data="showStaticData" />
    <ExecutiveProjectOverview :show-static-data="showStaticData" />
    <ExecutiveRiskOverview :show-static-data="showStaticData" />
  </div>
</template>

<style scoped lang="less">
.executive-dashboard {
  width: 100%;
  max-width: 1520px;
  margin: 0 auto;
  min-height: 100%;
  :deep(.ant-select) {
    width: 120px;
  }
}

.ed-header {
  margin-top: 40px;
  display: flex;
  min-height: 72px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 0 24px;
}

.ed-title-group,
.ed-filters,
.ed-filter {
  display: flex;
  align-items: center;
}

.ed-title-group {
  gap: 12px;
}
.ed-title {
  margin: 0;
  color: var(--dm-text);
  font-size: 24px;
  line-height: 32px;
}
.ed-badge {
  padding: 3px 8px;
  border: 1px solid var(--dm-primary);
  border-radius: 3px;
  color: var(--dm-primary);
  font-size: 12px;
}
.ed-filters {
  gap: 16px;
}
.ed-filter {
  gap: 8px;
  color: var(--dm-text-2);
  font-size: 12px;
  white-space: nowrap;
}

@media (max-width: 900px) {
  .executive-dashboard__header {
    align-items: flex-start;
    flex-direction: column;
    padding: 16px;
  }
  .executive-dashboard__filters {
    flex-wrap: wrap;
  }
}
</style>
