<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { use } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import VChart from "vue-echarts";

import { formatThousands } from "@/utils/format";
import { useThemeStore } from "@/stores/theme";

use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

type WorkloadPeriod = "week" | "month";
type WorkloadSeries = { labels: string[]; values: number[] };

const { t } = useI18n();
const themeStore = useThemeStore();
const period = ref<WorkloadPeriod>("week");
const periods: WorkloadPeriod[] = ["week", "month"];

/**
 * 日工作量接口尚未提供，原型阶段按确认需求保留可替换的模拟序列。
 * 后续接入接口时仅替换该数据源，不改变周期切换与图表展示结构。
 */
const workloadMock: Record<WorkloadPeriod, WorkloadSeries> = {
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

const periodOptions = computed(() =>
  periods.map((value) => ({
    label: t(`projectManagement.charts.dailyWorkload.period.${value}`),
    value,
  })),
);
const displayedSeries = computed(() => workloadMock[period.value]);

/** 按当前主题返回坐标轴与分割线颜色，确保图表在深色主题中可读。 */
function resolveAxisColors() {
  return {
    label: themeStore.isDark ? "rgb(255 255 255 / 55%)" : "#98a2b3",
    split: themeStore.isDark ? "rgb(255 255 255 / 12%)" : "#eef2f6",
  };
}

/** 根据选中周期生成工作量折线与渐变面积图配置。 */
const chartOption = computed<EChartsOption>(() => {
  const axisColors = resolveAxisColors();
  const series = displayedSeries.value;

  return {
    grid: { top: 16, right: 8, bottom: 8, left: 8, containLabel: true },
    tooltip: {
      trigger: "axis",
      backgroundColor: "rgb(0 0 0 / 70%)",
      borderWidth: 0,
      textStyle: { color: "#fff" },
      formatter: (params) => {
        const item = Array.isArray(params) ? params[0] : params;
        const value = Array.isArray(item?.value) ? item.value[1] : item?.value;
        return `${item?.axisValueLabel ?? ""}<br/>${item?.marker ?? ""}${t(
          "projectManagement.charts.dailyWorkload.series",
        )}：${formatThousands(Number(value) || 0, 0)}`;
      },
    },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: series.labels,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: axisColors.split } },
      axisLabel: { color: axisColors.label, fontSize: 11 },
    },
    yAxis: {
      type: "value",
      min: 0,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: {
        color: axisColors.label,
        fontSize: 11,
        formatter: (value: number) => formatThousands(value, 0),
      },
      splitLine: { lineStyle: { color: axisColors.split, type: "dashed" } },
    },
    series: [
      {
        type: "line",
        name: t("projectManagement.charts.dailyWorkload.series"),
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
  <div class="project-daily-workload-chart">
    <div class="pdwc-header">
      <h2>{{ t("projectManagement.charts.dailyWorkload.title") }}</h2>
      <a-segmented
        v-model:value="period"
        size="small"
        :options="periodOptions"
      />
    </div>
    <VChart class="pdwc-canvas" :option="chartOption" autoresize />
  </div>
</template>

<style scoped lang="less">
.project-daily-workload-chart {
  min-width: 0;
}

.pdwc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.pdwc-header h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
}

.pdwc-canvas {
  width: 100%;
  height: 176px;
}
</style>
