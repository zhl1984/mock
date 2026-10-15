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
const { t, n } = useI18n();

// 任务状态与列表保持一致，待开始排在首位。
const states = computed(() => {
  const counts = countProjectTaskStates(props.rows);
  return [
    { key: "pending", color: "#98a2b3", value: counts.pending },
    { key: "running", color: "#2f63d9", value: counts.running },
    { key: "completed", color: "#22c55e", value: counts.completed },
  ].map((state) => ({
    ...state,
    name: t(`taskManagement.projectTasks.status.${state.key}`),
  }));
});

// 圆心使用主题文字，画布只负责环形扇区和悬停数量，不重复渲染标签。
const chartOption = computed<EChartsOption>(() => ({
  legend: { show: false },
  tooltip: { trigger: "item", formatter: "{b}: {c}" },
  series: [
    {
      type: "pie",
      radius: ["62%", "98%"],
      center: ["50%", "50%"],
      label: { show: false },
      emphasis: { label: { show: false }, scale: false },
      data: states.value.map((state) => ({
        name: state.name,
        value: state.value,
        itemStyle: { color: state.color },
      })),
    },
  ],
}));

// 数据分布独立于任务数量，数量显示无分隔符整数，不参与总量或占比计算。
const distribution = computed(() => getProjectDataDistribution(props.data));
// 数据阶段独立于任务状态，保留参考原型配色并新增灰色待开始。
const dataColors = {
  pending: "#98a2b3",
  annotation: "#2f63d9",
  review: "#7b4ad8",
  rework: "#d66a21",
  completed: "#22c55e",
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
    barWidth: 10,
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
    <div class="pts-distribution items-center gap-20">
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
          <strong class="font-xxxl">{{ n(rows.length) }}</strong>
          <span class="font-xs">{{
            t("taskManagement.projectTasks.statistics.total")
          }}</span>
        </div>
      </div>
      <ul class="pts-legend">
        <li
          v-for="state in states"
          :key="state.key"
          class="items-center gap-8 font-base"
          :aria-label="`${state.name}: ${state.value}`"
        >
          <i :style="{ backgroundColor: state.color }" aria-hidden="true" />
          <span>{{ state.name }}</span>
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
    <dl class="pts-data-legend">
      <div
        v-for="segment in dataSegments"
        :key="segment.key"
        class="pts-data-item"
        :data-project-statistic="segment.key"
        :title="segment.description"
      >
        <dt class="items-center gap-6 font-base">
          <i :style="{ backgroundColor: segment.color }" aria-hidden="true" />{{
            segment.name
          }}
        </dt>
        <dd class="font-statistic">{{ segment.valueDisplay }}</dd>
      </div>
    </dl>
    <div
      class="pts-data-bar"
      role="img"
      :aria-label="t('taskManagement.projectTasks.statistics.dataDistribution')"
    >
      <DmCharts :option="dataChartOption" />
    </div>
  </section>
</template>

<style scoped>
.pts-task-section,
.pts-data-section {
  min-width: 0;
  height: 240px;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.pts-task-section {
  position: relative;
  width: 350px;
  max-width: 100%;
}
.pts-title {
  margin: 0 0 16px;
  color: var(--dm-text);
  font-weight: 600;
}
.pts-distribution {
  position: absolute;
  left: 36px;
  bottom: 24px;
}
.pts-donut {
  position: relative;
  width: 164px;
  height: 164px;
  flex: 0 0 164px;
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
  font-weight: 400;
  line-height: 40px;
}
.pts-center span {
  color: var(--dm-text);
}
.pts-legend {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--dm-text);
}
.pts-legend li {
  white-space: nowrap;
}
.pts-legend i {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
  border-radius: 50%;
}
.pts-data-total {
  display: block;
  color: var(--dm-text);
  font-weight: 400;
  line-height: 32px;
}
.pts-data-legend {
  display: grid;
  grid-template-columns: repeat(5, minmax(72px, 1fr));
  overflow-x: auto;
  padding-bottom: 4px;
  gap: 12px;
  margin: 32px 0 14px;
}
.pts-data-item {
  min-width: 0;
}
.pts-data-item dd {
  margin: 0;
  color: var(--dm-text);
  line-height: 28px;
}
.pts-data-item dt {
  color: var(--dm-text);
  white-space: nowrap;
}
.pts-data-item i {
  width: 7px;
  height: 7px;
  flex: 0 0 7px;
}
.pts-data-bar {
  height: 10px;
  border-radius: 3px;
  overflow: hidden;
  background: var(--dm-border-2);
}
@media (max-width: 480px) {
  .pts-distribution {
    left: 20px;
    gap: 12px;
  }
  .pts-donut {
    width: 140px;
    height: 140px;
    flex-basis: 140px;
  }
  .pts-data-section .pts-title {
    margin-bottom: 8px;
  }
  .pts-data-legend {
    grid-template-columns: repeat(5, 74px);
    gap: 12px;
    margin: 8px 0 10px;
  }
}
</style>
