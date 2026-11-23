<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type {
  ProjectOverviewPeriod,
  QualitySamplePoint,
} from "@/api/project-overview";
import WorkSampleChart, {
  type WorkSampleMetric,
} from "@/views/project-overview/components/WorkSampleChart.vue";

type MetricKey = Exclude<keyof QualitySamplePoint, "date">;

/** 系列顺序与设计稿图例一致。自动通过为 0 时仍保留图例。 */
const SERIES: { key: MetricKey; color: string }[] = [
  { key: "submitted", color: "#1677ff" },
  { key: "passed", color: "#52c41a" },
  { key: "rechecked", color: "#fadb14" },
  { key: "rejected", color: "#ff4d4f" },
  { key: "autoPassed", color: "#8c8c8c" },
];

const props = defineProps<{
  points: QualitySamplePoint[];
  period: ProjectOverviewPeriod;
}>();
const { t } = useI18n();

/** 汇总取各日之和，零值序列也计入，避免自动通过从卡片消失。 */
const metrics = computed<WorkSampleMetric[]>(() =>
  SERIES.map((series) => ({
    key: series.key,
    color: series.color,
    label: t(`projectOverview.work.quality.${series.key}`),
    hint: t(`projectOverview.work.quality.hints.${series.key}`),
    total: props.points.reduce((sum, point) => sum + point[series.key], 0),
    values: props.points.map((point) => point[series.key]),
  })),
);

/** 横轴直接使用数据中的月-日，不在图表里补日期。 */
const dates = computed(() => props.points.map((point) => point.date));

/** 根据周期内日期的疏密调整柱宽。 */
const barWidth = computed(
  () => ({ today: 20, "7d": 10, "30d": 3 })[props.period],
);
</script>

<template>
  <WorkSampleChart
    :title="t('projectOverview.work.quality.title')"
    :dates="dates"
    :period="period"
    :metrics="metrics"
    :bar-width="barWidth"
  />
</template>
