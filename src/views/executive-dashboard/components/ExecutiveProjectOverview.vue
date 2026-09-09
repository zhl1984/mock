<script setup lang="ts">
import { computed } from "vue";
import {
  AlertFilled,
  CheckSquareFilled,
  SafetyCertificateFilled,
} from "@ant-design/icons-vue";
import type { Component } from "vue";
import { formatPercent, formatThousands } from "@/utils/format";
const props = defineProps<{ showStaticData: boolean }>();
type Key = "normal" | "attention" | "risk";
const health = [
  { key: "normal", value: 24, icon: SafetyCertificateFilled },
  { key: "attention", value: 8, icon: CheckSquareFilled },
  { key: "risk", value: 4, icon: AlertFilled },
] as { key: Key; value: number; icon: Component }[];
const statuses = [
  { key: "pending", value: 6, color: "#6ea1ff" },
  { key: "running", value: 18, color: "#1677ff" },
  { key: "paused", value: 4, color: "#f5bd4f" },
  { key: "completed", value: 6, color: "#22b983" },
  { key: "cancelled", value: 2, color: "#ef6b62" },
];
const total = computed(() =>
  props.showStaticData
    ? statuses.reduce((sum, item) => sum + item.value, 0)
    : 0,
);
const displayedHealth = computed(() =>
  props.showStaticData ? health : health.map((item) => ({ ...item, value: 0 })),
);
const displayedStatuses = computed(() =>
  props.showStaticData
    ? statuses
    : statuses.map((item) => ({ ...item, value: 0 })),
);
const displayedProgress = computed(() =>
  props.showStaticData ? [5, 7, 10, 6, 8] : [0, 0, 0, 0, 0],
);
</script>
<template>
  <section class="executive-project-overview">
    <div class="epo-heading">
      <h2>{{ $t("executiveDashboard.projectOverview.title") }}</h2>
      <span>{{ $t("executiveDashboard.projectOverview.subtitle") }}</span>
    </div>
    <div class="epo-card">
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
      <div class="epo-card epo-status">
        <h3>{{ $t("executiveDashboard.projectOverview.statusTitle") }}</h3>
        <div class="epo-status-body">
          <div class="epo-donut">
            <strong>{{ total }}</strong
            ><span>{{ $t("executiveDashboard.projectOverview.total") }}</span>
          </div>
          <div>
            <div
              v-for="item in displayedStatuses"
              :key="item.key"
              class="epo-status-row"
            >
              <i :style="{ background: item.color }" /><span>{{
                $t(`executiveDashboard.projectOverview.status.${item.key}`)
              }}</span
              ><b>{{ item.value }}</b
              ><em>{{
                total ? formatPercent(item.value / total, 1) : "0.0%"
              }}</em>
            </div>
          </div>
        </div>
      </div>
      <div class="epo-card">
        <h3>{{ $t("executiveDashboard.projectOverview.progressTitle") }}</h3>
        <div class="epo-bars">
          <div
            v-for="(value, index) in displayedProgress"
            :key="index"
            class="epo-bar"
            :style="{ height: `${value * 16}px` }"
          >
            <span>{{ value }}</span>
          </div>
        </div>
      </div>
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
.epo-label,
.epo-status-row {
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
.epo-status-body {
  display: flex;
  align-items: center;
  justify-content: space-around;
}
.epo-donut {
  display: flex;
  width: 160px;
  height: 160px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border: 16px solid #1677ff;
  border-top-color: #6ea1ff;
  border-right-color: #22b983;
  border-bottom-color: #f5bd4f;
  border-radius: 50%;
}
.epo-donut strong {
  font-size: 24px;
}
.epo-donut span {
  color: var(--dm-text-3);
  font-size: 12px;
}
.epo-status-row {
  display: grid;
  grid-template-columns: 12px 100px 30px 55px;
  gap: 8px;
  align-items: center;
  margin: 10px 0;
}
.epo-status-row i {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}
.epo-status-row b,
.epo-status-row em {
  font-style: normal;
  color: var(--dm-text);
}
.epo-bars {
  display: flex;
  height: 220px;
  align-items: flex-end;
  justify-content: space-around;
}
.epo-bar {
  position: relative;
  width: 24px;
  border-radius: 3px 3px 0 0;
  background: #1677ff;
}
.epo-bar span {
  position: absolute;
  top: -20px;
  width: 100%;
  text-align: center;
  font-size: 12px;
}
.epo-bar::after {
  position: absolute;
  top: calc(100% + 10px);
  width: 60px;
  transform: translateX(-18px);
  content: "";
  color: var(--dm-text-3);
  font-size: 10px;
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
