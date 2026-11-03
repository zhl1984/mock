<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type {
  AnnotationSamplePoint,
  ProjectOverviewPeriod,
} from "@/api/project-overview";
import WorkSampleChart, {
  type WorkSampleMetric,
} from "@/views/project-overview/components/WorkSampleChart.vue";

type MetricKey = Exclude<keyof AnnotationSamplePoint, "date">;

/** 系列顺序与设计稿图例一致，颜色只服务标注样本。 */
const SERIES: { key: MetricKey; color: string }[] = [
  { key: "submitted", color: "#2ec4b6" },
  { key: "rework", color: "#1677ff" },
  { key: "annotating", color: "#69b1ff" },
];

const props = defineProps<{
  points: AnnotationSamplePoint[];
  period: ProjectOverviewPeriod;
}>();
const { t } = useI18n();

/** 汇总取各日之和，保证卡片数字和柱状图使用同一份数量。 */
const metrics = computed<WorkSampleMetric[]>(() =>
  SERIES.map((series) => ({
    key: series.key,
    color: series.color,
    label: t(`projectOverview.work.annotation.${series.key}`),
    hint: t(`projectOverview.work.annotation.hints.${series.key}`),
    total: props.points.reduce((sum, point) => sum + point[series.key], 0),
    values: props.points.map((point) => point[series.key]),
  })),
);

/** 横轴直接使用数据中的月-日，不在图表里补日期。 */
const dates = computed(() => props.points.map((point) => point.date));

/** 近 30 天日期密，柱宽收成 3px；当天和近 7 天保持 12px。 */
const barWidth = computed(() => (props.period === "30d" ? 3 : 12));
</script>

<template>
  <WorkSampleChart
    :title="t('projectOverview.work.annotation.title')"
    :dates="dates"
    :metrics="metrics"
    :bar-width="barWidth"
  />
</template>
