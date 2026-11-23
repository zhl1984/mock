<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";

import DmCharts from "@/components/Charts/index.vue";
import { formatPercent } from "@/utils/format";

const props = defineProps<{ showStaticData: boolean }>();
const { t } = useI18n();

type StatusKey = "pending" | "running" | "paused" | "completed" | "closed";

type StatusItem = {
  key: StatusKey;
  value: number;
  color: string;
  nameDisplay: string;
  percentDisplay: string;
};

/** 项目状态分布 mock 计数；零值项仍进入图例，环形图只绘制大于 0 的扇区。 */
const statusMock: Record<StatusKey, { value: number; color: string }> = {
  pending: { value: 0, color: "#6ea1ff" },
  running: { value: 1, color: "#1677ff" },
  paused: { value: 0, color: "#f5bd4f" },
  completed: { value: 2, color: "#22b983" },
  closed: { value: 0, color: "#ef6b62" },
};

const statusKeys: StatusKey[] = [
  "pending",
  "running",
  "paused",
  "completed",
  "closed",
];

/** 有权限时展示 mock 合计；无权限走空状态，不把零值当成有效环形图。 */
const total = computed(() =>
  props.showStaticData
    ? statusKeys.reduce((sum, key) => sum + statusMock[key].value, 0)
    : 0,
);

/**
 * 生成图例行：保留全部状态，占比按合计计算。
 * 合计为 0 时统一显示 0.0%，避免除零。
 */
const displayedStatuses = computed<StatusItem[]>(() => {
  const sum = total.value;
  return statusKeys.map((key) => {
    const item = statusMock[key];
    const value = props.showStaticData ? item.value : 0;
    return {
      key,
      value,
      color: item.color,
      nameDisplay: t(`executiveDashboard.projectOverview.status.${key}`),
      percentDisplay: sum ? formatPercent(value / sum, 1) : "0.0%",
    };
  });
});

/** 空状态时铺满卡片，避免 Empty 被限制在 180px 圆环区域内。 */
const chartCanvasClass = computed(() => ({
  "psc-canvas--fill": !props.showStaticData,
}));

/** 组装环形图：扇区按真实占比，中心展示项目总数；ECharts 图例关闭，改由右侧自定义列表呈现。 */
const chartOption = computed<EChartsOption>(() => {
  const sum = total.value;
  const caption = t("executiveDashboard.projectOverview.total");

  return {
    legend: { show: false },
    tooltip: {
      // 展示状态名、数量与占比，补齐仅看图例时不便对照的明细。
      formatter: (params) => {
        const item = Array.isArray(params) ? params[0] : params;
        const raw = item.value;
        const value = typeof raw === "number" ? raw : 0;
        const ratio = sum ? value / sum : 0;
        return `${item.marker ?? ""}${item.name}: ${value} (${formatPercent(ratio, 1)})`;
      },
    },
    series: [
      {
        type: "pie",
        // 圆心总数文案随数据变化；show / position / rich 走公共饼图默认配置。
        label: {
          formatter: `{total|${sum}}\n{caption|${caption}}`,
        },
        // 零值不绘制扇区，避免占位角；图例仍用 displayedStatuses 展示全部状态。
        data: displayedStatuses.value
          .filter((item) => item.value > 0)
          .map((item) => ({
            name: item.nameDisplay,
            value: item.value,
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
        animate-on-view
        class="psc-canvas"
        :class="chartCanvasClass"
        :option="chartOption"
        :show-empty="!showStaticData"
      />
      <div v-if="showStaticData" class="psc-legend">
        <div
          v-for="item in displayedStatuses"
          :key="item.key"
          class="psc-status-row"
        >
          <i :style="{ background: item.color }" />
          <span>{{ item.nameDisplay }}</span>
          <b>{{ item.value }}</b>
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
