<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import {
  DownOutlined,
  ThunderboltOutlined,
  UpOutlined,
} from "@ant-design/icons-vue";
import { use } from "echarts/core";
import { LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EChartsOption } from "echarts";
import VChart from "vue-echarts";
import type { ProjectIteration } from "@/api/project";

use([LineChart, GridComponent, TooltipComponent, CanvasRenderer]);
const props = defineProps<{ iterations: ProjectIteration[] }>();
const { t } = useI18n();
const chartRef = ref<InstanceType<typeof VChart>>();
const isCollapsed = ref(false);
const statusLabels: Record<string, string> = {
  COMPLETED: t("projectManagement.detail.modelIteration.status.completed"),
  MANUAL_REVIEWING: t(
    "projectManagement.detail.modelIteration.status.manualReviewing",
  ),
  FULL_PRE_LABELING: t(
    "projectManagement.detail.modelIteration.status.fullPreLabeling",
  ),
  FAILED: t("projectManagement.detail.modelIteration.status.failed"),
};
const rows = computed(() =>
  [...props.iterations].sort((a, b) => a.roundNo - b.roundNo),
);
const latestRow = computed(() => rows.value[rows.value.length - 1]);
const collapseButtonLabel = computed(() =>
  isCollapsed.value
    ? t("projectManagement.detail.modelIteration.expand")
    : t("projectManagement.detail.modelIteration.collapse"),
);
const option = computed<EChartsOption>(() => ({
  grid: { left: 40, right: 16, top: 16, bottom: 28 },
  tooltip: { trigger: "axis", valueFormatter: (value) => `${value}%` },
  xAxis: {
    type: "category",
    data: rows.value.map((item) =>
      t("projectManagement.detail.modelIteration.roundLabel", {
        round: item.roundNo,
      }),
    ),
    boundaryGap: false,
  },
  yAxis: {
    type: "value",
    min: 70,
    max: 80,
    axisLabel: { formatter: "{value}%" },
  },
  series: [
    {
      type: "line",
      data: rows.value.map((item) => item.accuracy),
      symbolSize: 7,
      lineStyle: { color: "#2f66d8", width: 2 },
      itemStyle: { color: "#2f66d8" },
    },
  ],
}));
function handleResize() {
  chartRef.value?.resize();
}
/** 切换模型自迭代详情的展开状态，保留当前轮次标签展示。 */
function handleToggleCollapse() {
  isCollapsed.value = !isCollapsed.value;
}
watch(option, () => chartRef.value?.setOption(option.value, true));
onBeforeUnmount(() => {
  window.removeEventListener("resize", handleResize);
  chartRef.value?.dispose();
});
</script>
<template>
  <section class="model-iteration-panel">
    <header class="mip-header">
      <div class="mip-title-group">
        <ThunderboltOutlined class="mip-icon" />
        <strong>{{
          t("projectManagement.detail.modelIteration.title")
        }}</strong>
        <span class="mip-subtitle">{{
          t("projectManagement.detail.modelIteration.subtitle")
        }}</span>
      </div>
      <div class="mip-actions">
        <a-tag color="blue">{{
          latestRow
            ? (statusLabels[latestRow.status] ?? latestRow.status)
            : t("projectManagement.detail.modelIteration.empty")
        }}</a-tag>
        <a-tooltip :title="collapseButtonLabel">
          <a-button
            class="mip-collapse-button"
            size="small"
            :aria-label="collapseButtonLabel"
            @click="handleToggleCollapse"
          >
            <template #icon>
              <DownOutlined v-if="isCollapsed" />
              <UpOutlined v-else />
            </template>
          </a-button>
        </a-tooltip>
      </div>
    </header>
    <div v-show="!isCollapsed" class="mip-content">
      <div class="mip-table">
        <div v-if="rows.length" class="mip-row mip-head">
          <span>{{
            t("projectManagement.detail.modelIteration.table.round")
          }}</span
          ><span>{{
            t("projectManagement.detail.modelIteration.table.status")
          }}</span
          ><span>{{
            t("projectManagement.detail.modelIteration.table.accuracy")
          }}</span
          ><span>{{
            t("projectManagement.detail.modelIteration.table.delta")
          }}</span>
        </div>
        <div v-for="row in rows" :key="row.iterationId" class="mip-row">
          <strong>{{
            t("projectManagement.detail.modelIteration.roundLabel", {
              round: row.roundNo,
            })
          }}</strong
          ><span>{{ statusLabels[row.status] ?? row.status }}</span
          ><span>{{ row.accuracy }}%</span
          ><span>{{
            row.accuracyDelta == null ? "-" : `+${row.accuracyDelta}%`
          }}</span>
        </div>
        <a-empty
          v-if="!rows.length"
          class="mip-empty font-base"
          :description="t('components.table.empty')"
        />
      </div>
      <div class="mip-chart">
        <div class="mip-chart-title">
          {{ t("projectManagement.detail.modelIteration.chartTitle") }}
          <span>{{ t("projectManagement.detail.modelIteration.unit") }}</span>
        </div>
        <VChart
          ref="chartRef"
          class="mip-chart-canvas"
          :option="option"
          autoresize
          @resize="handleResize"
        />
      </div>
    </div>
  </section>
</template>
<style scoped>
.model-iteration-panel {
  margin-top: 20px;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 12px;
  background: var(--dm-bg-container);
}
.mip-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  background: #eaf1ff;
  color: var(--dm-text);
}
.mip-title-group,
.mip-actions {
  display: flex;
  align-items: center;
}
.mip-icon {
  margin-right: 10px;
  color: #2f63d9;
  font-size: 20px;
}
.mip-title-group {
  min-width: 0;
  white-space: nowrap;
}
.mip-actions {
  gap: 8px;
  margin-left: 16px;
}
.mip-collapse-button :deep(.anticon) {
  font-size: 10px;
}
.mip-subtitle {
  margin-left: 10px;
  color: var(--dm-text-2);
  font-size: 12px;
}
.mip-content {
  display: grid;
  grid-template-columns: 2fr 1.15fr;
  gap: 14px;
  padding: 12px 20px 10px;
}
.mip-table {
  display: flex;
  min-height: 210px;
  flex-direction: column;
}
.mip-row {
  display: grid;
  grid-template-columns: 1.2fr 1fr 1fr 1fr;
  min-height: 44px;
  align-items: center;
  border-bottom: 1px solid var(--dm-border-2);
  color: var(--dm-text-2);
  font-size: 13px;
}
.mip-row strong {
  color: var(--dm-text);
}
.mip-head {
  color: var(--dm-text-2);
  font-size: 12px;
}
.mip-empty {
  display: flex;
  flex: 1;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  margin: 0;
}
.mip-empty :deep(.ant-empty-description) {
  color: var(--dm-text-2);
}
.mip-chart {
  min-width: 0;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  padding: 10px;
}
.mip-chart-title {
  color: var(--dm-text-2);
  font-size: 12px;
}
.mip-chart-title span {
  float: right;
}
.mip-chart-canvas {
  height: 210px;
  width: 100%;
}
@media (width <= 768px) {
  .mip-content {
    grid-template-columns: 1fr;
  }
}
</style>
