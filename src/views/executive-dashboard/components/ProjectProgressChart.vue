<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { use } from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import VChart from "vue-echarts";

import { useThemeStore } from "@/stores/theme";

use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const props = defineProps<{ showStaticData: boolean }>();
const { t } = useI18n();
const themeStore = useThemeStore();

type ProgressBucketKey = "r0" | "r25" | "r50" | "r75" | "r100";

const BAR_COLOR = "#1677ff";
const progressBucketKeys: ProgressBucketKey[] = [
  "r0",
  "r25",
  "r50",
  "r75",
  "r100",
];
/** 进度区间 mock 计数，柱顶依次为 0 / 0 / 1 / 0 / 0。 */
const progressMock: Record<ProgressBucketKey, number> = {
  r0: 0,
  r25: 0,
  r50: 1,
  r75: 0,
  r100: 0,
};

/** 按主题读取坐标轴、分割线与柱顶文字颜色。 */
function resolveChartColors() {
  const muted = themeStore.isDark
    ? "rgb(255 255 255 / 45%)"
    : "rgb(0 0 0 / 45%)";
  const strong = themeStore.isDark
    ? "rgb(255 255 255 / 85%)"
    : "rgb(0 0 0 / 88%)";
  return {
    label: muted,
    value: strong,
    split: themeStore.isDark ? "rgb(255 255 255 / 12%)" : "#e8edf3",
  };
}

/** 组装进度分布柱状图：Y 轴从 0 起自适应，柱顶展示各区间项目数。 */
const chartOption = computed<EChartsOption>(() => {
  const colors = resolveChartColors();
  const labels = progressBucketKeys.map((key) =>
    t(`executiveDashboard.projectOverview.progressBuckets.${key}`),
  );
  const values = props.showStaticData
    ? progressBucketKeys.map((key) => progressMock[key])
    : [];

  return {
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      backgroundColor: "rgb(0 0 0 / 65%)",
      borderWidth: 0,
      textStyle: { color: "#fff" },
      // 提示区间与项目数，避免仅依赖柱顶数字在窄屏被裁切。
      formatter: (params) => {
        const items = Array.isArray(params) ? params : [params];
        const item = items[0];
        const value = Array.isArray(item?.value) ? item.value[1] : item?.value;
        return `${item?.name ?? ""}: ${value ?? 0}`;
      },
    },
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    xAxis: {
      type: "category",
      data: labels,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: colors.label, fontSize: 12 },
    },
    yAxis: {
      type: "value",
      min: 0,
      minInterval: 1,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: colors.label, fontSize: 12 },
      splitLine: {
        lineStyle: { type: "dashed", color: colors.split },
      },
    },
    series: [
      {
        type: "bar",
        name: t("executiveDashboard.projectOverview.progressTitle"),
        barWidth: 28,
        data: values,
        itemStyle: { color: BAR_COLOR, borderRadius: [3, 3, 0, 0] },
        label: {
          show: true,
          position: "top",
          color: colors.value,
          fontSize: 12,
        },
      },
    ],
  };
});
</script>

<template>
  <div class="project-progress-chart">
    <h3>{{ t("executiveDashboard.projectOverview.progressTitle") }}</h3>
    <div class="ppc-chart">
      <VChart
        v-if="showStaticData"
        class="ppc-canvas"
        :option="chartOption"
        autoresize
      />
      <a-empty
        v-else
        class="ppc-empty"
        :description="t('executiveDashboard.projectOverview.progressEmpty')"
      />
    </div>
  </div>
</template>

<style scoped lang="less">
.project-progress-chart {
  min-width: 0;
}
.project-progress-chart h3 {
  margin: 0;
  color: var(--dm-text);
  font-size: 16px;
}
.ppc-chart {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 220px;
  margin-top: 12px;
}
.ppc-canvas {
  width: 100%;
  height: 100%;
}
.ppc-empty :deep(.ant-empty-description) {
  color: var(--dm-text-3);
}
</style>
