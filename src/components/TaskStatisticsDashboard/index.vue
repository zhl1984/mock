<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { use } from "echarts/core";
import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import VChart from "vue-echarts";

import { formatThousands } from "@/utils/format";
import { useThemeStore } from "@/stores/theme";

use([
  BarChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
]);

export type TaskStatisticsDashboardItem = {
  key: string;
  label: string;
  taskCount: number;
  sampleCount: number;
  color: string;
};

const props = defineProps<{
  items: TaskStatisticsDashboardItem[];
  taskTitle: string;
  sampleTitle: string;
}>();
const { t } = useI18n();
const themeStore = useThemeStore();
const period = ref<"week" | "month">("week");
const totalTasks = computed(() =>
  props.items.reduce((sum, item) => sum + item.taskCount, 0),
);
const totalSamples = computed(() =>
  props.items.reduce((sum, item) => sum + item.sampleCount, 0),
);
const samples = computed(() =>
  props.items.map((item) => ({
    ...item,
    percent: totalSamples.value
      ? (item.sampleCount / totalSamples.value) * 100
      : 0,
  })),
);
const muted = computed(() =>
  themeStore.isDark ? "rgb(255 255 255 / 55%)" : "#667085",
);
const taskOption = computed<EChartsOption>(() => ({
  tooltip: {
    trigger: "item",
    formatter: "{b}: {c} ({d}%)",
    backgroundColor: "rgb(0 0 0 / 70%)",
    borderWidth: 0,
    textStyle: { color: "#fff" },
  },
  legend: {
    right: 0,
    top: "middle",
    orient: "vertical",
    icon: "circle",
    itemWidth: 8,
    itemHeight: 8,
    itemGap: 8,
    textStyle: { color: muted.value, fontSize: 12 },
  },
  series: [
    {
      type: "pie",
      radius: ["54%", "76%"],
      center: ["34%", "50%"],
      label: {
        show: true,
        position: "center",
        // Canvas 中心汇总与页面指标共用平台字体，避免回退为不同数字字形。
        fontFamily: getComputedStyle(document.documentElement).fontFamily,
        fontWeight: 400,
        formatter: `{total|${totalTasks.value}}\n{label|${t("taskStatisticsDashboard.taskTotal")}}`,
        rich: {
          total: {
            color: themeStore.isDark ? "#f5f7fa" : "#1f2937",
            fontSize: 24,
            lineHeight: 30,
          },
          label: { color: muted.value, fontSize: 12, lineHeight: 18 },
        },
      },
      labelLine: { show: false },
      data: props.items.map((item) => ({
        name: item.label,
        value: item.taskCount,
        itemStyle: { color: item.color },
      })),
    },
  ],
}));
const sampleOption = computed<EChartsOption>(() => ({
  color: samples.value.map((item) => item.color),
  legend: {
    top: 4,
    left: 0,
    icon: "circle",
    itemWidth: 8,
    itemHeight: 8,
    itemGap: 12,
    textStyle: { color: muted.value, fontSize: 12 },
    formatter: (name: string) => {
      const item = samples.value.find((entry) => entry.label === name);
      return item
        ? `${item.label} ${formatThousands(item.sampleCount, 0)}`
        : name;
    },
  },
  tooltip: {
    trigger: "item",
    formatter: (params) => {
      const item = Array.isArray(params) ? params[0] : params;
      const source = samples.value.find(
        (entry) => entry.label === item?.seriesName,
      );
      return source
        ? `${item?.marker ?? ""}${source.label}<br/>${formatThousands(source.sampleCount, 0)}（${source.percent.toFixed(1)}%）`
        : "";
    },
    backgroundColor: "rgb(0 0 0 / 70%)",
    borderWidth: 0,
    textStyle: { color: "#fff" },
  },
  grid: { top: 48, right: 0, bottom: 4, left: 0 },
  xAxis: {
    type: "value",
    min: 0,
    max: 100,
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: { show: false },
    splitLine: { show: false },
  },
  yAxis: {
    type: "category",
    data: [""],
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: { show: false },
  },
  series: samples.value.map((item, index) => ({
    type: "bar",
    name: item.label,
    stack: "samples",
    barWidth: 30,
    data: [item.percent],
    itemStyle: {
      color: item.color,
      borderRadius:
        index === 0
          ? [4, 0, 0, 4]
          : index === samples.value.length - 1
            ? [0, 4, 4, 0]
            : 0,
    },
    label: { show: false },
  })),
}));
/** 原型阶段日工作量模拟序列，接口接入后替换该常量即可。 */
const workloadMock = {
  week: {
    labels: ["09-11", "09-12", "09-13", "09-14", "09-15", "09-16", "09-17"],
    values: [2600, 5800, 3400, 4500, 6900, 3600, 5100],
  },
  month: {
    labels: [
      "08-19",
      "08-22",
      "08-25",
      "08-28",
      "08-31",
      "09-03",
      "09-06",
      "09-09",
      "09-12",
      "09-15",
      "09-17",
    ],
    values: [3200, 4100, 2900, 5300, 4800, 6200, 3900, 5700, 4500, 6900, 5100],
  },
};
const workloadOption = computed<EChartsOption>(() => {
  const series = workloadMock[period.value];
  const split = themeStore.isDark ? "rgb(255 255 255 / 12%)" : "#eef2f6";
  return {
    grid: { top: 16, right: 8, bottom: 8, left: 8, containLabel: true },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgb(0 0 0 / 70%)",
      borderWidth: 0,
      textStyle: { color: "#fff" },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: series.labels,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: split } },
      axisLabel: { color: muted.value, fontSize: 11 },
    },
    yAxis: {
      type: "value",
      min: 0,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: muted.value, fontSize: 11 },
      splitLine: { lineStyle: { color: split, type: "dashed" } },
    },
    series: [
      {
        type: "line",
        smooth: true,
        symbol: "circle",
        symbolSize: 7,
        data: series.values,
        lineStyle: { width: 2, color: "#1677ff" },
        itemStyle: { color: "#1677ff" },
        areaStyle: { color: "rgb(22 119 255 / 14%)" },
      },
    ],
  };
});
</script>

<template>
  <section class="task-statistics-dashboard">
    <article class="tsd-card">
      <h2>{{ taskTitle }}</h2>
      <VChart
        v-if="totalTasks"
        class="tsd-chart"
        :option="taskOption"
        autoresize
      /><a-empty v-else :description="t('taskStatisticsDashboard.empty')" />
    </article>
    <article class="tsd-card">
      <header>
        <h2>{{ sampleTitle }}</h2>
        <span>{{
          t("taskStatisticsDashboard.sampleTotal", {
            total: formatThousands(totalSamples, 0),
          })
        }}</span>
      </header>
      <VChart
        v-if="totalSamples"
        class="tsd-chart"
        :option="sampleOption"
        autoresize
      /><a-empty v-else :description="t('taskStatisticsDashboard.empty')" />
    </article>
    <article class="tsd-card">
      <header>
        <h2>{{ t("taskStatisticsDashboard.dailyWorkload") }}</h2>
        <a-segmented
          v-model:value="period"
          size="small"
          :options="[
            { label: t('taskStatisticsDashboard.period.week'), value: 'week' },
            {
              label: t('taskStatisticsDashboard.period.month'),
              value: 'month',
            },
          ]"
        />
      </header>
      <VChart class="tsd-chart" :option="workloadOption" autoresize />
    </article>
  </section>
</template>

<style scoped lang="less">
.task-statistics-dashboard {
  display: grid;
  grid-template-columns: minmax(280px, 1fr) minmax(320px, 1.8fr) minmax(
      320px,
      2fr
    );
  gap: 12px;
}
.tsd-card {
  box-sizing: border-box;
  min-width: 0;
  min-height: 224px;
  padding: 18px 24px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.tsd-card header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.tsd-card h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
}
.tsd-card header span {
  color: var(--dm-text-2);
  font-size: 12px;
  white-space: nowrap;
}
.tsd-chart {
  width: 100%;
  height: 176px;
}
.tsd-card :deep(.ant-empty) {
  height: 176px;
  display: flex;
  align-items: center;
  justify-content: center;
}
@media (max-width: 1100px) {
  .task-statistics-dashboard {
    grid-template-columns: repeat(2, minmax(280px, 1fr));
  }
}
@media (max-width: 720px) {
  .task-statistics-dashboard {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
