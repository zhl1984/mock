<script setup lang="ts">
import StatisticValue from "@/components/StatisticValue.vue";
import { computed, ref } from "vue";
import { ReloadOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import type {
  EChartsOption,
  TooltipComponentFormatterCallbackParams,
} from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import { useUserStore } from "@/stores/user";
import CalculationRuleHint from "./CalculationRuleHint.vue";
import ExecutiveProjectOverview from "./ExecutiveProjectOverview.vue";
import PersonnelOverview from "@/views/project-overview/components/PersonnelOverview.vue";
import { getOverviewDates } from "@/views/project-overview/personnel-statistics";
import ProjectPerformanceOverview from "@/views/project-overview/components/ProjectPerformanceOverview.vue";

type DashboardPeriod = "today" | "7d" | "30d";
type TrendKey =
  | "work"
  | "review"
  | "annotationResult"
  | "qualityResult"
  | "efficiency"
  | "repairEfficiency"
  | "duration"
  | "repairDuration"
  | "quality"
  | "labelAccuracy";
type SummaryMetric = { label: string; rule: string; value: number };
type EfficiencyMetricKey =
  | "annotationEfficiency"
  | "qualityEfficiency"
  | "repairEfficiency"
  | "reviewEfficiency"
  | "annotationDuration"
  | "qualityDuration"
  | "repairDuration"
  | "reReviewDuration";
type TrendPanel = {
  /** 质检样本需要同时呈现五项汇总，使用独立的五列布局避免换行。 */
  compactSummary?: boolean;
  key: TrendKey;
  /** 五项质检图例固定单行，其他柱状图沿用原有对齐方式。 */
  singleLineLegend?: boolean;
  option: EChartsOption;
  summaries?: SummaryMetric[];
  titleKey: string;
};

const { t } = useI18n();
const props = withDefaults(
  defineProps<{
    /** 项目总览与工作总览共享统计结构，仅以页面标题区分入口语义。 */
    overviewKind?: "project" | "work";
  }>(),
  { overviewKind: "work" },
);
const userStore = useUserStore();
const period = ref<DashboardPeriod>("7d");
const refreshing = ref(false);
// 公共图表默认关闭动画，操作员看板单独启用以保持其他业务页的既有表现。
const chartAnimationOption: EChartsOption = {
  animation: true,
  animationDuration: 600,
  animationDurationUpdate: 360,
  animationEasing: "cubicOut",
  animationEasingUpdate: "cubicOut",
};
const isReviewer = computed(() => userStore.user?.roleId === 4);
const isProjectOverview = computed(() => props.overviewKind === "project");
const overviewTitle = computed(() =>
  t(
    props.overviewKind === "project"
      ? "navigation.menus.projectOverview"
      : "operatorDashboard.title",
  ),
);
const roleLabel = computed(() =>
  t(
    isProjectOverview.value
      ? "projectOverview.role"
      : isReviewer.value
        ? "operatorDashboard.roles.reviewer"
        : "operatorDashboard.roles.annotator",
  ),
);
// 图例规则与系列名称保持同源，保证图例悬浮时展示当前语言下的正确口径。
const chartLegendRules = computed<Record<string, string>>(() => ({
  [t("operatorDashboard.metrics.annotationEfficiency")]: t(
    "operatorDashboard.calculationRules.annotationEfficiency",
  ),
  [t("operatorDashboard.metrics.qualityEfficiency")]: t(
    "operatorDashboard.calculationRules.qualityEfficiency",
  ),
  [t("operatorDashboard.metrics.repairEfficiency")]: t(
    "operatorDashboard.calculationRules.repairEfficiency",
  ),
  [t("operatorDashboard.metrics.reviewEfficiency")]: t(
    "operatorDashboard.calculationRules.reviewEfficiency",
  ),
  [t("operatorDashboard.metrics.annotationDuration")]: t(
    "operatorDashboard.calculationRules.annotationDuration",
  ),
  [t("operatorDashboard.metrics.qualityDuration")]: t(
    "operatorDashboard.calculationRules.qualityDuration",
  ),
  [t("operatorDashboard.metrics.repairDuration")]: t(
    "operatorDashboard.calculationRules.repairDuration",
  ),
  [t("operatorDashboard.metrics.reReviewDuration")]: t(
    "operatorDashboard.calculationRules.reReviewDuration",
  ),
  [t("operatorDashboard.metrics.samplePassRate")]: t(
    "operatorDashboard.calculationRules.samplePassRate",
  ),
  [t("operatorDashboard.metrics.labelAccuracy")]: t(
    "operatorDashboard.calculationRules.labelAccuracy",
  ),
  [t("projectOverview.metrics.resultAccuracy")]: t(
    "operatorDashboard.calculationRules.labelAccuracy",
  ),
}));
// 悬停提示的名称与单位统一从该映射取得，避免图表数据、单位和国际化文案分散维护。
const lineTooltipLabels = computed<Record<string, string>>(() => ({
  [t("operatorDashboard.metrics.annotationEfficiency")]:
    `${t("operatorDashboard.metrics.annotationEfficiency")}（${t("operatorDashboard.units.samplesPerHour")}）`,
  [t("operatorDashboard.metrics.qualityEfficiency")]:
    `${t("operatorDashboard.metrics.qualityEfficiency")}（${t("operatorDashboard.units.samplesPerHour")}）`,
  [t("operatorDashboard.metrics.repairEfficiency")]:
    `${t("operatorDashboard.metrics.repairEfficiency")}（${t("operatorDashboard.units.samplesPerHour")}）`,
  [t("operatorDashboard.metrics.reviewEfficiency")]:
    `${t("operatorDashboard.metrics.reviewEfficiency")}（${t("operatorDashboard.units.samplesPerHour")}）`,
  [t("operatorDashboard.metrics.annotationDuration")]:
    `${t("operatorDashboard.metrics.annotationDuration")}（${t("operatorDashboard.units.minutes")}）`,
  [t("operatorDashboard.metrics.qualityDuration")]:
    `${t("operatorDashboard.metrics.qualityDuration")}（${t("operatorDashboard.units.minutes")}）`,
  [t("operatorDashboard.metrics.repairDuration")]:
    `${t("operatorDashboard.metrics.repairDuration")}（${t("operatorDashboard.units.minutes")}）`,
  [t("operatorDashboard.metrics.reReviewDuration")]:
    `${t("operatorDashboard.metrics.reReviewDuration")}（${t("operatorDashboard.units.minutes")}）`,
  [t("operatorDashboard.metrics.samplePassRate")]:
    `${t("operatorDashboard.metrics.samplePassRate")}（${t("operatorDashboard.units.percent")}）`,
  [t("operatorDashboard.metrics.labelAccuracy")]:
    `${t("operatorDashboard.metrics.labelAccuracy")}（${t("operatorDashboard.units.percent")}）`,
  [t("projectOverview.metrics.resultAccuracy")]:
    `${t("projectOverview.metrics.resultAccuracy")}（${t("operatorDashboard.units.percent")}）`,
}));
const labels = computed(() => getOverviewDates(period.value));

/** 月度横轴仅展示日号，较短周期保留月-日，Hover 明细始终使用完整日期。 */
function formatAxisDate(value: string): string {
  return period.value === "30d" ? value.slice(-2) : value.slice(5);
}

/** 根据横轴密度和同日系列数约束柱宽，避免五项质检柱占满相邻日期的分类区间。 */
function getBarWidthByDensity(
  categoryCount: number,
  seriesCount: number,
): number {
  if (categoryCount <= 1) return seriesCount >= 5 ? 18 : 44;
  if (categoryCount <= 7) return seriesCount >= 5 ? 10 : 18;
  if (categoryCount <= 14) return seriesCount >= 5 ? 6 : 10;
  return 3;
}

/** 基于近七天基准值生成连续月度 mock 序列，避免月度视图使用零值填充。 */
function createMonthlyMockData(
  values: number[],
  categoryCount: number,
): number[] {
  const historyCount = categoryCount - values.length;
  const historyValues = Array.from({ length: historyCount }, (_, index) => {
    const baseValue = values[index % values.length] ?? 0;
    // 以固定波动模拟每日生产差异，保持开发预览稳定且不产生负值。
    const fluctuation = ((index * 3) % 7) - 3;
    return Math.max(0, baseValue + fluctuation);
  });

  return [...historyValues, ...values];
}

/** 根据当前周期截取或补充看板序列，数据接口接入后仅替换序列数据。 */
function expandSeriesData(values: number[], categoryCount: number): number[] {
  // 接口接入后空序列仍需保留横轴结构，交由图表展示零值状态。
  if (values.length === 0)
    return Array.from({ length: categoryCount }, () => 0);
  if (categoryCount === 1) return [values[values.length - 1] ?? 0];
  if (categoryCount <= values.length) return values.slice(-categoryCount);
  return createMonthlyMockData(values, categoryCount);
}

/** 汇总图表序列，以便柱状图卡片顶部与时间序列展示同一份统计数据。 */
function sumSeries(values: number[]): number {
  return expandSeriesData(values, labels.value.length).reduce(
    (total, value) => total + value,
    0,
  );
}

/** 返回图表卡片的稳定变体类，质检卡片以五列展示汇总项。 */
function getChartCardClass(panel: TrendPanel): string[] {
  return [
    "operator-chart-card",
    ...(panel.compactSummary ? ["operator-chart-card--five-summary"] : []),
  ];
}

/** 生成曲线数据点的悬停内容，按日期汇总当前坐标轴上的全部系列。 */
function createLineTooltipContent(
  params: TooltipComponentFormatterCallbackParams,
  tooltipLabels: Record<string, string> = lineTooltipLabels.value,
): string {
  const items = Array.isArray(params) ? params : [params];
  const dateLabel = items[0]?.axisValueLabel ?? "";
  const rows = items
    .map(
      (item) =>
        `<div style="display:flex;justify-content:space-between;gap:24px;line-height:24px;">${item.marker}${tooltipLabels[item.seriesName] ?? item.seriesName}<strong>${String(item.value ?? "-")}</strong></div>`,
    )
    .join("");
  return `<div style="min-width:190px;"><div style="margin-bottom:4px;color:#667085;">${dateLabel}</div>${rows}</div>`;
}

function createBarOption(
  series: Array<{ name: string; data: number[]; color: string }>,
  singleLineLegend = false,
): EChartsOption {
  const categoryLabels = labels.value;
  const categoryCount = categoryLabels.length;
  return {
    ...chartAnimationOption,
    color: series.map((item) => item.color),
    legend: singleLineLegend
      ? { top: 0, right: 0, icon: "roundRect", itemGap: 8 }
      : { top: 0, right: 0, icon: "roundRect" },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
    grid: { top: 42, left: 12, right: 12, bottom: 10, containLabel: true },
    xAxis: {
      type: "category",
      data: categoryLabels,
      axisLabel: {
        // 月度序列仅保留日号，避免横轴日期文本过密，同时保留完整 Hover 日期。
        formatter: formatAxisDate,
        hideOverlap: true,
        interval: 0,
      },
    },
    yAxis: { type: "value", minInterval: 1 },
    series: series.map((item) => ({
      name: item.name,
      type: "bar",
      data: expandSeriesData(item.data, categoryCount),
      barWidth: getBarWidthByDensity(categoryCount, series.length),
      barGap: series.length >= 5 ? "15%" : "25%",
      barCategoryGap:
        categoryCount <= 1 ? "55%" : series.length >= 5 ? "40%" : "30%",
      itemStyle: { borderRadius: [3, 3, 0, 0] },
    })),
  };
}

/** 统一生成效率和质量趋势曲线，保留原生图例位置并通过图例 Tooltip 展示规则。 */
function createLineOption(
  series: Array<{
    name: string;
    data: number[];
    color: string;
    rule?: string;
    unit?: string;
  }>,
): EChartsOption {
  const categoryLabels = labels.value;
  // 同名平均时长在不同卡片对应不同环节，规则与单位跟随当前卡片的系列。
  const tooltipLabels = Object.fromEntries(
    series.map((item) => [
      item.name,
      item.unit
        ? `${item.name}（${item.unit}）`
        : (lineTooltipLabels.value[item.name] ?? item.name),
    ]),
  );
  return {
    ...chartAnimationOption,
    color: series.map((item) => item.color),
    legend: {
      top: 0,
      right: 0,
      icon: "roundRect",
      formatter: (name: string) => `${name} {rule|ⓘ}`,
      textStyle: {
        rich: { rule: { color: "#98a2b3", padding: [0, 0, 0, 2] } },
      },
      tooltip: {
        show: true,
        formatter: (params) =>
          series.find((item) => item.name === params.name)?.rule ??
          chartLegendRules.value[params.name] ??
          "",
      },
    },
    tooltip: {
      trigger: "axis",
      backgroundColor: "#fff",
      borderColor: "#d0d5dd",
      borderWidth: 1,
      padding: [10, 12],
      textStyle: { color: "#667085", fontSize: 14 },
      formatter: (params) => createLineTooltipContent(params, tooltipLabels),
    },
    grid: { top: 42, left: 12, right: 12, bottom: 10, containLabel: true },
    xAxis: {
      type: "category",
      boundaryGap: false,
      data: categoryLabels,
      axisLabel: { formatter: formatAxisDate, hideOverlap: true, interval: 0 },
    },
    yAxis: { type: "value", min: 0 },
    series: series.map((item) => ({
      name: item.name,
      type: "line",
      smooth: true,
      data: expandSeriesData(item.data, categoryLabels.length),
      symbol: "circle",
      symbolSize: 5,
      lineStyle: { width: 2, color: item.color },
      itemStyle: { color: item.color },
      areaStyle: { color: item.color, opacity: 0.14 },
    })),
  };
}

/** 工作概览按标注和质检分别呈现，质检员仍可查看质检侧的完整指标。 */
const workPanels = computed<TrendPanel[]>(() => [
  {
    key: "work",
    titleKey: "operatorDashboard.charts.annotationWork",
    summaries: [
      {
        label: t("operatorDashboard.metrics.annotationSubmitted"),
        rule: t("operatorDashboard.calculationRules.annotationSubmitted"),
        value: sumSeries([32, 48, 41, 56, 63, 38, 51]),
      },
      {
        label: t("operatorDashboard.metrics.repairSubmitted"),
        rule: t("operatorDashboard.calculationRules.repairSubmitted"),
        value: sumSeries([3, 6, 4, 8, 5, 2, 7]),
      },
      {
        label: t("operatorDashboard.metrics.annotating"),
        rule: t("operatorDashboard.calculationRules.annotating"),
        value: sumSeries([8, 6, 10, 7, 12, 9, 11]),
      },
    ],
    option: createBarOption([
      {
        name: t("operatorDashboard.metrics.annotationSubmitted"),
        data: [32, 48, 41, 56, 63, 38, 51],
        color: isProjectOverview.value ? "#52c41a" : "#13c2c2",
      },
      {
        name: t("operatorDashboard.metrics.repairSubmitted"),
        data: [3, 6, 4, 8, 5, 2, 7],
        color: isProjectOverview.value ? "#fadb14" : "#1677ff",
      },
      {
        name: t("operatorDashboard.metrics.annotating"),
        data: [8, 6, 10, 7, 12, 9, 11],
        color: isProjectOverview.value ? "#1677ff" : "#69b1ff",
      },
    ]),
  },
  {
    key: "review",
    titleKey: "operatorDashboard.charts.reviewWork",
    compactSummary: true,
    singleLineLegend: true,
    summaries: [
      {
        label: t("operatorDashboard.metrics.qualitySubmitted"),
        rule: t("operatorDashboard.calculationRules.qualitySubmitted"),
        value: sumSeries([21, 32, 26, 38, 43, 29, 34]),
      },
      {
        label: t("operatorDashboard.metrics.qualityPassed"),
        rule: t("operatorDashboard.calculationRules.qualityPassed"),
        value: sumSeries([18, 29, 23, 34, 39, 25, 30]),
      },
      {
        label: t("operatorDashboard.metrics.reReviewPassed"),
        rule: t("operatorDashboard.calculationRules.reReviewPassed"),
        value: sumSeries([2, 3, 2, 4, 3, 2, 3]),
      },
      {
        label: t("operatorDashboard.metrics.qualityRejected"),
        rule: t("operatorDashboard.calculationRules.qualityRejected"),
        value: sumSeries([3, 3, 3, 4, 4, 4, 4]),
      },
      {
        label: t("operatorDashboard.metrics.autoPassed"),
        rule: t("operatorDashboard.calculationRules.autoPassed"),
        value: sumSeries([]),
      },
    ],
    option: createBarOption(
      [
        {
          name: t("operatorDashboard.metrics.qualitySubmitted"),
          data: [21, 32, 26, 38, 43, 29, 34],
          color: isProjectOverview.value ? "#1677ff" : "#52c41a",
        },
        {
          name: t("operatorDashboard.metrics.qualityPassed"),
          data: [18, 29, 23, 34, 39, 25, 30],
          color: isProjectOverview.value ? "#52c41a" : "#95de64",
        },
        {
          name: t("operatorDashboard.metrics.reReviewPassed"),
          data: [2, 3, 2, 4, 3, 2, 3],
          color: isProjectOverview.value ? "#fadb14" : "#b37feb",
        },
        {
          name: t("operatorDashboard.metrics.qualityRejected"),
          data: [3, 3, 3, 4, 4, 4, 4],
          color: isProjectOverview.value ? "#ff4d4f" : "#faad14",
        },
        {
          // 自动通过当前无样本，仍保留全零序列以占据图例和每个日期的柱位。
          name: t("operatorDashboard.metrics.autoPassed"),
          data: [],
          color: "#8c8c8c",
        },
      ],
      true,
    ),
  },
  {
    key: "annotationResult",
    titleKey: "operatorDashboard.charts.annotationResult",
    summaries: [
      {
        label: t("operatorDashboard.metrics.labelCount"),
        rule: t("operatorDashboard.calculationRules.annotationLabelCount"),
        value: sumSeries([82, 121, 109, 146, 158, 104, 132]),
      },
    ],
    option: createBarOption([
      {
        name: t("operatorDashboard.metrics.labelCount"),
        data: [82, 121, 109, 146, 158, 104, 132],
        color: "#1677ff",
      },
    ]),
  },
  {
    key: "qualityResult",
    titleKey: "operatorDashboard.charts.qualityResult",
    summaries: [
      {
        label: t("operatorDashboard.metrics.labelCount"),
        rule: t("operatorDashboard.calculationRules.qualityLabelCount"),
        value: sumSeries([54, 83, 70, 101, 113, 76, 91]),
      },
    ],
    option: createBarOption([
      {
        name: t("operatorDashboard.metrics.labelCount"),
        data: [54, 83, 70, 101, 113, 76, 91],
        color: "#722ed1",
      },
    ]),
  },
]);
const visibleWorkPanels = computed(() =>
  isProjectOverview.value
    ? workPanels.value.filter(
        (panel) => panel.key === "work" || panel.key === "review",
      )
    : workPanels.value,
);

/** 按项目经理表格切换曲线卡片标题，操作员页面继续使用原有文案。 */
function getPanelTitle(panel: TrendPanel): string {
  if (isProjectOverview.value && panel.key === "efficiency")
    return t("projectOverview.charts.annotationEfficiency");
  if (isProjectOverview.value && panel.key === "duration")
    return t("projectOverview.charts.annotationAverageDuration");
  if (isProjectOverview.value && panel.key === "repairDuration")
    return t("projectOverview.charts.repairAverageDuration");
  if (isProjectOverview.value && panel.key === "labelAccuracy")
    return t("projectOverview.metrics.resultAccuracy");
  return t(panel.titleKey);
}

/** 项目总览分环节统计次数与平均耗时，工作总览沿用原有个人指标口径。 */
function getEfficiencyMetric(key: EfficiencyMetricKey): {
  name: string;
  rule?: string;
  unit?: string;
} {
  // 仅项目总览启用本轮指标表，避免改变共享组件其他入口的含义。
  if (!isProjectOverview.value)
    return { name: t(`operatorDashboard.metrics.${key}`) };
  return {
    name: t(`projectOverview.efficiencyMetrics.${key}`),
    rule: t(`projectOverview.efficiencyRules.${key}`),
    unit: key.endsWith("Efficiency")
      ? t("projectOverview.units.sampleTimesPerHour")
      : t("operatorDashboard.units.minutes"),
  };
}

/** 效率概览按生产、返修及其耗时拆为四张卡片，每张保留对应的两条趋势线。 */
const efficiencyPanels = computed<TrendPanel[]>(() => [
  {
    key: "efficiency",
    titleKey: "operatorDashboard.charts.productionEfficiency",
    option: createLineOption([
      {
        ...getEfficiencyMetric("annotationEfficiency"),
        data: [84, 88, 86, 91, 94, 89, 92],
        color: "#1677ff",
      },
      {
        ...getEfficiencyMetric("qualityEfficiency"),
        data: [76, 79, 82, 80, 87, 85, 88],
        color: "#722ed1",
      },
    ]),
  },
  {
    key: "repairEfficiency",
    titleKey: "operatorDashboard.charts.repairEfficiency",
    option: createLineOption([
      {
        ...getEfficiencyMetric("repairEfficiency"),
        data: [71, 76, 74, 79, 82, 78, 81],
        color: "#fa8c16",
      },
      {
        ...getEfficiencyMetric("reviewEfficiency"),
        data: [68, 72, 70, 75, 78, 74, 77],
        color: "#722ed1",
      },
    ]),
  },
  {
    key: "duration",
    titleKey: "operatorDashboard.charts.productionDuration",
    option: createLineOption([
      {
        ...getEfficiencyMetric("annotationDuration"),
        data: [13, 12, 14, 11, 10, 12, 11],
        color: "#1677ff",
      },
      {
        ...getEfficiencyMetric("qualityDuration"),
        data: [7, 8, 7, 6, 7, 6, 6],
        color: "#722ed1",
      },
    ]),
  },
  {
    key: "repairDuration",
    titleKey: "operatorDashboard.charts.repairDuration",
    option: createLineOption([
      {
        ...getEfficiencyMetric("repairDuration"),
        data: [9, 8, 10, 7, 8, 7, 8],
        color: "#fa8c16",
      },
      {
        ...getEfficiencyMetric("reReviewDuration"),
        data: [6, 7, 6, 5, 6, 5, 6],
        color: "#722ed1",
      },
    ]),
  },
]);

/** 将质量指标拆开呈现，避免通过率与准确率量级相近时相互遮蔽。 */
const qualityPanels = computed<TrendPanel[]>(() => [
  {
    key: "quality",
    titleKey: "operatorDashboard.charts.samplePassRate",
    option: createLineOption([
      {
        name: t("operatorDashboard.metrics.samplePassRate"),
        data: [91, 93, 92, 95, 96, 94, 95],
        color: "#52c41a",
      },
    ]),
  },
  {
    key: "labelAccuracy",
    titleKey: "operatorDashboard.charts.labelAccuracy",
    option: createLineOption([
      {
        name: isProjectOverview.value
          ? t("projectOverview.metrics.resultAccuracy")
          : t("operatorDashboard.metrics.labelAccuracy"),
        data: [94, 95, 94, 97, 96, 97, 98],
        color: "#1677ff",
      },
    ]),
  },
]);

/** 刷新动作预留给个人统计接口，当前仅反馈加载态。 */
function handleRefresh(): void {
  if (refreshing.value) return;
  refreshing.value = true;
  window.setTimeout(() => {
    refreshing.value = false;
  }, 400);
}
</script>

<template>
  <div class="operator-dashboard">
    <header class="operator-dashboard__header">
      <div class="operator-dashboard__title">
        <h1>{{ overviewTitle }}</h1>
        <a-tag v-if="!isProjectOverview" color="blue">{{ roleLabel }}</a-tag>
      </div>
      <div class="operator-dashboard__filters">
        <span>{{ t("operatorDashboard.period") }}</span
        ><a-select
          v-model:value="period"
          :options="[
            { label: t('operatorDashboard.periods.today'), value: 'today' },
            { label: t('operatorDashboard.periods.week'), value: '7d' },
            { label: t('operatorDashboard.periods.month'), value: '30d' },
          ]"
        /><a-button type="primary" :loading="refreshing" @click="handleRefresh"
          ><template #icon><ReloadOutlined /></template
          >{{ t("operatorDashboard.refresh") }}</a-button
        >
      </div>
    </header>
    <template v-if="isProjectOverview">
      <ExecutiveProjectOverview
        :show-static-data="true"
        :show-health="false"
        title-key="projectOverview.title"
      />
    </template>
    <section class="operator-section">
      <div class="operator-section__heading">
        <h2>
          {{
            t(
              isProjectOverview
                ? "projectOverview.sections.work"
                : "operatorDashboard.sections.work",
            )
          }}
        </h2>
        <span v-if="!isProjectOverview">
          {{
            t(
              isProjectOverview
                ? "projectOverview.descriptions.work"
                : "operatorDashboard.descriptions.work",
            )
          }}
        </span>
      </div>
      <div class="operator-chart-grid">
        <a-card
          v-for="panel in visibleWorkPanels"
          :key="panel.key"
          :class="getChartCardClass(panel)"
          :bordered="false"
          ><h3 class="operator-chart-card__title">
            {{ getPanelTitle(panel) }}
          </h3>
          <div
            class="operator-chart-card__summary"
            :class="isProjectOverview ? 'm-b-32' : 'm-b-12'"
          >
            <div
              v-for="item in panel.summaries"
              :key="item.label"
              class="operator-chart-card__summary-item"
            >
              <span
                class="operator-chart-card__summary-label statistic-card-title font-xs"
                ><span>{{ item.label }}</span
                ><CalculationRuleHint :rule="item.rule" /></span
              ><strong><StatisticValue :value="item.value" /></strong>
            </div>
          </div>
          <div
            class="operator-chart-card__canvas operator-chart-card__canvas--work"
          >
            <DmCharts
              :option="panel.option"
              :animate-on-view="isProjectOverview"
            /></div
        ></a-card>
      </div>
    </section>
    <section class="operator-section">
      <div class="operator-section__heading">
        <h2>{{ t("operatorDashboard.sections.efficiency") }}</h2>
        <span v-if="!isProjectOverview">{{
          t(
            isProjectOverview
              ? "projectOverview.descriptions.efficiency"
              : "operatorDashboard.descriptions.efficiency",
          )
        }}</span>
      </div>
      <div class="operator-chart-grid">
        <a-card
          v-for="panel in efficiencyPanels"
          :key="panel.key"
          class="operator-chart-card"
          :bordered="false"
          ><h3 class="operator-chart-card__title">
            {{ getPanelTitle(panel) }}
          </h3>
          <div class="operator-chart-card__canvas">
            <DmCharts
              :option="panel.option"
              :animate-on-view="isProjectOverview"
            /></div
        ></a-card>
      </div>
    </section>
    <PersonnelOverview v-if="isProjectOverview" :period="period" />
    <ProjectPerformanceOverview v-if="isProjectOverview" />
    <section v-if="!isProjectOverview" class="operator-section">
      <div class="operator-section__heading">
        <h2>{{ t("operatorDashboard.sections.quality") }}</h2>
        <span>{{
          t(
            isProjectOverview
              ? "projectOverview.descriptions.quality"
              : "operatorDashboard.descriptions.quality",
          )
        }}</span>
      </div>
      <div class="operator-chart-grid">
        <a-card
          v-for="panel in qualityPanels"
          :key="panel.key"
          class="operator-chart-card"
          :bordered="false"
          ><h3 class="operator-chart-card__title">
            {{ getPanelTitle(panel) }}
          </h3>
          <div class="operator-chart-card__canvas">
            <DmCharts :option="panel.option" /></div
        ></a-card>
      </div>
    </section>
  </div>
</template>

<style scoped lang="less">
.operator-dashboard {
  width: 100%;
  max-width: 1520px;
  min-height: 100%;
  margin: 40px auto 0;
  padding-bottom: 24px;
}
.operator-dashboard__header {
  display: flex;
  min-height: 72px;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 0 24px;
}
.operator-dashboard__title,
.operator-dashboard__filters {
  display: flex;
  align-items: center;
  gap: 12px;
}
.operator-dashboard__title h1 {
  margin: 0;
  color: var(--dm-text);
  font-size: 24px;
  line-height: 32px;
}
.operator-dashboard__filters {
  color: var(--dm-text-3);
  font-size: 12px;
}
.operator-dashboard__filters :deep(.ant-select) {
  width: 120px;
}
.operator-section {
  padding: 22px 24px 24px;
}
.operator-section__heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}
.operator-section__heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}
.operator-section__heading span {
  color: var(--dm-text-3);
  font-size: 12px;
}
.operator-chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.operator-chart-card {
  border-radius: 6px;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 8px rgb(0 0 0 / 3%);
}
.operator-chart-card__title {
  margin: 0 0 18px;
  color: var(--dm-text);
  font-size: 16px;
}
.operator-chart-card__summary-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.operator-chart-card__summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.operator-chart-card--five-summary .operator-chart-card__summary {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}
.operator-chart-card__summary-item strong {
  display: block;
}
.operator-chart-card__summary-label {
  color: var(--dm-text-2);
}
.operator-chart-card__summary-item strong {
  margin-top: 8px;
  color: var(--dm-text);
  line-height: 1;
}
.operator-chart-card__canvas {
  height: 280px;
}
.operator-chart-card__canvas--work {
  height: 240px;
}
@media (max-width: 900px) {
  .operator-dashboard__header {
    align-items: flex-start;
    flex-direction: column;
    padding: 16px 24px;
  }
  .operator-chart-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 560px) {
  .operator-dashboard__title,
  .operator-dashboard__filters {
    flex-wrap: wrap;
  }
  .operator-section {
    padding-inline: 16px;
  }
}
</style>
