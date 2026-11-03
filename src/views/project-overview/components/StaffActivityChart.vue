<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { EChartsOption } from "echarts";

import DmCharts from "@/components/Charts/index.vue";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { useThemeStore } from "@/stores/theme";
import { formatThousands } from "@/utils/format";
import type {
  ProjectOverviewPeriod,
  StaffActivityPoint,
} from "@/api/project-overview";

type StaffKind = "annotation" | "quality";

/** 标注和质检使用不同颜色与纵轴，避免两张图共用同一刻度。 */
const CHARTS: Record<
  StaffKind,
  { color: string; yMax: number; yInterval: number }
> = {
  annotation: { color: "#1677ff", yMax: 18, yInterval: 3 },
  quality: { color: "#722ed1", yMax: 12, yInterval: 2 },
};

const props = defineProps<{
  kind: StaffKind;
  points: StaffActivityPoint[];
  period: ProjectOverviewPeriod;
}>();

const { t } = useI18n();
const themeStore = useThemeStore();

/** 图例文字跟随主题，避免深色背景下使用浅色页的灰色。 */
const legendColor = computed(() =>
  themeStore.isDark ? "rgb(255 255 255 / 65%)" : "rgb(0 0 0 / 65%)",
);

/** 卡片标题同时作为唯一图例名称。 */
const seriesName = computed(() => t(`projectOverview.staff.${props.kind}`));

/** 没有日期时展示空图，不把全零人数当成未返回。 */
const isEmpty = computed(() => props.points.length === 0);

/** 近 30 天日期密，柱宽收成 12px；当天和近 7 天保持 28px。 */
const barWidth = computed(() => (props.period === "30d" ? 12 : 28));

/** 组装单系列柱状图。纵轴上限和间隔按人员类型固定。 */
const chartOption = computed<EChartsOption>(() => {
  const chart = CHARTS[props.kind];
  return {
    legend: {
      right: 0,
      top: 0,
      icon: "roundRect",
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: legendColor.value, fontSize: 12 },
    },
    tooltip: {
      renderMode: "richText",
      axisPointer: { type: "shadow" },
      // 提示只展示日期、名称和人数。
      formatter: (params) => {
        const items = Array.isArray(params) ? params : [params];
        const item = items[0];
        const point = item ? props.points[item.dataIndex] : undefined;
        return point
          ? `${point.date}\n${item.marker ?? ""}${seriesName.value}: ${formatThousands(point[props.kind], 0)}`
          : DEFAULT_EMPTY_TEXT;
      },
    },
    grid: { top: 32 },
    xAxis: { data: props.points.map((point) => point.date) },
    yAxis: { min: 0, max: chart.yMax, interval: chart.yInterval },
    series: [
      {
        type: "bar",
        name: seriesName.value,
        data: props.points.map((point) => point[props.kind]),
        barWidth: barWidth.value,
        itemStyle: { color: chart.color, borderRadius: [3, 3, 0, 0] },
      },
    ],
  };
});
</script>

<template>
  <div class="staff-activity-chart">
    <h3 class="font-md">{{ seriesName }}</h3>
    <div class="sac-chart">
      <DmCharts :option="chartOption" :show-empty="isEmpty" />
    </div>
  </div>
</template>

<style scoped lang="less">
.staff-activity-chart {
  min-width: 0;
}

.staff-activity-chart h3 {
  margin: 0;
  color: var(--dm-text);
}

.sac-chart {
  height: 240px;
  margin-top: 12px;
}
</style>
