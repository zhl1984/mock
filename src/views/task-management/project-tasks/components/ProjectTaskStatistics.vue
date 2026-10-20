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
    { key: "pending", color: "#bfbfbf", value: counts.pending },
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
// 标题总数与进度条分母共用原始合计，避免重复累加未完成明细。
const totalDisplay = computed(() =>
  utils.formatDecimal(distribution.value.total, 0),
);
// 返修并入标注中，仅作展示汇总；未完成为三个阶段之和，不重复加入总量。
const dataStages = computed(() => [
  { key: "pending", value: props.data.pending },
  { key: "annotation", value: props.data.annotation + props.data.rework },
  { key: "review", value: props.data.review },
]);
// 进度条保持已完成/未完成两段，不因增加明细而拆分颜色。
const dataSegments = computed(() => {
  const total = distribution.value.total;
  return [
    { key: "completed", value: props.data.completed, color: "#1677ff" },
    {
      key: "incomplete",
      value: dataStages.value.reduce((sum, stage) => sum + stage.value, 0),
      color: "#bfbfbf",
    },
  ].map((segment) => {
    const name = t(`taskManagement.projectTasks.statistics.${segment.key}`);
    const valueDisplay = utils.formatDecimal(segment.value, 0);
    // 空总量的两侧占比均为零，轨道保持空白，不绘制虚假的均分色段。
    const ratio = total > 0 ? segment.value / total : 0;
    const percentDisplay = utils.formatPercent(ratio, 1);
    return {
      ...segment,
      name,
      valueDisplay,
      percentDisplay,
      width: `${ratio * 100}%`,
      description: t("taskManagement.projectTasks.statistics.dataSegment", {
        name,
        value: valueDisplay,
        percent: percentDisplay,
      }),
    };
  });
});
// 五项图例与两段进度分别渲染，明细名称和数量均使用普通主题文字。
const dataLegend = computed(() => {
  return [
    { key: "completed", value: props.data.completed },
    ...dataStages.value,
    {
      key: "incomplete",
      value: dataStages.value.reduce((sum, stage) => sum + stage.value, 0),
    },
  ].map((item) => ({
    key: item.key,
    name: t(`taskManagement.projectTasks.statistics.${item.key}`),
    valueDisplay: utils.formatDecimal(item.value, 0),
    description: t("taskManagement.projectTasks.statistics.dataSegment", {
      name: t(`taskManagement.projectTasks.statistics.${item.key}`),
      value: utils.formatDecimal(item.value, 0),
      percent: utils.formatPercent(
        distribution.value.total > 0
          ? item.value / distribution.value.total
          : 0,
        1,
      ),
    }),
  }));
});
// 进度条上方统一显示完整整数，保留原始合计用于比例计算。
const progressDisplay = computed(
  () =>
    `${utils.formatDecimal(props.data.completed, 0)} / ${utils.formatDecimal(distribution.value.total, 0)}`,
);
const completionPercent = computed(() =>
  distribution.value.total > 0
    ? (props.data.completed / distribution.value.total) * 100
    : 0,
);
</script>

<template>
  <section
    class="project-task-statistics pts-task-section"
    aria-labelledby="project-task-statistics-title"
  >
    <h2 id="project-task-statistics-title" class="pts-title font-md">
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
          <strong class="font-xxl">{{ rows.length }}</strong>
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
    <h2 id="project-data-statistics-title" class="pts-title font-md">
      {{ t("taskManagement.projectTasks.statistics.dataTotal") }}
    </h2>
    <p class="pts-data-total font-xxxl">{{ totalDisplay }}</p>
    <dl class="pts-data-legend">
      <div
        v-for="segment in dataLegend"
        :key="segment.key"
        class="pts-data-item"
        :data-project-statistic="segment.key"
        :title="segment.description"
      >
        <dt class="font-xs">{{ segment.name }}</dt>
        <dd class="font-xxl">{{ segment.valueDisplay }}</dd>
      </div>
    </dl>
    <div class="pts-data-progress-label font-xs flex-between">
      <span>{{ t("taskManagement.projectTasks.statistics.progress") }}</span>
      <span>{{ progressDisplay }}</span>
    </div>
    <div
      class="pts-data-bar"
      role="progressbar"
      :aria-label="t('taskManagement.projectTasks.statistics.progress')"
      :aria-valuenow="completionPercent"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuetext="progressDisplay"
    >
      <i
        v-for="segment in dataSegments"
        :key="segment.key"
        :style="{ width: segment.width, backgroundColor: segment.color }"
        :title="segment.description"
        aria-hidden="true"
      />
    </div>
    <div class="pts-data-percentages font-xs flex-between">
      <span
        v-for="segment in dataSegments"
        :key="segment.key"
        :title="segment.description"
        >{{ segment.percentDisplay }}</span
      >
    </div>
  </section>
</template>

<style scoped>
.pts-task-section,
.pts-data-section {
  min-width: 0;
  height: 300px;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.pts-data-section {
  container-type: inline-size;
}
.pts-task-section {
  container-type: inline-size;
  position: relative;
  width: 100%;
  max-width: 100%;
}
.pts-title {
  margin: 0;
  color: var(--dm-text);
  font-weight: 600;
}
.pts-distribution {
  height: 220px;
  margin-top: 12px;
  justify-content: space-around;
}
.pts-donut {
  position: relative;
  width: 180px;
  height: 180px;
  flex: 0 0 180px;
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
  line-height: 32px;
}
.pts-center span {
  color: var(--dm-text-3);
  line-height: 20px;
}
.pts-legend {
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--dm-text);
}
.pts-status-row {
  display: grid;
  grid-template-columns: 12px 100px 30px 55px;
  gap: 8px;
  align-items: center;
  margin: 10px 0;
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
}
.pts-data-legend {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 0;
  margin: 22px 0 28px;
  /* 仅移动状态明细，保留总数与下方进度区域的布局位置。 */
  transform: translateY(6px);
}
.pts-data-total {
  margin: 8px 0 0;
  color: var(--dm-text);
  font-weight: 700;
  line-height: 40px;
}
.pts-data-item {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.pts-data-item dd {
  margin: 0;
  color: var(--dm-text);
  font-weight: 700;
  line-height: 29px;
}
.pts-data-item dt {
  color: var(--dm-text-2);
  white-space: nowrap;
  line-height: 18px;
}
.pts-data-progress-label,
.pts-data-percentages {
  color: var(--dm-text-2);
  line-height: 18px;
}
.pts-data-bar {
  display: flex;
  height: 16px;
  margin: 12px 0;
  border-radius: 3px;
  overflow: hidden;
  background: #d9e2ef;
}
.pts-data-bar i {
  display: block;
}
@container (max-width: 350px) {
  .pts-data-legend {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    margin-top: 24px;
    margin-bottom: 20px;
  }
  .pts-data-item {
    gap: 4px;
  }
}
@container (max-width: 440px) {
  .pts-distribution {
    gap: 8px;
  }
  .pts-legend {
    flex: 0 0 124px;
  }
  .pts-status-row {
    grid-template-columns: 8px 42px 16px 46px;
    gap: 4px;
  }
}
@container (max-width: 311px) {
  .pts-distribution {
    flex-direction: column;
    justify-content: center;
    gap: 0;
  }
  .pts-legend {
    display: flex;
    flex: 0 0 auto;
    justify-content: space-between;
    width: 100%;
  }
  .pts-status-row {
    grid-template-columns: 12px auto;
    gap: 0 2px;
    margin: 0;
    line-height: 20px;
  }
}
</style>
