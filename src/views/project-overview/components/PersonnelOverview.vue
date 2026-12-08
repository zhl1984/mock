<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import {
  getPersonnelTrend,
  type OverviewPeriod,
} from "../personnel-statistics";

const props = withDefaults(defineProps<{ period?: OverviewPeriod }>(), {
  period: "7d",
});
const trend = computed(() => getPersonnelTrend(props.period));
const { t } = useI18n();
// 按日期槽位保留柱间距，日期较少时沿用 28px 的柱宽上限。
const personnelBarWidth = { barWidth: "68%", barMaxWidth: 28 };

const chartOption = computed<EChartsOption>(() => ({
  animation: true,
  animationDuration: 600,
  animationDurationUpdate: 360,
  tooltip: { trigger: "axis" },
  legend: { top: 0, right: 0, icon: "roundRect" },
  grid: { top: 42, left: 12, right: 12, bottom: 10, containLabel: true },
  xAxis: {
    type: "category",
    data: trend.value.dates,
    axisLabel: {
      formatter: (date: string) =>
        props.period === "30d" ? date.slice(-2) : date.slice(5),
      hideOverlap: true,
    },
  },
  yAxis: { type: "value", min: 0, minInterval: 1 },
  series: [
    {
      name: t("projectOverview.personnel.annotationActive"),
      type: "bar",
      ...personnelBarWidth,
      data: trend.value.annotation,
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
      ...personnelBarWidth,
      data: trend.value.quality,
      itemStyle: { color: "#722ed1", borderRadius: [3, 3, 0, 0] },
    },
  ],
}));
</script>

<template>
  <section class="project-personnel-overview">
    <div class="project-personnel-overview__heading">
      <h2>{{ t("projectOverview.personnel.title") }}</h2>
    </div>
    <div class="project-personnel-overview__grid">
      <a-card class="project-personnel-overview__card" :bordered="false">
        <h3>{{ t("projectOverview.personnel.annotationActive") }}</h3>
        <div class="project-personnel-overview__chart">
          <DmCharts :option="chartOption" animate-on-view />
        </div>
      </a-card>
      <a-card class="project-personnel-overview__card" :bordered="false">
        <h3>{{ t("projectOverview.personnel.qualityActive") }}</h3>
        <div class="project-personnel-overview__chart">
          <DmCharts :option="qualityOption" animate-on-view />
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
