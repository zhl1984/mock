<script setup lang="ts">
import { computed } from "vue";
import type { EChartsOption } from "echarts";
import type { ProjectOverviewPeriod } from "@/api/project-overview";
import { overviewDateAxis } from "@/views/project-overview/date-axis";
import { InfoCircleOutlined } from "@ant-design/icons-vue";

import DmCharts from "@/components/Charts/index.vue";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatEfficiencyTooltipLine } from "@/views/project-overview/efficiency-tooltip";

/** 一条效率或时长序列。values 与 dates 按同一顺序对齐。 */
export interface EfficiencySeries {
  key: string;
  label: string;
  hint: string;
  color: string;
  values: Array<number | null>;
}

const props = withDefaults(
  defineProps<{
    title: string;
    dates: string[];
    period: ProjectOverviewPeriod;
    series: EfficiencySeries[];
    /** 纵轴上限。效率和时长的刻度范围不同，由调用方固定。 */
    yMax: number;
    /** 纵轴刻度间隔，与设计稿主刻度一致。 */
    yInterval: number;
    /** 为 true 时悬停保留原小数位。时长使用，效率仍收成一位。 */
    rawFraction?: boolean;
    /** 悬停名称后的单位。效率传样本/小时，时长传分钟。 */
    valueUnit?: string;
  }>(),
  { rawFraction: false, valueUnit: "" },
);

/** 没有日期时展示空图，不把全零序列当成未返回。 */
const isEmpty = computed(() => props.dates.length === 0);

/** 把 #RRGGBB 转成带透明度的颜色，供面积渐变使用。 */
function fade(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

/** 组装平滑面积图。图例由卡片头部绘制，图表内不再重复。 */
const chartOption = computed<EChartsOption>(() => ({
  tooltip: {
    renderMode: "richText",
    axisPointer: { type: "line" },
    // 提示只保留日期、名称和数值，避免效率被显示成百分比。
    formatter: (params) => {
      const items = Array.isArray(params) ? params : [params];
      const title = String(items[0]?.name ?? "");
      const lines = items.map((item) => {
        const value = Array.isArray(item.value) ? item.value[1] : item.value;
        const line = formatEfficiencyTooltipLine(
          String(item.seriesName ?? ""),
          value,
          {
            rawFraction: props.rawFraction,
            unit: props.valueUnit,
          },
        );
        return `${item.marker ?? ""}${line}`;
      });
      return title ? [title, ...lines].join("\n") : DEFAULT_EMPTY_TEXT;
    },
  },
  grid: { top: 16 },
  xAxis: overviewDateAxis(props.dates, props.period),
  yAxis: { min: 0, max: props.yMax, interval: props.yInterval },
  series: props.series.map((item) => ({
    type: "line" as const,
    name: item.label,
    data: item.values,
    smooth: true,
    symbol: props.period === "today" ? "circle" : "none",
    symbolSize: 6,
    color: item.color,
    lineStyle: { color: item.color },
    itemStyle: { color: item.color },
    areaStyle: {
      color: {
        type: "linear" as const,
        x: 0,
        y: 0,
        x2: 0,
        y2: 1,
        colorStops: [
          { offset: 0, color: fade(item.color, 0.28) },
          { offset: 1, color: fade(item.color, 0.02) },
        ],
      },
    },
  })),
}));
</script>

<template>
  <div class="efficiency-trend-chart">
    <div class="etc-head">
      <h3 class="font-md">{{ title }}</h3>
      <!-- 右侧留出坐标轴 8px，说明图标右边缘与 X 轴末端对齐。 -->
      <div class="etc-legend m-r-8">
        <div v-for="item in series" :key="item.key" class="etc-legend-item">
          <i class="etc-swatch" :style="{ background: item.color }" />
          <span>{{ item.label }}</span>
          <a-tooltip :title="item.hint">
            <InfoCircleOutlined class="etc-hint" />
          </a-tooltip>
        </div>
      </div>
    </div>
    <div class="etc-chart">
      <DmCharts :option="chartOption" :show-empty="isEmpty" />
    </div>
  </div>
</template>

<style scoped lang="less">
.efficiency-trend-chart {
  min-width: 0;
}

.etc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.efficiency-trend-chart h3 {
  margin: 0;
  color: var(--dm-text);
}

.etc-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
}

.etc-legend-item {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 16px;
  color: var(--dm-text-2);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
}

.etc-swatch {
  display: block;
  flex-shrink: 0;
  width: 10px;
  height: 10px;
  border-radius: 2px;
}

.etc-hint {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dm-text-3);
  font-size: 12px;
  /* 去掉图标默认的基线偏移，让说明图标和色块、文字处在同一中线。 */
  line-height: 0;
  vertical-align: 0;
  cursor: help;
}

.etc-chart {
  height: 240px;
  margin-top: 12px;
}
</style>
