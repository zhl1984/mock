<script setup lang="ts">
import { computed } from "vue";
import {
  AlertFilled,
  CheckSquareFilled,
  SafetyCertificateFilled,
} from "@ant-design/icons-vue";
import type { Component } from "vue";
import { formatThousands } from "@/utils/format";

import ProjectProgressChart from "./ProjectProgressChart.vue";
import ProjectStatusChart from "./ProjectStatusChart.vue";

const props = withDefaults(
  defineProps<{
    showStaticData: boolean;
    showHealth?: boolean;
    progressMode?: "range" | "risk";
    titleKey?: string;
    subtitleKey?: string;
  }>(),
  {
    showHealth: true,
    progressMode: "range",
    titleKey: "executiveDashboard.projectOverview.title",
    subtitleKey: "executiveDashboard.projectOverview.subtitle",
  },
);
type Key = "normal" | "attention" | "risk";
/** 项目健康度 mock 计数，零值项仍保留以便结构与筛选项对齐。 */
const health = [
  { key: "normal", value: 4, icon: SafetyCertificateFilled },
  { key: "attention", value: 0, icon: CheckSquareFilled },
  { key: "risk", value: 0, icon: AlertFilled },
] as { key: Key; value: number; icon: Component }[];
const displayedHealth = computed(() =>
  props.showStaticData ? health : health.map((item) => ({ ...item, value: 0 })),
);
</script>
<template>
  <section class="executive-project-overview">
    <div class="epo-heading">
      <h2>{{ $t(props.titleKey) }}</h2>
      <span>{{ $t(props.subtitleKey) }}</span>
    </div>
    <div v-if="props.showHealth" class="epo-card">
      <h3>{{ $t("executiveDashboard.projectOverview.healthTitle") }}</h3>
      <div class="epo-health">
        <div
          v-for="(item, index) in displayedHealth"
          :key="item.key"
          class="epo-metric"
          :class="{ 'epo-metric--divided': index > 0 }"
        >
          <div class="epo-icon"><component :is="item.icon" /></div>
          <div>
            <div class="epo-label">
              {{ $t(`executiveDashboard.projectOverview.health.${item.key}`) }}
            </div>
            <div class="epo-value">{{ formatThousands(item.value, 0) }}</div>
          </div>
        </div>
      </div>
    </div>
    <div class="epo-grid">
      <ProjectStatusChart class="epo-card" :show-static-data="showStaticData" />
      <ProjectProgressChart
        class="epo-card"
        :show-static-data="showStaticData"
        :mode="props.progressMode"
      />
    </div>
  </section>
</template>
<style scoped lang="less">
.executive-project-overview {
  padding: 22px 24px 24px;
}
.epo-heading {
  display: flex;
  gap: 14px;
  align-items: baseline;
  margin-bottom: 18px;
}
.epo-heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}
.epo-heading span,
.epo-label {
  color: var(--dm-text-2);
  font-size: 12px;
}
.epo-card {
  padding: 22px 24px;
  border-radius: 6px;
  background: var(--dm-bg-container);
}
.epo-card h3 {
  margin: 0 0 24px;
  color: var(--dm-text);
  font-size: 16px;
}
.epo-health {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  padding: 42px 0;
}
.epo-metric {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
}
.epo-metric--divided {
  border-left: 1px solid var(--dm-border-2);
}
.epo-icon {
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 20px;
}
.epo-label {
  color: var(--dm-text-1);
  margin-bottom: 10px;
}
.epo-value {
  color: var(--dm-text);
  font-size: 24px;
}
.epo-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin-top: 20px;
}
@media (max-width: 900px) {
  .epo-grid {
    grid-template-columns: 1fr;
  }
  .epo-health {
    gap: 20px;
  }
  .epo-metric--divided {
    border-left: 0;
  }
}
</style>
