<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type {
  EChartsOption,
  TooltipComponentFormatterCallbackParams,
} from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import { getProjectDailyProductionMock } from "@/api/project-task-statistics";

const props = defineProps<{ projectCode: string }>();
const { t } = useI18n();
const chartRef = ref<InstanceType<typeof DmCharts> | null>(null);
// 项目编号变化时刷新30天序列，并由新配置恢复最近七天窗口。
const production = computed(() =>
  getProjectDailyProductionMock(props.projectCode),
);
const seriesName = computed(() =>
  t("taskManagement.projectTasks.production.title"),
);

/** 分类轴仅显示月日，完整日期保留在悬停提示中。 */
function formatAxisDate(date: string): string {
  return date.slice(5);
}

/** 横向或纵向滚轮每次只移动一天，窗口始终对齐完整日期。 */
function handleWheel(event: WheelEvent): void {
  // 保留浏览器 Ctrl+滚轮缩放；空图不拦截页面滚动。
  if (event.ctrlKey || !production.value.length) return;
  const instance = chartRef.value?.getInstance();
  if (!instance || production.value.length <= 7) return;
  const zooms = instance.getOption().dataZoom as Array<{ startValue?: number }>;
  const currentStart = zooms[0]?.startValue;
  if (typeof currentStart !== "number") return;
  const delta =
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : event.deltaY;
  if (!delta) return;
  event.preventDefault();
  // 仅取方向，不随滚动幅度跨多天；最早与最新窗口均限制为七天。
  const start = Math.max(
    0,
    Math.min(
      production.value.length - 7,
      Math.round(currentStart) + Math.sign(delta),
    ),
  );
  instance.dispatchAction({
    type: "dataZoom",
    dataZoomIndex: 0,
    startValue: start,
    endValue: start + 6,
  });
}

/** 沿用生产效率提示布局，完整日期单列、系列与数量左右排列。 */
function formatProductionTooltip(
  params: TooltipComponentFormatterCallbackParams,
): string {
  const item = Array.isArray(params) ? params[0] : params;
  // 更新过程无数据时不显示旧日期或虚假的零产量。
  if (!item) return "";
  const row = production.value[item.dataIndex];
  if (!row) return "";
  return `<div style="min-width:190px;"><div style="margin-bottom:4px;color:#667085;">${row.date}</div><div style="display:flex;justify-content:space-between;gap:24px;line-height:24px;">${item.marker ?? ""}${seriesName.value}<strong>${row.samples}</strong></div></div>`;
}

// 与生产效率曲线共用线型、填充、坐标轴、图例及网格留白。
const option = computed<EChartsOption>(() => ({
  // 公共图表默认无动画，此处单独启用生产效率相同的动画。
  animation: true,
  animationDuration: 600,
  // 整天切换不插入中间动画，防止出现半天窗口或日期短暂消失。
  animationDurationUpdate: 0,
  animationEasing: "cubicOut",
  animationEasingUpdate: "cubicOut",
  color: ["#1677ff"],
  legend: {
    // 唯一系列为日生产量，保留生产效率相同的规则提示。
    top: 0,
    right: 0,
    icon: "roundRect",
    formatter: "{name} {rule|ⓘ}",
    textStyle: {
      rich: { rule: { color: "#98a2b3", padding: [0, 0, 0, 2] } },
    },
    tooltip: {
      show: true,
      formatter: t("taskManagement.projectTasks.production.rule"),
    },
  },
  tooltip: {
    // 提示白底灰边，与生产效率曲线一致，并限制在画布内。
    trigger: "axis",
    confine: true,
    backgroundColor: "#fff",
    borderColor: "#d0d5dd",
    borderWidth: 1,
    padding: [10, 12],
    textStyle: { color: "#667085", fontSize: 14 },
    formatter: formatProductionTooltip,
  },
  grid: { top: 42, left: 12, right: 12, bottom: 10, containLabel: true },
  // 窗口锁定七天，滚轮和拖动仅平移，不改变曲线样式或增加可见滚动条。
  dataZoom: [
    {
      type: "inside",
      xAxisIndex: 0,
      startValue: Math.max(0, production.value.length - 7),
      endValue: Math.max(0, production.value.length - 1),
      rangeMode: ["value", "value"],
      minValueSpan: 6,
      maxValueSpan: 6,
      // 分类轴按完整日期筛选，拖动时同样不会停在半天位置。
      filterMode: "filter",
      zoomLock: false,
      zoomOnMouseWheel: false,
      moveOnMouseWheel: false,
      moveOnMouseMove: true,
      throttle: 0,
    },
  ],
  // 七个日期始终显示；两端向内对齐，避免窄画布裁切日期。
  xAxis: {
    type: "category",
    data: production.value.map((row) => row.date),
    boundaryGap: false,
    axisLine: { show: true },
    splitLine: { show: false },
    axisLabel: {
      show: true,
      interval: 0,
      formatter: formatAxisDate,
      hideOverlap: false,
      showMinLabel: true,
      showMaxLabel: true,
      alignMinLabel: "left",
      alignMaxLabel: "right",
    },
  },
  // 样本数量是非负整数，自动缩放纵轴时不出现小数刻度。
  yAxis: { type: "value", min: 0, minInterval: 1 },
  series: [
    {
      name: seriesName.value,
      type: "line",
      smooth: true,
      data: production.value.map((row) => row.samples),
      symbol: "circle",
      symbolSize: 5,
      lineStyle: { width: 2, color: "#1677ff" },
      itemStyle: { color: "#1677ff" },
      areaStyle: { color: "#1677ff", opacity: 0.14 },
    },
  ],
}));
</script>

<template>
  <section class="project-daily-production" aria-labelledby="pdp-title">
    <div class="pdp-header items-center">
      <h2 id="pdp-title" class="pdp-title font-md">
        {{ t("taskManagement.projectTasks.production.title") }}
      </h2>
    </div>
    <div class="pdp-canvas" @wheel.capture="handleWheel">
      <DmCharts
        ref="chartRef"
        animate-on-view
        :option="option"
        :show-empty="!production.length"
      />
    </div>
  </section>
</template>

<style scoped>
.project-daily-production {
  display: flex;
  flex-direction: column;
  min-width: 0;
  height: 300px;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.pdp-header {
  flex: 0 0 24px;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 18px;
}
.pdp-title {
  margin: 0;
  color: var(--dm-text);
  font-weight: 600;
}
.pdp-canvas {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
</style>
