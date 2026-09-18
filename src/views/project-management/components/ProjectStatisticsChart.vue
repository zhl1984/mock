<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { use } from "echarts/core";
import { PieChart } from "echarts/charts";
import { LegendComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import VChart from "vue-echarts";

import type { ProjectStatistics, ProjectStatus } from "@/api/project";
import { useThemeStore } from "@/stores/theme";

use([PieChart, LegendComponent, TooltipComponent, CanvasRenderer]);

const props = defineProps<{ statistics: ProjectStatistics }>();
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

/** 将接口状态统计转换为图例和饼图共用的数据结构。 */
const chartData = computed(() =>
  projectStatusConfigs.map((config) => ({
    name: t(config.labelKey),
    value: props.statistics[config.key],
    itemStyle: { color: config.color },
  })),
);

/** 仅在接口返回至少一个项目时渲染图表，避免空数据出现无意义圆环。 */
const hasData = computed(() => props.statistics.total > 0);

/** 组装环形图配置，并根据主题调整中央文字与图例颜色。 */
const chartOption = computed<EChartsOption>(() => {
  const textColor = themeStore.isDark ? "#f5f7fa" : "#1f2937";
  const mutedColor = themeStore.isDark ? "rgb(255 255 255 / 55%)" : "#667085";

  return {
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
      itemGap: 10,
      textStyle: { color: mutedColor, fontSize: 12 },
    },
    series: [
      {
        type: "pie",
        radius: ["54%", "76%"],
        center: ["34%", "50%"],
        avoidLabelOverlap: true,
        label: {
          show: true,
          position: "center",
          formatter: `{total|${props.statistics.total}}\n{label|${t(
            "projectManagement.charts.projectTotal",
          )}}`,
          rich: {
            total: {
              color: textColor,
              fontSize: 24,
              fontWeight: 500,
              lineHeight: 30,
            },
            label: { color: mutedColor, fontSize: 12, lineHeight: 18 },
          },
        },
        labelLine: { show: false },
        data: chartData.value,
      },
    ],
  };
});
</script>

<template>
  <div class="project-statistics-chart">
    <h2>{{ t("projectManagement.charts.project.title") }}</h2>
    <div class="psc-content">
      <VChart
        v-if="hasData"
        class="psc-canvas"
        :option="chartOption"
        autoresize
      />
      <a-empty
        v-else
        class="psc-empty"
        :description="t('projectManagement.charts.empty')"
      />
    </div>
  </div>
</template>

<style scoped lang="less">
.project-statistics-chart {
  min-width: 0;
}

.project-statistics-chart h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
}

.psc-content {
  display: flex;
  height: 176px;
  align-items: center;
  justify-content: center;
}

.psc-canvas {
  width: 100%;
  height: 100%;
}

.psc-empty :deep(.ant-empty-description) {
  color: var(--dm-text-3);
}
</style>
