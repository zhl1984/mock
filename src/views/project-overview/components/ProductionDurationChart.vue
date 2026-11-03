<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type { EfficiencyTrendPoint } from "@/api/project-overview";
import EfficiencyTrendChart, {
  type EfficiencySeries,
} from "@/views/project-overview/components/EfficiencyTrendChart.vue";

type SeriesKey = Exclude<keyof EfficiencyTrendPoint, "date">;

/** 时长与效率使用同一组颜色，便于对照标注和质检。 */
const SERIES: { key: SeriesKey; color: string }[] = [
  { key: "annotation", color: "#1677ff" },
  { key: "quality", color: "#9254de" },
];

const props = defineProps<{ points: EfficiencyTrendPoint[] }>();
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
</script>

<template>
  <EfficiencyTrendChart
    :title="t('projectOverview.efficiency.duration.title')"
    :dates="dates"
    :series="series"
    :y-max="15"
    :y-interval="3"
    raw-fraction
    :value-unit="t('projectOverview.efficiency.duration.unit')"
  />
</template>
