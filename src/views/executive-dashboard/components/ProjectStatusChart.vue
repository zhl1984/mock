<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";

import DmCharts from "@/components/Charts/index.vue";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatThousands } from "@/utils/format";
import type { DashboardDistribution } from "@/views/executive-dashboard/types";

const props = defineProps<{ items: DashboardDistribution[] }>();
const { t } = useI18n();

/** 已知状态保持稳定颜色，新增后端状态以中性色展示。 */
const statusColors: Record<string, string> = {
  PROCESSING: "#6ea1ff",
  RUNNING: "#1677ff",
  COMPLETED: "#22b983",
  FAILED: "#ef6b62",
};

/** 仅覆盖本模块约定的三项文案，未知状态继续用接口 label。 */
const statusLabelKeys: Record<string, string> = {
  PENDING: "executiveDashboard.projectOverview.statusLabels.PENDING",
  PROCESSING: "executiveDashboard.projectOverview.statusLabels.PROCESSING",
  FAILED: "executiveDashboard.projectOverview.statusLabels.FAILED",
};

/** 待开始、处理中、异常使用页面文案；其他状态保留接口原文。 */
function statusLabel(item: DashboardDistribution): string {
  const labelKey = statusLabelKeys[item.key];
  if (!labelKey) return item.label;
  const translated = t(labelKey);
  // 文案缺失时 t 会返回 key 路径，此时退回接口 label，避免图例出现整段路径。
  return translated === labelKey ? item.label : translated;
}

/** 环形中心使用接口各状态的项目数合计，不混用其他统计范围。 */
const total = computed(() =>
  props.items.reduce((sum, item) => sum + item.count, 0),
);

/** 图例保留零值状态；约定状态用页面文案，其余名称和百分比仍来自接口。 */
const displayedStatuses = computed(() =>
  props.items.map((item) => ({
    ...item,
    labelDisplay: statusLabel(item),
    color: statusColors[item.key] ?? "#8c8c8c",
    countDisplay: formatThousands(item.count, 0),
    percentDisplay: item.percentage ?? DEFAULT_EMPTY_TEXT,
  })),
);

/** 无分布数据时铺满卡片；有零值图例时仍保留左右布局。 */
const chartCanvasClass = computed(() => ({
  "psc-canvas--fill": props.items.length === 0,
}));

/** 组装环形图：扇区按真实占比，中心展示项目总数；ECharts 图例关闭，改由右侧自定义列表呈现。 */
const chartOption = computed<EChartsOption>(() => {
  const sum = total.value;
  const caption = t("executiveDashboard.projectOverview.total");
  const chartItems = displayedStatuses.value.filter((item) => item.count > 0);

  return {
    legend: { show: false },
    tooltip: {
      renderMode: "richText",
      // API 标签采用富文本渲染，百分比使用后端原值而非图表自动计算值。
      formatter: (params) => {
        const item = Array.isArray(params) ? params[0] : params;
        const status = chartItems[item.dataIndex];
        return status
          ? `${item.marker ?? ""}${status.labelDisplay}: ${status.countDisplay} (${status.percentDisplay})`
          : DEFAULT_EMPTY_TEXT;
      },
    },
    series: [
      {
        type: "pie",
        // 圆心总数文案随数据变化；show / position / rich 走公共饼图默认配置。
        label: {
          formatter: `{total|${formatThousands(sum, 0)}}\n{caption|${caption}}`,
        },
        // 零值不绘制扇区，避免占位角；图例仍用 displayedStatuses 展示全部状态。
        data: chartItems.map((item) => ({
          name: item.labelDisplay,
          value: item.count,
          itemStyle: { color: item.color },
        })),
      },
    ],
  };
});
</script>

<template>
  <div class="project-status-chart">
    <h3 class="font-md">
      {{ t("executiveDashboard.projectOverview.statusTitle") }}
    </h3>
    <div class="psc-body">
      <DmCharts
        class="psc-canvas"
        :class="chartCanvasClass"
        :option="chartOption"
        :show-empty="total === 0"
      />
      <div v-if="items.length" class="psc-legend">
        <div
          v-for="item in displayedStatuses"
          :key="item.key"
          class="psc-status-row"
        >
          <i :style="{ background: item.color }" />
          <span>{{ item.labelDisplay }}</span>
          <b>{{ item.countDisplay }}</b>
          <em>{{ item.percentDisplay }}</em>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
.project-status-chart {
  min-width: 0;
}

.project-status-chart h3 {
  margin: 0;
  color: var(--dm-text);
}

.psc-body {
  display: flex;
  align-items: center;
  justify-content: space-around;
  height: 220px;
  margin-top: 12px;
  min-width: 0;
}

.psc-canvas {
  width: 180px;
  height: 180px;
  flex-shrink: 0;
}

.psc-canvas--fill {
  width: 100%;
  height: 100%;
}

.psc-legend {
  min-width: 0;
}

.psc-status-row {
  display: grid;
  grid-template-columns: 12px 100px 30px 55px;
  gap: 8px;
  align-items: center;
  margin: 10px 0;
  color: var(--dm-text-2);
}

.psc-status-row i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.psc-status-row b,
.psc-status-row em {
  font-style: normal;
  color: var(--dm-text);
}
</style>
