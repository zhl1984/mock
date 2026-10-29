<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { DownloadOutlined, InfoCircleOutlined } from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import { DATE_FORMAT } from "@/constants/date";
import { createDefaultPerformanceRange } from "@/views/project-overview/performance";
import type {
  AnnotationPerformanceRow,
  PerformanceTab,
  QualityPerformanceRow,
} from "@/views/project-overview/types";

/** 两张表都能渲染的行。展示文案按列上的 display 字段读取。 */
type PerformanceTableRow = AnnotationPerformanceRow | QualityPerformanceRow;

interface PerformanceMetricColumn {
  key: string;
  width: number;
  display?: string;
}

/** 表头说明只存在指标列，字段管理器仍读取字符串标题。 */
interface PerformanceColumn extends DmTableColumn<PerformanceTableRow> {
  hint?: string;
}

/** 成员列固定在左侧，宽度计入横向滚动。 */
const MEMBER_COLUMN_WIDTH = 120;
/** 标注列顺序与需求一致，带单位的列只展示 Display 字段。 */
const ANNOTATION_METRICS: PerformanceMetricColumn[] = [
  { key: "sampleCount", width: 140 },
  { key: "sampleTimes", width: 156 },
  { key: "resultCount", width: 140 },
  { key: "labelCount", width: 140 },
  { key: "durationHours", width: 140, display: "durationHoursDisplay" },
  { key: "averageMinutes", width: 160, display: "averageMinutesDisplay" },
  { key: "efficiency", width: 180, display: "efficiencyDisplay" },
  { key: "repairSampleCount", width: 140 },
  { key: "repairSampleTimes", width: 156 },
  {
    key: "repairDurationHours",
    width: 140,
    display: "repairDurationHoursDisplay",
  },
  { key: "repairEfficiency", width: 180, display: "repairEfficiencyDisplay" },
  {
    key: "repairAverageMinutes",
    width: 160,
    display: "repairAverageMinutesDisplay",
  },
  { key: "inspectedSampleCount", width: 156 },
  { key: "passedSampleCount", width: 168 },
  { key: "samplePassRate", width: 140, display: "samplePassRateDisplay" },
  { key: "resultAccuracy", width: 140, display: "resultAccuracyDisplay" },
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
  { key: "durationHours", width: 140, display: "durationHoursDisplay" },
  { key: "averageMinutes", width: 160, display: "averageMinutesDisplay" },
  { key: "efficiency", width: 180, display: "efficiencyDisplay" },
  { key: "reviewSampleCount", width: 140 },
  { key: "reviewSampleTimes", width: 156 },
  {
    key: "reviewDurationHours",
    width: 140,
    display: "reviewDurationHoursDisplay",
  },
  {
    key: "reviewAverageMinutes",
    width: 160,
    display: "reviewAverageMinutesDisplay",
  },
  { key: "reviewEfficiency", width: 180, display: "reviewEfficiencyDisplay" },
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

/** 当前页签只用自己的列，切换时不把另一张表的字段带过来。 */
const activeMetrics = computed(() =>
  props.kind === "annotation" ? ANNOTATION_METRICS : QUALITY_METRICS,
);

const tableScrollX = computed(
  () =>
    MEMBER_COLUMN_WIDTH +
    activeMetrics.value.reduce((sum, metric) => sum + metric.width, 0),
);

const columns = computed<PerformanceColumn[]>(() => [
  {
    title: t("projectOverview.performance.columns.member"),
    dataIndex: "memberName",
    key: "memberName",
    width: MEMBER_COLUMN_WIDTH,
    fixed: "left",
    align: "center",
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
    align: "center",
    hint: t(`projectOverview.performance.hints.${props.kind}.${metric.key}`),
  };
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

/** 导出当前页签。导出接口未接入，点击后不发请求也不下载。 */
function handleExport(): void {
  return undefined;
}
</script>

<template>
  <div class="performance-table">
    <a-spin :spinning="loading">
      <DmAppTable
        row-key="memberId"
        :columns="columns"
        :data-source="rows"
        :pagination="false"
        :scroll="{ x: tableScrollX }"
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
          <a-button size="large" @click="handleExport">
            <template #icon><DownloadOutlined /></template>
            {{ t("projectOverview.performance.export") }}
          </a-button>
        </template>
        <template #headerCell="{ column }">
          <span class="pt-head">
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
  justify-content: center;
  gap: 4px;
  width: 100%;
}

.pt-hint {
  color: var(--dm-text-3);
  cursor: help;
}

/* 通用表格按整页剩余高度收缩表体，这里改回按行撑开，否则总览页会把数据行压没。 */
.performance-table :deep(.dm-table) {
  height: auto;
  margin-top: 8px;
}

.performance-table :deep(.dm-table .ant-table-wrapper),
.performance-table :deep(.dm-table .ant-spin-nested-loading),
.performance-table :deep(.dm-table .ant-spin-container),
.performance-table :deep(.dm-table .ant-table),
.performance-table :deep(.dm-table .ant-table-container),
.performance-table :deep(.dm-table .ant-table-body) {
  flex: none;
  height: auto !important;
}

.performance-table :deep(.ant-table-thead > tr > th),
.performance-table :deep(.ant-table-tbody > tr > td) {
  text-align: center !important;
}

.performance-table :deep(.ant-table-thead > tr > th) {
  white-space: nowrap;
}
</style>
