<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";

import DmCharts from "@/components/Charts/index.vue";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatThousands } from "@/utils/format";
import { ProjectOverviewStatusKey } from "@/api/project-overview";
import type { ProjectOverviewChartItem } from "@/views/project-overview/types";

const props = defineProps<{ items: ProjectOverviewChartItem[] }>();
const { t } = useI18n();

/** 项目总览状态色。未列出的 key 用中性色，避免误用数据总览的状态编码。 */
const statusColors: Record<string, string> = {
  [ProjectOverviewStatusKey.Pending]: "#6ea1ff",
  [ProjectOverviewStatusKey.Processing]: "#faad14",
  [ProjectOverviewStatusKey.Running]: "#1677ff",
  [ProjectOverviewStatusKey.Completed]: "#22b983",
  [ProjectOverviewStatusKey.Failed]: "#ef6b62",
};

/** 环形中心使用各状态项目数合计。 */
const total = computed(() =>
  props.items.reduce((sum, item) => sum + item.count, 0),
);

/** 图例保留零值状态，数量和百分比按传入内容展示。 */
const displayedStatuses = computed(() =>
  props.items.map((item) => ({
    ...item,
    color: statusColors[item.key] ?? "#8c8c8c",
    countDisplay: formatThousands(item.count, 0),
    percentDisplay: item.percentage ?? DEFAULT_EMPTY_TEXT,
  })),
);

/** 没有状态项时画布铺满卡片；有零值图例时仍左右分栏。 */
const chartCanvasClass = computed(() => ({
  "posc-canvas--fill": props.items.length === 0,
}));

/** 组装环形图：扇区按数量占比，中心展示项目总数；图例由右侧列表呈现。 */
const chartOption = computed<EChartsOption>(() => {
  const sum = total.value;
  const caption = t("projectOverview.total");
  const chartItems = displayedStatuses.value.filter((item) => item.count > 0);

  return {
    legend: { show: false },
    tooltip: {
      renderMode: "richText",
      // 百分比使用数据原值，不用图表按扇区重新计算的比例。
      formatter: (params) => {
        const item = Array.isArray(params) ? params[0] : params;
        const status = chartItems[item.dataIndex];
        return status
          ? `${item.marker ?? ""}${status.label}: ${status.countDisplay} (${status.percentDisplay})`
          : DEFAULT_EMPTY_TEXT;
      },
    },
    series: [
      {
        type: "pie",
        // 圆心总数随数据变化；圆环位置和富文本样式走公共饼图默认配置。
        label: {
          formatter: `{total|${formatThousands(sum, 0)}}\n{caption|${caption}}`,
        },
        // 零值不画扇区，避免占位角；图例仍展示全部状态。
        data: chartItems.map((item) => ({
          name: item.label,
          value: item.count,
          itemStyle: { color: item.color },
        })),
      },
    ],
  };
});
</script>

<template>
  <div class="po-status-chart">
    <h3 class="font-md">{{ t("projectOverview.statusTitle") }}</h3>
    <div class="posc-body">
      <DmCharts
        class="posc-canvas"
        :class="chartCanvasClass"
        :option="chartOption"
        :show-empty="total === 0"
      />
      <div v-if="items.length" class="posc-legend">
        <div
          v-for="item in displayedStatuses"
          :key="item.key"
          class="posc-status-row"
        >
          <i :style="{ background: item.color }" />
          <span>{{ item.label }}</span>
          <b>{{ item.countDisplay }}</b>
          <em>{{ item.percentDisplay }}</em>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
.po-status-chart {
  min-width: 0;
}

.po-status-chart h3 {
  margin: 0;
  color: var(--dm-text);
}

.posc-body {
  display: flex;
  align-items: center;
  justify-content: space-around;
  height: 220px;
  margin-top: 12px;
  min-width: 0;
}

.posc-canvas {
  width: 180px;
  height: 180px;
  flex-shrink: 0;
}

.posc-canvas--fill {
  width: 100%;
  height: 100%;
}

.posc-legend {
  min-width: 0;
}

.posc-status-row {
  display: grid;
  grid-template-columns: 12px 100px 30px 55px;
  gap: 8px;
  align-items: center;
  margin: 10px 0;
  color: var(--dm-text-2);
}

.posc-status-row i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.posc-status-row b,
.posc-status-row em {
  font-style: normal;
  color: var(--dm-text);
}
</style>
