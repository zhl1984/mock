<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import {
  getProductionTrend,
  type TrendPeriod,
  type TrendSeries,
} from "./production-trend";

const props = defineProps<{ showStaticData: boolean }>();
const { t } = useI18n();

const MANUAL_COLOR = "#1677ff";
const MODEL_COLOR = "#2dbb83";
const trendPeriod = ref<TrendPeriod>("day");
const trendPeriods: TrendPeriod[] = ["day", "week", "month"];

const trendPeriodOptions = computed(() =>
  trendPeriods.map((value) => ({
    label: t(`executiveDashboard.dataOverview.trend.period.${value}`),
    value,
  })),
);

/** 当前周期下的展示序列；无权限账号返回空数组以触发空状态。 */
const displayedTrend = computed<TrendSeries>(() => {
  if (!props.showStaticData) {
    return { labels: [], tooltipLabels: [], manual: [], model: [] };
  }
  return getProductionTrend(trendPeriod.value);
});

/** 组装堆叠柱状图配置：人工在下、模型在上，图例与 Tooltip 文案走国际化。 */
const chartOption = computed<EChartsOption>(() => {
  const series = displayedTrend.value;
  const manualName = t("executiveDashboard.dataOverview.trend.manual");
  const modelName = t("executiveDashboard.dataOverview.trend.model");

  return {
    color: [MANUAL_COLOR, MODEL_COLOR],
    legend: {
      left: 0,
      top: 0,
      icon: "roundRect",
    },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      // 按类目汇总人工与模型完成量，便于对照堆叠柱的分段高度。
      formatter: (params) => {
        const items = Array.isArray(params) ? params : [params];
        const title = series.tooltipLabels[items[0]?.dataIndex ?? -1] ?? "";
        const lines = items.map((item) => {
          const value = Array.isArray(item.value) ? item.value[1] : item.value;
          return `${item.marker ?? ""}${item.seriesName}: ${value ?? 0}`;
        });
        return [title, ...lines].join("<br/>");
      },
    },
    grid: { top: 44 },
    xAxis: {
      type: "category",
      data: series.labels,
      axisLabel: { hideOverlap: true },
    },
    yAxis: {
      min: 0,
    },
    series: [
      {
        type: "bar",
        name: manualName,
        stack: "production",
        data: series.manual,
        itemStyle: { color: MANUAL_COLOR },
      },
      {
        type: "bar",
        name: modelName,
        stack: "production",
        data: series.model,
        itemStyle: {
          color: MODEL_COLOR,
          // 仅顶部系列圆角，贴合设计稿堆叠柱上沿。
          borderRadius: [3, 3, 0, 0],
        },
      },
    ],
  };
});
</script>

<template>
  <div class="production-trend-chart">
    <div class="ptc-head">
      <h3>{{ t("executiveDashboard.dataOverview.trend.title") }}</h3>
      <a-segmented
        v-model:value="trendPeriod"
        size="small"
        :options="trendPeriodOptions"
      />
    </div>
    <div class="ptc-chart">
      <DmCharts
        :option="chartOption"
        :show-empty="!showStaticData"
        animate-on-view
      />
    </div>
  </div>
</template>

<style scoped lang="less">
.production-trend-chart {
  min-width: 0;
}
.ptc-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.ptc-head h3 {
  margin: 0;
  color: var(--dm-text);
  font-size: 16px;
}
.ptc-chart {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 260px;
  margin-top: 12px;
}
</style>
