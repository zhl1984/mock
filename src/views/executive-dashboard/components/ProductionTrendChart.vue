<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";

const props = defineProps<{ showStaticData: boolean }>();
const { t } = useI18n();

type TrendPeriod = "day" | "week" | "month";
type TrendSeries = {
  labels: string[];
  manual: number[];
  model: number[];
};

const MANUAL_COLOR = "#1677ff";
const MODEL_COLOR = "#2dbb83";
const trendPeriod = ref<TrendPeriod>("day");
const trendPeriods: TrendPeriod[] = ["day", "week", "month"];

/**
 * 按日/周/月的生产趋势 mock。
 * 按日序列对齐设计稿 05-14 至 05-20 的堆叠柱形态，周/月仅切换类目与量级。
 */
const trendMock: Record<TrendPeriod, TrendSeries> = {
  day: {
    labels: ["09-09", "09-10"],
    manual: [50, 46],
    model: [500, 700],
  },
  week: {
    labels: ["9月第一周"],
    manual: [96],
    model: [1200],
  },
  month: {
    labels: ["09月"],
    manual: [96],
    model: [1200],
  },
};

const trendPeriodOptions = computed(() =>
  trendPeriods.map((value) => ({
    label: t(`executiveDashboard.dataOverview.trend.period.${value}`),
    value,
  })),
);

/** 当前周期下的展示序列；无权限账号返回空数组以触发空状态。 */
const displayedTrend = computed<TrendSeries>(() => {
  if (!props.showStaticData) {
    return { labels: [], manual: [], model: [] };
  }
  return trendMock[trendPeriod.value];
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
      axisPointer: { type: "shadow" },
      // 按类目汇总人工与模型完成量，便于对照堆叠柱的分段高度。
      formatter: (params) => {
        const items = Array.isArray(params) ? params : [params];
        const title = String(items[0]?.name ?? "");
        const lines = items.map((item) => {
          const value = Array.isArray(item.value) ? item.value[1] : item.value;
          return `${item.marker ?? ""}${item.seriesName}: ${value ?? 0}`;
        });
        return [title, ...lines].join("<br/>");
      },
    },
    grid: { top: 44 },
    xAxis: {
      data: series.labels,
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
        v-if="showStaticData"
        class="ptc-canvas"
        :option="chartOption"
      />
      <a-empty
        v-else
        class="ptc-empty"
        :description="t('executiveDashboard.dataOverview.trend.empty')"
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
.ptc-canvas {
  width: 100%;
  height: 100%;
}
.ptc-empty :deep(.ant-empty-description) {
  color: var(--dm-text-3);
}
</style>
