<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";

import DmCharts from "@/components/Charts/index.vue";
import { useThemeStore } from "@/stores/theme";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatThousands } from "@/utils/format";
import type { ProjectOverviewChartItem } from "@/views/project-overview/types";

const props = defineProps<{ items: ProjectOverviewChartItem[] }>();
const { t } = useI18n();
const themeStore = useThemeStore();

const BAR_COLOR = "#1677ff";

/** 按主题读取柱顶文字颜色，深色下避免使用浅色文字。 */
function resolveChartColors() {
  const strong = themeStore.isDark
    ? "rgb(255 255 255 / 85%)"
    : "rgb(0 0 0 / 88%)";
  return { value: strong };
}

/** 组装进度柱状图：Y 轴从 0 起按整数递增，柱顶展示数量。 */
const chartOption = computed<EChartsOption>(() => {
  const colors = resolveChartColors();
  return {
    tooltip: {
      renderMode: "richText",
      axisPointer: { type: "shadow" },
      // 没有百分比时显示缺失占位，不按柱高自行计算比例。
      formatter: (params) => {
        const items = Array.isArray(params) ? params : [params];
        const item = items[0];
        const bucket = item ? props.items[item.dataIndex] : undefined;
        return bucket
          ? `${bucket.label}: ${formatThousands(bucket.count, 0)} (${bucket.percentage ?? DEFAULT_EMPTY_TEXT})`
          : DEFAULT_EMPTY_TEXT;
      },
    },
    grid: { top: 28 },
    xAxis: {
      data: props.items.map((item) => item.label),
    },
    yAxis: {
      min: 0,
      minInterval: 1,
    },
    series: [
      {
        type: "bar",
        name: t("projectOverview.progressTitle"),
        data: props.items.map((item) => item.count),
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
  <div class="po-progress-chart">
    <h3 class="font-md">{{ t("projectOverview.progressTitle") }}</h3>
    <div class="popc-chart">
      <DmCharts :option="chartOption" :show-empty="!items.length" />
    </div>
  </div>
</template>

<style scoped lang="less">
.po-progress-chart {
  min-width: 0;
}

.po-progress-chart h3 {
  margin: 0;
  color: var(--dm-text);
}

.popc-chart {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 220px;
  margin-top: 12px;
}
</style>
