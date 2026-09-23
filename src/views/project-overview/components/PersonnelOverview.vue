<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";

const labels = ["09-14", "09-15", "09-16", "09-17", "09-18", "09-19", "09-20"];
const { t } = useI18n();
const chartOption = computed<EChartsOption>(() => ({
  animation: true,
  animationDuration: 600,
  animationDurationUpdate: 360,
  tooltip: { trigger: "axis" },
  legend: { top: 0, right: 0, icon: "roundRect" },
  grid: { top: 42, left: 12, right: 12, bottom: 10, containLabel: true },
  xAxis: { type: "category", data: labels },
  yAxis: { type: "value", min: 0, minInterval: 1 },
  series: [
    {
      name: t("projectOverview.personnel.annotationActive"),
      type: "bar",
      data: [12, 14, 13, 16, 15, 17, 16],
      itemStyle: { color: "#1677ff", borderRadius: [3, 3, 0, 0] },
    },
  ],
}));
const qualityOption = computed<EChartsOption>(() => ({
  ...chartOption.value,
  series: [
    {
      name: t("projectOverview.personnel.qualityActive"),
      type: "bar",
      data: [8, 9, 10, 9, 11, 10, 12],
      itemStyle: { color: "#722ed1", borderRadius: [3, 3, 0, 0] },
    },
  ],
}));
</script>

<template>
  <section class="project-personnel-overview">
    <div class="project-personnel-overview__heading">
      <h2>{{ t("projectOverview.personnel.title") }}</h2>
      <span>{{ t("projectOverview.personnel.subtitle") }}</span>
    </div>
    <div class="project-personnel-overview__grid">
      <a-card class="project-personnel-overview__card" :bordered="false">
        <h3>{{ t("projectOverview.personnel.annotationActive") }}</h3>
        <div class="project-personnel-overview__chart">
          <DmCharts :option="chartOption" />
        </div>
      </a-card>
      <a-card class="project-personnel-overview__card" :bordered="false">
        <h3>{{ t("projectOverview.personnel.qualityActive") }}</h3>
        <div class="project-personnel-overview__chart">
          <DmCharts :option="qualityOption" />
        </div>
      </a-card>
    </div>
  </section>
</template>

<style scoped lang="less">
.project-personnel-overview {
  padding: 22px 24px 24px;
}
.project-personnel-overview__heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}
.project-personnel-overview__heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}
.project-personnel-overview__heading span {
  color: var(--dm-text-2);
  font-size: 12px;
}
.project-personnel-overview__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.project-personnel-overview__card {
  border-radius: 6px;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 8px rgb(0 0 0 / 3%);
}
.project-personnel-overview__card h3 {
  margin: 0 0 18px;
  color: var(--dm-text);
  font-size: 16px;
}
.project-personnel-overview__chart {
  height: 280px;
}
@media (max-width: 900px) {
  .project-personnel-overview__grid {
    grid-template-columns: 1fr;
  }
}
</style>
