<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";

import DmCharts from "@/components/Charts/index.vue";
import type { ProjectTaskDataStatistics } from "@/api/project-task-statistics";
import type { ProjectTaskRow } from "../../project-task-mock";
import {
  countProjectTaskStates,
  getProjectDataDistribution,
} from "../statistics";
import utils from "@/utils";

const props = defineProps<{
  rows: ProjectTaskRow[];
  data: ProjectTaskDataStatistics;
}>();
const { t } = useI18n();

// 任务状态与列表保持一致，待开始排在首位。
const states = computed(() => {
  const counts = countProjectTaskStates(props.rows);
  const total = props.rows.length;
  return [
    { key: "pending", color: "#6ea1ff", value: counts.pending },
    { key: "running", color: "#1677ff", value: counts.running },
    { key: "completed", color: "#22b983", value: counts.completed },
  ].map((state) => ({
    ...state,
    name: t(`taskManagement.projectTasks.status.${state.key}`),
    percentDisplay: utils.formatPercent(total ? state.value / total : 0, 1),
  }));
});

// 圆心使用主题文字，画布只负责环形扇区和悬停数量，不重复渲染标签。
const chartOption = computed<EChartsOption>(() => ({
  legend: { show: false },
  tooltip: {
    trigger: "item",
    // 与右侧图例使用同一分母，空任务列表不产生无效占比。
    formatter: (params) => {
      const item = Array.isArray(params) ? params[0] : params;
      const value = typeof item.value === "number" ? item.value : 0;
      const total = props.rows.length;
      const percent = utils.formatPercent(total ? value / total : 0, 1);
      return `${item.marker ?? ""}${item.name}: ${value} (${percent})`;
    },
  },
  series: [
    {
      type: "pie",
      // 与项目状态分布共用细圆环比例，保留现有独立的圆心文字。
      radius: ["60%", "80%"],
      center: ["50%", "50%"],
      stillShowZeroSum: false,
      label: { show: false },
      emphasis: { label: { show: false }, scale: false },
      // 零值仍列在图例中，但不绘制虚假的等分扇区。
      data: states.value
        .filter((state) => state.value > 0)
        .map((state) => ({
          name: state.name,
          value: state.value,
          itemStyle: { color: state.color },
        })),
    },
  ],
}));

// 数据分布独立于任务数量，数量显示无分隔符整数，不参与总量或占比计算。
const distribution = computed(() => getProjectDataDistribution(props.data));
// 数据阶段独立于任务状态，采用数据总览的蓝绿主色与浅灰蓝轨道。
const dataColors = {
  pending: "#d9e2ef",
  annotation: "#1677ff",
  review: "#7b4ad8",
  rework: "#f5bd4f",
  completed: "#22b983",
};
const dataSegments = computed(() =>
  distribution.value.segments.map((segment) => {
    const name = t(`taskManagement.projectTasks.statistics.${segment.key}`);
    const valueDisplay = utils.formatDecimal(segment.value, 0);
    return {
      ...segment,
      name,
      color: dataColors[segment.key],
      valueDisplay,
      description: t("taskManagement.projectTasks.statistics.dataSegment", {
        name,
        value: valueDisplay,
        percent: utils.formatPercent(segment.percent, 1),
      }),
    };
  }),
);

// 单条横向 100% 堆叠图隐藏坐标轴，复用公共图表的尺寸监听与悬停提示。
const dataChartOption = computed<EChartsOption>(() => ({
  grid: { left: 0, right: 0, top: 0, bottom: 0, containLabel: false },
  legend: { show: false },
  xAxis: { type: "value", min: 0, max: 100, show: false },
  yAxis: { type: "category", data: [""], show: false },
  tooltip: { trigger: "item", formatter: "{a}" },
  series: dataSegments.value.map((segment) => ({
    name: segment.description,
    type: "bar",
    stack: "data",
    barWidth: 16,
    data: [segment.percent * 100],
    itemStyle: { color: segment.color },
    label: { show: false },
  })),
}));
</script>

<template>
  <section
    class="project-task-statistics pts-task-section"
    aria-labelledby="project-task-statistics-title"
  >
    <h2 id="project-task-statistics-title" class="pts-title font-xl">
      {{ t("taskManagement.projectTasks.statistics.tasksTitle") }}
    </h2>
    <div class="pts-distribution items-center">
      <div
        class="pts-donut"
        role="img"
        :aria-label="
          t('taskManagement.projectTasks.statistics.totalLabel', {
            total: rows.length,
          })
        "
      >
        <DmCharts :option="chartOption" aria-hidden="true" />
        <div class="pts-center" aria-hidden="true">
          <strong class="font-xxxl">{{ rows.length }}</strong>
          <span class="font-xs">{{
            t("taskManagement.projectTasks.statistics.total")
          }}</span>
        </div>
      </div>
      <ul class="pts-legend">
        <li
          v-for="state in states"
          :key="state.key"
          class="pts-status-row font-base"
          :aria-label="`${state.name}: ${state.value}`"
        >
          <i :style="{ backgroundColor: state.color }" aria-hidden="true" />
          <span>{{ state.name }}</span>
          <b>{{ state.value }}</b>
          <em>{{ state.percentDisplay }}</em>
        </li>
      </ul>
    </div>
  </section>
  <section
    class="pts-data-section"
    aria-labelledby="project-data-statistics-title"
  >
    <h2 id="project-data-statistics-title" class="pts-title font-xl">
      {{ t("taskManagement.projectTasks.statistics.dataTotal") }}
    </h2>
    <strong class="pts-data-total font-xxxl">{{
      utils.formatDecimal(distribution.total, 0)
    }}</strong>
    <div class="pts-data-breakdown">
      <dl class="pts-data-legend">
        <div
          v-for="segment in dataSegments"
          :key="segment.key"
          class="pts-data-item"
          :data-project-statistic="segment.key"
          :title="segment.description"
        >
          <dt class="items-center gap-6 font-base">
            <i
              :style="{ backgroundColor: segment.color }"
              aria-hidden="true"
            />{{ segment.name }}
          </dt>
          <dd class="font-statistic">{{ segment.valueDisplay }}</dd>
        </div>
      </dl>
      <div
        class="pts-data-bar"
        role="img"
        :aria-label="
          t('taskManagement.projectTasks.statistics.dataDistribution')
        "
      >
        <DmCharts :option="dataChartOption" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.pts-task-section,
.pts-data-section {
  min-width: 0;
  height: 260px;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.pts-task-section {
  position: relative;
  width: 400px;
  max-width: 100%;
}
.pts-title {
  margin: 0 0 16px;
  color: var(--dm-text);
  font-weight: 600;
}
.pts-distribution {
  position: absolute;
  left: 20px;
  right: 20px;
  bottom: 16px;
  gap: 12px;
}
.pts-donut {
  position: relative;
  width: 190px;
  height: 190px;
  flex: 0 0 190px;
}
.pts-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.pts-center strong {
  color: var(--dm-text);
  font-weight: 600;
  line-height: 40px;
}
.pts-center span {
  color: var(--dm-text-3);
}
.pts-legend {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--dm-text);
}
.pts-status-row {
  display: grid;
  grid-template-columns: 8px minmax(42px, 1fr) minmax(16px, max-content) 46px;
  gap: 4px;
  align-items: center;
  color: var(--dm-text-2);
  white-space: nowrap;
}
.pts-legend i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.pts-status-row b,
.pts-status-row em {
  color: var(--dm-text);
  font-style: normal;
}
.pts-status-row em {
  font-weight: 400;
  text-align: right;
}
.pts-data-section .pts-title {
  margin-bottom: 8px;
}
.pts-data-total {
  display: block;
  color: var(--dm-text);
  font-weight: 700;
  line-height: 32px;
}
.pts-data-breakdown {
  margin-top: 56px;
  overflow-x: auto;
}
.pts-data-legend {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  min-width: 315px;
  gap: 8px;
  padding: 0;
  margin: 0;
}
.pts-data-item {
  display: flex;
  flex-direction: column-reverse;
  gap: 8px;
  min-width: 0;
}
.pts-data-item dd {
  margin: 0;
  color: var(--dm-text);
  font-weight: 400;
  line-height: 28px;
}
.pts-data-item dt {
  color: var(--dm-text-2);
  white-space: nowrap;
}
.pts-data-item i {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 50%;
}
.pts-data-bar {
  min-width: 315px;
  height: 16px;
  margin: 12px 0;
  border-radius: 3px;
  overflow: hidden;
  background: #d9e2ef;
}
@media (max-width: 480px) {
  .pts-distribution {
    gap: 8px;
    bottom: 44px;
  }
  .pts-donut {
    width: 136px;
    min-width: 0;
    height: auto;
    aspect-ratio: 1;
    flex: 1 1 136px;
  }
  .pts-legend {
    flex: 1 0 124px;
  }
  .pts-center span {
    position: absolute;
    top: 100%;
    line-height: 18px;
  }
}
</style>
