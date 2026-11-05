<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { InfoCircleOutlined } from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type {
  DmTableColumn,
  DmTableExportExcel,
} from "@/components/Table/types";
import { exportTableExcel } from "@/utils/exportExcel";
import { DATE_FORMAT } from "@/constants/date";
import { createDefaultPerformanceRange } from "@/views/project-overview/performance";
import type {
  AnnotationPerformanceRow,
  PerformanceTab,
  PerformanceValueFormat,
  QualityPerformanceRow,
} from "@/views/project-overview/types";

/** 两张表都能渲染的行。展示文案按列上的 display 字段读取。 */
type PerformanceTableRow = AnnotationPerformanceRow | QualityPerformanceRow;

interface PerformanceMetricColumn {
  key: string;
  width: number;
  display?: string;
  /** 有单位的列导出表头需要补括号单位，页面上仍用纯列名。 */
  unit?: PerformanceValueFormat;
  /** 为 false 时表格默认不展示，字段管理器仍可打开。 */
  visible?: boolean;
}

/** 表头说明只存在指标列，字段管理器仍读取字符串标题。 */
interface PerformanceColumn extends DmTableColumn<PerformanceTableRow> {
  hint?: string;
  unit?: PerformanceValueFormat;
}

/** 成员列固定在左侧，宽度计入横向滚动。 */
const MEMBER_COLUMN_WIDTH = 120;
/** 标注列顺序与需求一致，带单位的列只展示 Display 字段。 */
const ANNOTATION_METRICS: PerformanceMetricColumn[] = [
  { key: "sampleCount", width: 140 },
  { key: "sampleTimes", width: 156 },
  { key: "resultCount", width: 140 },
  { key: "labelCount", width: 140 },
  {
    key: "durationHours",
    width: 140,
    display: "durationHoursDisplay",
    unit: "hours",
  },
  {
    key: "averageMinutes",
    width: 160,
    display: "averageMinutesDisplay",
    unit: "minutes",
  },
  {
    key: "efficiency",
    width: 180,
    display: "efficiencyDisplay",
    unit: "efficiency",
  },
  { key: "repairSampleCount", width: 140 },
  { key: "repairSampleTimes", width: 156 },
  {
    key: "repairDurationHours",
    width: 140,
    display: "repairDurationHoursDisplay",
    unit: "hours",
  },
  {
    key: "repairEfficiency",
    width: 180,
    display: "repairEfficiencyDisplay",
    unit: "efficiency",
  },
  {
    key: "repairAverageMinutes",
    width: 160,
    display: "repairAverageMinutesDisplay",
    unit: "minutes",
  },
  { key: "inspectedSampleCount", width: 156 },
  { key: "passedSampleCount", width: 168 },
  {
    key: "samplePassRate",
    width: 140,
    display: "samplePassRateDisplay",
    unit: "percent",
  },
  {
    key: "resultAccuracy",
    width: 140,
    display: "resultAccuracyDisplay",
    unit: "percent",
    // 接口没有该字段，默认隐藏，避免空列占住表宽。
    visible: false,
  },
];
/** 质检列与标注列分开定义，避免两张表共用同一套字段。 */
const QUALITY_METRICS: PerformanceMetricColumn[] = [
  { key: "sampleCount", width: 140 },
  { key: "sampleTimes", width: 156 },
  { key: "passedSampleCount", width: 140 },
  { key: "passedSampleTimes", width: 156 },
  { key: "rejectedSampleCount", width: 140 },
  { key: "rejectedSampleTimes", width: 156 },
  { key: "resultCount", width: 168 },
  { key: "labelCount", width: 168 },
  {
    key: "durationHours",
    width: 140,
    display: "durationHoursDisplay",
    unit: "hours",
  },
  {
    key: "averageMinutes",
    width: 160,
    display: "averageMinutesDisplay",
    unit: "minutes",
  },
  {
    key: "efficiency",
    width: 180,
    display: "efficiencyDisplay",
    unit: "efficiency",
  },
  { key: "reviewSampleCount", width: 140 },
  { key: "reviewSampleTimes", width: 156 },
  {
    key: "reviewDurationHours",
    width: 140,
    display: "reviewDurationHoursDisplay",
    unit: "hours",
  },
  {
    key: "reviewAverageMinutes",
    width: 160,
    display: "reviewAverageMinutesDisplay",
    unit: "minutes",
  },
  {
    key: "reviewEfficiency",
    width: 180,
    display: "reviewEfficiencyDisplay",
    unit: "efficiency",
  },
];

const props = defineProps<{
  kind: PerformanceTab;
  rows: PerformanceTableRow[];
  loading?: boolean;
}>();

const emit = defineEmits<{
  rangeChange: [tab: PerformanceTab, range: [string, string]];
}>();

const { t } = useI18n();
/** 导出表头单位跟随语言包，和单元格展示文案使用同一份配置。 */
const units = computed(() => ({
  hours: t("projectOverview.performance.units.hours"),
  minutes: t("projectOverview.performance.units.minutes"),
  efficiency: t("projectOverview.performance.units.efficiency"),
  percent: t("projectOverview.performance.units.percent"),
}));
/** 每个页签实例各持有一份日期，隐藏时不销毁，避免互相覆盖。 */
const dateRange = ref(createDefaultPerformanceRange());

/** 用户改区间后通知父级重查。同一天的对象替换不重复请求。 */
watch(dateRange, (range, previous) => {
  if (!range?.[0] || !range[1]) return;
  const nextStart = range[0].format(DATE_FORMAT);
  const nextEnd = range[1].format(DATE_FORMAT);
  const sameRange =
    previous?.[0]?.format(DATE_FORMAT) === nextStart &&
    previous[1]?.format(DATE_FORMAT) === nextEnd;
  // 日期选择器回写相同区间时不请求，避免和进入页面的默认查询各打一次。
  if (sameRange) return;
  emit("rangeChange", props.kind, [nextStart, nextEnd]);
});

/** 成员列的表头和单元格共用左对齐类名。 */
function memberCellProps(): { class: string } {
  return { class: "pt-member" };
}

/** 当前页签只用自己的列，切换时不把另一张表的字段带过来。 */
const activeMetrics = computed(() =>
  props.kind === "annotation" ? ANNOTATION_METRICS : QUALITY_METRICS,
);

const tableScrollX = computed(
  () =>
    MEMBER_COLUMN_WIDTH +
    activeMetrics.value.reduce((sum, metric) => {
      // 默认隐藏列不占横向滚动宽度，打开后由列自身宽度撑开。
      if (metric.visible === false) return sum;
      return sum + metric.width;
    }, 0),
);

/** 绩效列表表体最高 600px。未超出时按内容高度展示，超出后固定表头并滚动表体。 */
const TABLE_BODY_MAX_HEIGHT = 600;

/** 横向滚动沿用列宽合计，纵向滚动使用表体高度上限。 */
const tableScroll = computed(() => ({
  x: tableScrollX.value,
  y: TABLE_BODY_MAX_HEIGHT,
}));

/** 样式和滚动共用同一个上限，避免两处数字以后改漏。 */
const tableStyle = {
  "--pt-body-max-height": `${TABLE_BODY_MAX_HEIGHT}px`,
};

const columns = computed<PerformanceColumn[]>(() => [
  {
    title: t("projectOverview.performance.columns.member"),
    dataIndex: "memberName",
    key: "memberName",
    width: MEMBER_COLUMN_WIDTH,
    fixed: "left",
    align: "left",
    customHeaderCell: memberCellProps,
    customCell: memberCellProps,
    hint: t("projectOverview.performance.hints.member"),
  },
  ...activeMetrics.value.map((metric) => createMetricColumn(metric)),
]);

/** 按当前页签生成指标列。有单位的列只把展示文案交给单元格。 */
function createMetricColumn(
  metric: PerformanceMetricColumn,
): PerformanceColumn {
  const column: PerformanceColumn = {
    title: t(`projectOverview.performance.columns.${props.kind}.${metric.key}`),
    dataIndex: metric.key,
    key: metric.key,
    width: metric.width,
    align: "right",
    hint: t(`projectOverview.performance.hints.${props.kind}.${metric.key}`),
  };
  // 带单位的指标在导出表头补单位，页面表头保持纯列名。
  if (metric.unit) column.unit = metric.unit;
  // 显式关闭的列默认不进表体，字段管理器仍保留勾选项。
  if (metric.visible === false) column.visible = false;
  // 原始字段继续作为 dataIndex，展示字段不能拿去排序或导出参数。
  if (metric.display) {
    const displayKey = metric.display;
    column.customRender = ({ record }) => readCellDisplay(record, displayKey);
  }
  return column;
}

/** 只读取当前行上的展示文案，另一张表没有的字段留空。 */
function readCellDisplay(record: PerformanceTableRow, key: string): string {
  // 列配置和行类型按页签成对出现，缺字段时不把 undefined 画进单元格。
  if (!(key in record)) return "";
  const value = record[key as keyof PerformanceTableRow];
  return typeof value === "string" ? value : "";
}

/** 成员列表头靠左，指标列表头继续靠右。 */
function readHeaderClass(column: unknown): string {
  // 插槽入参不是列对象时按指标列处理，避免成员样式套到空白表头。
  if (!column || typeof column !== "object" || !("key" in column)) return "";
  return column.key === "memberName" ? "pt-head--member" : "";
}

/** 表头文案只取字符串标题，避免字段管理器显示渲染函数。 */
function readColumnTitle(column: unknown): string {
  // 插槽入参由表格转发，不是列对象时不显示标题。
  if (!column || typeof column !== "object" || !("title" in column)) return "";
  return typeof column.title === "string" ? column.title : "";
}

/** 成员列和指标列都有口径说明，没有 hint 时不显示图标。 */
function readColumnHint(column: unknown): string {
  if (!column || typeof column !== "object" || !("hint" in column)) return "";
  return typeof column.hint === "string" ? column.hint : "";
}

/** 只保留已有导出配置，列上可能显式关闭导出。 */
function readExcelConfig(column: PerformanceColumn) {
  return column.excel && column.excel !== false ? column.excel : {};
}

/** 导出表头在列名后补单位，页面表头保持不带单位。 */
function createExportColumns(): PerformanceColumn[] {
  return columns.value.map((column) => {
    const unit = column.unit;
    // 无单位列沿用原表头，避免给数量列凭空加括号。
    if (!unit) return column;
    const title = t(
      `projectOverview.performance.columns.${props.kind}.${String(column.key)}`,
    );
    return {
      ...column,
      // 导出转换优先读取 excel.title，用独立对象避免改写页面列。
      excel: {
        ...readExcelConfig(column),
        title: `${title}(${units.value[unit]})`,
      },
    };
  });
}

/** 导出文件名带当前页签的日期区间，用短横连接，同时满足 Sheet 名 31 字符限制。 */
function createExportName(): string {
  const [start, end] = dateRange.value;
  const base = `${t("projectOverview.performance.title")}-${t(`projectOverview.performance.tabs.${props.kind}`)}`;
  // 日期控件未选完整时只保留页签名，避免文件名出现空区间。
  if (!start || !end) return base;
  return `${base}-${start.format(DATE_FORMAT)}~${end.format(DATE_FORMAT)}`;
}

/**
 * 导出当前页签已加载的全部列和全部行。
 * 下载使用完整列定义和 rows，包含字段管理里隐藏的列，以及分页后的每一页。
 */
const handleExportExcel: DmTableExportExcel<PerformanceTableRow> = async () => {
  const fileName = createExportName();
  await exportTableExcel({
    fileName,
    sheets: [
      {
        sheetName: fileName,
        columns: createExportColumns(),
        tableData: props.rows,
      },
    ],
  });
};
</script>

<template>
  <div class="performance-table" :style="tableStyle">
    <a-spin :spinning="loading">
      <DmAppTable
        row-key="memberId"
        :columns="columns"
        :data-source="rows"
        :pagination="false"
        :scroll="tableScroll"
        :export-excel="handleExportExcel"
      >
        <template #titleTool>
          <a-range-picker
            v-model:value="dateRange"
            class="pt-range"
            size="large"
            :allow-clear="false"
            :format="DATE_FORMAT"
            :aria-label="t('projectOverview.performance.dateRange')"
          />
        </template>
        <template #headerCell="{ column }">
          <span class="pt-head" :class="readHeaderClass(column)">
            <span>{{ readColumnTitle(column) }}</span>
            <a-tooltip
              v-if="readColumnHint(column)"
              :title="readColumnHint(column)"
            >
              <InfoCircleOutlined class="pt-hint font-xs" />
            </a-tooltip>
          </span>
        </template>
      </DmAppTable>
    </a-spin>
  </div>
</template>

<style scoped lang="less">
.pt-range {
  width: 260px;
}

.pt-head {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  width: 100%;
}

.pt-head--member {
  justify-content: flex-start;
}

.pt-hint {
  color: var(--dm-text-3);
  cursor: help;
}

/* 通用表格按整页剩余高度收缩表体。总览页按行撑开，表体最高 600px，长列表只滚动表体。 */
.performance-table :deep(.dm-table) {
  height: auto;
  margin-top: 8px;
}

.performance-table :deep(.dm-table .ant-table-wrapper),
.performance-table :deep(.dm-table .ant-spin-nested-loading),
.performance-table :deep(.dm-table .ant-spin-container),
.performance-table :deep(.dm-table .ant-table),
.performance-table :deep(.dm-table .ant-table-container) {
  flex: none;
  height: auto !important;
}

.performance-table :deep(.dm-table .ant-table-body) {
  flex: none;
  height: auto !important;
  /* 公共表格把 max-height 清成 none，这里按绩效列表上限盖回去。 */
  max-height: var(--pt-body-max-height) !important;
  overflow-y: auto !important;
}

.performance-table :deep(.ant-table-thead > tr > th),
.performance-table :deep(.ant-table-tbody > tr > td) {
  text-align: right !important;
}

/* 全局右对齐选择器更具体，成员列必须写到同一层单元格上。 */
.performance-table :deep(.ant-table-thead > tr > th.pt-member),
.performance-table :deep(.ant-table-tbody > tr > td.pt-member) {
  text-align: left !important;
}

.performance-table :deep(.ant-table-thead > tr > th) {
  white-space: nowrap;
}
</style>
