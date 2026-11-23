<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type {
  EfficiencyTrendPoint,
  ProjectOverviewPeriod,
} from "@/api/project-overview";
import { resolveProductionDurationAxis } from "@/views/project-overview/efficiency-axis";
import EfficiencyTrendChart, {
  type EfficiencySeries,
} from "@/views/project-overview/components/EfficiencyTrendChart.vue";

type SeriesKey = Exclude<keyof EfficiencyTrendPoint, "date">;

/** 时长与效率使用同一组颜色，便于对照标注和质检。 */
const SERIES: { key: SeriesKey; color: string }[] = [
  { key: "annotation", color: "#1677ff" },
  { key: "quality", color: "#9254de" },
];

const props = defineProps<{
  points: EfficiencyTrendPoint[];
  period: ProjectOverviewPeriod;
}>();
const { t } = useI18n();

/** 序列文案随语言变化，耗时保持接口原值，悬停再加分钟单位。 */
const series = computed<EfficiencySeries[]>(() =>
  SERIES.map((item) => ({
    key: item.key,
    color: item.color,
    label: t(`projectOverview.efficiency.duration.${item.key}`),
    hint: t(`projectOverview.efficiency.duration.hints.${item.key}`),
    values: props.points.map((point) => point[item.key]),
  })),
);

/** 横轴使用数据中的月-日，不在图表里补日期。 */
const dates = computed(() => props.points.map((point) => point.date));

/** 同时覆盖标注和审核的峰值，日期或数据更新时同步调整纵轴。 */
const axis = computed(() =>
  resolveProductionDurationAxis(
    props.points.flatMap((point) => [point.annotation, point.quality]),
  ),
);
</script>

<template>
  <EfficiencyTrendChart
    :title="t('projectOverview.efficiency.duration.title')"
    :dates="dates"
    :period="period"
    :series="series"
    :y-max="axis.max"
    :y-interval="axis.interval"
    raw-fraction
    :value-unit="t('projectOverview.efficiency.duration.unit')"
  />
</template>
