<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type { EfficiencyTrendPoint } from "@/api/project-overview";
import EfficiencyTrendChart, {
  type EfficiencySeries,
} from "@/views/project-overview/components/EfficiencyTrendChart.vue";

type SeriesKey = Exclude<keyof EfficiencyTrendPoint, "date">;

/** 标注在上、质检在下，颜色与设计稿图例一致。 */
const SERIES: { key: SeriesKey; color: string }[] = [
  { key: "annotation", color: "#1677ff" },
  { key: "quality", color: "#9254de" },
];

const props = defineProps<{ points: EfficiencyTrendPoint[] }>();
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
</script>

<template>
  <EfficiencyTrendChart
    :title="t('projectOverview.efficiency.production.title')"
    :dates="dates"
    :series="series"
    :y-max="100"
    :y-interval="20"
  />
</template>
