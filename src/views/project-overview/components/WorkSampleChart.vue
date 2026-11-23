<script setup lang="ts">
import { computed } from "vue";
import type { EChartsOption } from "echarts";
import type { ProjectOverviewPeriod } from "@/api/project-overview";
import { overviewDateAxis } from "@/views/project-overview/date-axis";
import { InfoCircleOutlined } from "@ant-design/icons-vue";

import DmCharts from "@/components/Charts/index.vue";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { useThemeStore } from "@/stores/theme";
import { formatThousands } from "@/utils/format";

/** 工作概览中的一个样本量序列。values 与 dates 按同一顺序对齐。 */
export interface WorkSampleMetric {
  key: string;
  label: string;
  hint: string;
  color: string;
  total: number;
  values: number[];
}

const props = withDefaults(
  defineProps<{
    title: string;
    dates: string[];
    period: ProjectOverviewPeriod;
    metrics: WorkSampleMetric[];
    /** 分组柱宽度。质检序列更多，需要更窄的柱。 */
    barWidth?: number;
  }>(),
  { barWidth: 12 },
);

const themeStore = useThemeStore();

/** 图例文字跟随主题，避免深色背景下仍使用浅色页的灰色。 */
const legendColor = computed(() =>
  themeStore.isDark ? "rgb(255 255 255 / 65%)" : "rgb(0 0 0 / 65%)",
);

/** 没有日期时展示空图，不把全零序列当成未返回。 */
const isEmpty = computed(() => props.dates.length === 0);

/** 组装分组柱：同一日期并排，提示只含名称和数量。 */
const chartOption = computed<EChartsOption>(() => ({
  legend: {
    right: 0,
    top: 0,
    // 只清掉上内边距。写成单元素数组，右侧 8px 补偿仍沿用公共图例配置。
    padding: [0],
    icon: "roundRect",
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 12,
    textStyle: { color: legendColor.value, fontSize: 12 },
  },
  tooltip: {
    renderMode: "richText",
    axisPointer: { type: "shadow" },
    // 日期和系列名来自数据与文案，用纯文本拼接，不插入百分比。
    formatter: (params) => {
      const items = Array.isArray(params) ? params : [params];
      const title = String(items[0]?.name ?? "");
      const lines = items.map((item) => {
        const value = Array.isArray(item.value) ? item.value[1] : item.value;
        const displayValue = formatThousands(
          typeof value === "number" ? value : null,
          0,
        );
        return `${item.marker ?? ""}${item.seriesName ?? ""}: ${displayValue}`;
      });
      return title ? [title, ...lines].join("\n") : DEFAULT_EMPTY_TEXT;
    },
  },
  grid: { top: 36 },
  xAxis: overviewDateAxis(props.dates, props.period),
  yAxis: { min: 0, minInterval: 1 },
  series: props.metrics.map((metric) => ({
    type: "bar" as const,
    name: metric.label,
    data: metric.values,
    barWidth: props.barWidth,
    itemStyle: { color: metric.color },
  })),
}));
</script>

<template>
  <div class="work-sample-chart">
    <h3 class="font-md">{{ title }}</h3>
    <div class="wsc-metrics">
      <div v-for="metric in metrics" :key="metric.key" class="wsc-metric">
        <div class="wsc-label">
          <span>{{ metric.label }}</span>
          <a-tooltip :title="metric.hint">
            <InfoCircleOutlined class="wsc-hint" />
          </a-tooltip>
        </div>
        <div class="wsc-value">{{ formatThousands(metric.total, 0) }}</div>
      </div>
    </div>
    <div class="wsc-chart m-t-32">
      <DmCharts :option="chartOption" :show-empty="isEmpty" />
    </div>
  </div>
</template>

<style scoped lang="less">
.work-sample-chart {
  min-width: 0;
}

.work-sample-chart h3 {
  margin: 0;
  color: var(--dm-text);
}

.wsc-metrics {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-top: 20px;
}

.wsc-label {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--dm-text-2);
  font-size: 12px;
  white-space: nowrap;
}

.wsc-hint {
  color: var(--dm-text-3);
  font-size: 14px;
  cursor: help;
}

.wsc-value {
  margin-top: 8px;
  color: var(--dm-text);
  font-size: 24px;
  line-height: 32px;
  font-weight: 400;
}

.wsc-chart {
  height: 220px;
}
</style>
