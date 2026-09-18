<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { use } from "echarts/core";
import { BarChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import VChart from "vue-echarts";

import type { ProjectSampleStatistics, ProjectStatus } from "@/api/project";
import { formatThousands } from "@/utils/format";
import { useThemeStore } from "@/stores/theme";

use([
  BarChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  CanvasRenderer,
]);

const props = defineProps<{ statistics: ProjectSampleStatistics }>();
const { t } = useI18n();
const themeStore = useThemeStore();

type ProjectStatusConfig = {
  color: string;
  key: ProjectStatus;
  labelKey: string;
};

const projectStatusConfigs: ProjectStatusConfig[] = [
  {
    key: "PROCESSING",
    labelKey: "projectManagement.status.processing",
    color: "#8b5cf6",
  },
  {
    key: "RUNNING",
    labelKey: "projectManagement.status.running",
    color: "#1677ff",
  },
  {
    key: "COMPLETED",
    labelKey: "projectManagement.status.completed",
    color: "#22c55e",
  },
  {
    key: "FAILED",
    labelKey: "projectManagement.status.failed",
    color: "#ef4444",
  },
];

/** 根据项目状态统计生成百分比堆叠条和 Tooltip 共用的数据结构。 */
const chartData = computed(() =>
  projectStatusConfigs.map((config) => ({
    label: t(config.labelKey),
    legendLabel: `${t(config.labelKey)} ${formatThousands(
      props.statistics.byStatus[config.key],
      0,
    )}`,
    value: props.statistics.byStatus[config.key],
    percent: props.statistics.total
      ? (props.statistics.byStatus[config.key] / props.statistics.total) * 100
      : 0,
    color: config.color,
  })),
);

/** 全部项目样本数为零时展示空状态，避免绘制没有业务含义的零值条形。 */
const hasData = computed(() => props.statistics.total > 0);

/** 将比例格式化为至多一位小数的文本，避免零值或整数显示冗余精度。 */
function formatPercentage(value: number): string {
  return `${value.toFixed(value % 1 ? 1 : 0)}%`;
}

/** 组装单条百分比堆叠图，颜色与项目状态饼图保持一致。 */
const chartOption = computed<EChartsOption>(() => {
  const mutedColor = themeStore.isDark ? "rgb(255 255 255 / 55%)" : "#667085";

  return {
    color: chartData.value.map((item) => item.color),
    legend: {
      top: 4,
      left: 0,
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 16,
      textStyle: { color: mutedColor, fontSize: 12 },
      formatter: (name: string) =>
        chartData.value.find((item) => item.label === name)?.legendLabel ??
        name,
    },
    grid: { top: 48, right: 0, bottom: 26, left: 0 },
    tooltip: {
      trigger: "item",
      formatter: (params) => {
        const item = Array.isArray(params) ? params[0] : params;
        const source = chartData.value.find(
          (data) => data.label === item?.seriesName,
        );
        if (!source) return "";
        return `${item?.marker ?? ""}${source.label}<br/>${formatThousands(
          source.value,
          0,
        )}（${formatPercentage(source.percent)}）`;
      },
      backgroundColor: "rgb(0 0 0 / 70%)",
      borderWidth: 0,
      textStyle: { color: "#fff" },
    },
    xAxis: {
      type: "value",
      min: 0,
      max: 100,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: "transparent" } },
      axisLabel: {
        show: false,
      },
      splitLine: { show: false },
    },
    yAxis: {
      type: "category",
      data: [""],
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { show: false },
    },
    series: chartData.value.map((item, index) => ({
      type: "bar",
      name: item.label,
      stack: "sample-percent",
      barWidth: 30,
      data: [item.percent],
      itemStyle: {
        color: item.color,
        borderRadius:
          index === 0
            ? [4, 0, 0, 4]
            : index === chartData.value.length - 1
              ? [0, 4, 4, 0]
              : 0,
      },
      label: {
        show: false,
      },
    })),
  };
});
</script>

<template>
  <div class="project-sample-statistics-chart">
    <div class="pssc-header">
      <h2>{{ t("projectManagement.charts.samples.title") }}</h2>
      <span>
        {{
          t("projectManagement.charts.samples.total", {
            total: formatThousands(statistics.total, 0),
          })
        }}
      </span>
    </div>
    <div class="pssc-content">
      <VChart
        v-if="hasData"
        class="pssc-canvas"
        :option="chartOption"
        autoresize
      />
      <a-empty v-else :description="t('projectManagement.charts.empty')" />
    </div>
  </div>
</template>

<style scoped lang="less">
.project-sample-statistics-chart {
  min-width: 0;
}

.pssc-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.pssc-header h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
}

.pssc-header span {
  color: var(--dm-text-2);
  font-size: 12px;
  white-space: nowrap;
}

.pssc-content {
  display: flex;
  height: 176px;
  align-items: center;
  justify-content: center;
}

.pssc-canvas {
  width: 100%;
  height: 100%;
}

.pssc-content :deep(.ant-empty-description) {
  color: var(--dm-text-3);
}
</style>
