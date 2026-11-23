<script setup lang="ts">
import StatisticValue from "@/components/StatisticValue.vue";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";

import DmCharts from "@/components/Charts/index.vue";
import { vDrawBar } from "@/components/Charts/drawBar";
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
// 总数与完成进度共用原始合计，避免展示汇总影响统计口径。
const totalDisplay = computed(() =>
  utils.formatDecimal(distribution.value.total, 0),
);
// 返修并入标注中，仅作展示汇总，不修改原始阶段数据。
const dataStages = computed(() => [
  { key: "pending", value: props.data.pending, color: "#bfbfbf" },
  {
    key: "annotation",
    value: props.data.annotation + props.data.rework,
    color: "#1677ff",
  },
  { key: "review", value: props.data.review, color: "#722ed1" },
]);
// 四项状态覆盖全部数据，不再单独展示汇总性质的未完成指标。
const dataLegend = computed(() => {
  return [
    { key: "completed", value: props.data.completed, color: "#22b983" },
    ...dataStages.value,
  ].map((item) => ({
    key: item.key,
    color: item.color,
    // 空总量保留图例，色段宽度为零，不绘制虚假的均分状态。
    width: `${distribution.value.total > 0 ? (item.value / distribution.value.total) * 100 : 0}%`,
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
// 完成百分比与总量分组展示；空总量保持零占比。
const completionPercentDisplay = computed(() =>
  utils.formatPercent(
    distribution.value.total > 0
      ? props.data.completed / distribution.value.total
      : 0,
    1,
  ),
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
        <DmCharts :option="chartOption" animate-on-view aria-hidden="true" />
        <div class="pts-center" aria-hidden="true">
          <strong><StatisticValue :value="rows.length" /></strong>
          <span class="statistic-card-title font-xs">{{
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
      {{ t("taskManagement.projectTasks.statistics.dataTitle") }}
    </h2>
    <div class="pts-data-summary">
      <div>
        <h3 class="pts-data-summary-label font-md">
          {{ t("taskManagement.projectTasks.statistics.dataTotal") }}
        </h3>
        <p class="pts-data-total font-xxxl">{{ totalDisplay }}</p>
      </div>
      <div class="pts-data-progress">
        <h3 class="pts-data-summary-label font-md">
          {{ t("taskManagement.projectTasks.statistics.percentage") }}
        </h3>
        <p
          class="pts-data-completion pts-data-total font-xxxl"
          :aria-label="t('taskManagement.projectTasks.statistics.progress')"
        >
          {{ completionPercentDisplay }}
        </p>
      </div>
    </div>
    <div class="pts-data-visualization">
      <dl class="pts-data-legend font-base">
        <div
          v-for="segment in dataLegend"
          :key="segment.key"
          class="pts-data-item"
          :data-project-statistic="segment.key"
          :title="segment.description"
        >
          <dt>
            <i
              class="pts-data-swatch"
              :style="{ backgroundColor: segment.color }"
              aria-hidden="true"
            />
            {{ segment.name }}
          </dt>
          <dd class="font-xl font-bold">{{ segment.valueDisplay }}</dd>
        </div>
      </dl>
      <div
        class="pts-data-bar"
        role="img"
        :aria-label="
          t('taskManagement.projectTasks.statistics.dataDistribution')
        "
      >
        <div v-draw-bar class="chart-draw-bar">
          <a-tooltip
            v-for="segment in dataLegend"
            :key="segment.key"
            :title="segment.description"
          >
            <span
              class="pts-data-bar-segment"
              :style="{ width: segment.width, backgroundColor: segment.color }"
              :aria-label="segment.description"
            />
          </a-tooltip>
        </div>
      </div>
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
  /* 窄屏图例换行时允许卡片增高，避免标题挤占图表及底部留白。 */
  height: auto;
  min-height: 300px;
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
.pts-center > span {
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
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px 32px;
  padding: 0;
  margin: 0 0 16px;
}
.pts-data-summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  margin-top: 16px;
}
/* 图表汇总使用独立字号与字重，避免指标卡公共组件覆盖强调层级。 */
.pts-data-summary-label {
  margin: 0;
  color: var(--dm-text);
  font-weight: 400;
}
.pts-data-total {
  margin: 8px 0 0;
  color: var(--dm-text);
  font-weight: 700;
  line-height: 40px;
}
.pts-data-progress {
  text-align: right;
}
.pts-data-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}
.pts-data-item dd {
  margin: 0;
  color: var(--dm-text);
  line-height: 28px;
}
.pts-data-item dt {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--dm-text-2);
  white-space: nowrap;
  line-height: 24px;
}
.pts-data-visualization {
  /* 标题下增加汇总行后，图例及条状图仍保留独立留白并整体下移。 */
  margin-top: 48px;
}
.pts-data-swatch {
  width: 10px;
  height: 10px;
  border-radius: 2px;
  flex: 0 0 10px;
}
.pts-data-bar {
  display: flex;
  height: 20px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--dm-fill);
}
.pts-data-bar-segment {
  height: 100%;
  flex-shrink: 0;
}
@container (max-width: 440px) {
  .pts-data-legend {
    gap: 8px 24px;
  }
}
@container (max-width: 350px) {
  .pts-data-legend {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .pts-data-visualization {
    margin-top: 8px;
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
