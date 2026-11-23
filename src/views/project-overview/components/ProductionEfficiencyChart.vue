<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type {
  EfficiencyTrendPoint,
  ProjectOverviewPeriod,
} from "@/api/project-overview";
import EfficiencyTrendChart, {
  type EfficiencySeries,
} from "@/views/project-overview/components/EfficiencyTrendChart.vue";
import { resolveProductionEfficiencyAxis } from "@/views/project-overview/efficiency-axis";

type SeriesKey = Exclude<keyof EfficiencyTrendPoint, "date">;

/** 标注在上、质检在下，颜色与设计稿图例一致。 */
const SERIES: { key: SeriesKey; color: string }[] = [
  { key: "annotation", color: "#1677ff" },
  { key: "quality", color: "#9254de" },
];

const props = defineProps<{
  points: EfficiencyTrendPoint[];
  period: ProjectOverviewPeriod;
}>();
const { t } = useI18n();

/** 序列文案随语言变化，数值保持接口原值。 */
const series = computed<EfficiencySeries[]>(() =>
  SERIES.map((item) => ({
    key: item.key,
    color: item.color,
    label: t(`projectOverview.efficiency.production.${item.key}`),
    hint: t(`projectOverview.efficiency.production.hints.${item.key}`),
    values: props.points.map((point) => point[item.key]),
  })),
);

/** 横轴使用数据中的月-日，不在图表里补日期。 */
const dates = computed(() => props.points.map((point) => point.date));

/** 纵轴随两条序列峰值自适应，低值减少留白，高值避免裁切。 */
const axis = computed(() =>
  resolveProductionEfficiencyAxis(
    props.points.flatMap((point) => [point.annotation, point.quality]),
  ),
);
</script>

<template>
  <EfficiencyTrendChart
    :title="t('projectOverview.efficiency.production.title')"
    :dates="dates"
    :period="period"
    :series="series"
    :y-max="axis.max"
    :y-interval="axis.interval"
    :value-unit="t('projectOverview.performance.units.efficiency')"
  />
</template>
