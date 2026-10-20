<script setup lang="ts">
import { computed, h, ref } from "vue";
import { useI18n } from "vue-i18n";
import { DownloadOutlined } from "@ant-design/icons-vue";
import dayjs, { type Dayjs } from "dayjs";
import type { DmTableColumn } from "@/components/Table/types";
import DmAppTable from "@/components/Table/index.vue";
import CalculationRuleHint from "@/views/executive-dashboard/components/CalculationRuleHint.vue";
import {
  buildPerformanceWorkbook,
  type PerformanceExportColumn,
} from "../performance-export";

type PerformanceTab = "annotation" | "quality";
type PerformanceRow = Record<string, string | number> & { member: string };

const activeTab = ref<PerformanceTab>("annotation");
const performanceDateRange = ref<[Dayjs, Dayjs]>([
  dayjs().subtract(29, "day"),
  dayjs(),
]);
const { t } = useI18n();

/** 将列名和计算口径组合为可悬浮查看的表头，不改变表格原有文字层级。 */
function createColumnTitle(label: string, rule: string) {
  return h("span", { class: "project-performance__column-title" }, [
    h("span", label),
    h(CalculationRuleHint, { rule }),
  ]);
}

/** 统一生成固定宽度列，避免指标值或单位在绩效表中换行。 */
function createPerformanceColumn(
  label: string,
  dataIndex: string,
  rule: string,
  width = 140,
): DmTableColumn<PerformanceRow> {
  return {
    title: createColumnTitle(label, rule),
    titleDisplay: label,
    dataIndex,
    key: dataIndex,
    width,
    align: "center",
  };
}

const annotationExportUnits: Record<string, string> = {
  duration: "h",
  averageDuration: "m",
  efficiency: "样本/小时",
  repairDuration: "h",
  repairEfficiency: "样本/小时",
  repairAverageDuration: "m",
  passRate: "%",
  accuracy: "%",
};

const qualityExportUnits: Record<string, string> = {
  duration: "h",
  averageDuration: "m",
  efficiency: "样本/小时",
  repairDuration: "h",
  repairAverageDuration: "m",
  repairEfficiency: "样本/小时",
};

/** 从列表列定义生成导出列，确保中文字段名称和显示顺序保持一致。 */
function createExportColumns(
  columns: DmTableColumn<PerformanceRow>[],
  units: Record<string, string>,
): PerformanceExportColumn[] {
  return columns.flatMap((column) => {
    const key = typeof column.dataIndex === "string" ? column.dataIndex : "";
    const label =
      typeof column.titleDisplay === "string" ? column.titleDisplay : "";
    return key && label ? [{ key, label, unit: units[key] }] : [];
  });
}

/** 导出包含标注和审核两个 Sheet 的绩效工作簿。 */
function handleExport(): void {
  const workbook = buildPerformanceWorkbook([
    {
      name: "标注",
      columns: createExportColumns(
        annotationColumns.value,
        annotationExportUnits,
      ),
      rows: annotationRows,
    },
    {
      name: "审核",
      columns: createExportColumns(qualityColumns.value, qualityExportUnits),
      rows: qualityRows,
    },
  ]);
  const blob = new Blob([`\ufeff${workbook}`], {
    type: "application/vnd.ms-excel;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const [startDate, endDate] = performanceDateRange.value;
  link.download = `绩效明细_${startDate.format("YYYY-MM-DD")}_${endDate.format("YYYY-MM-DD")}.xls`;
  link.click();
  URL.revokeObjectURL(url);
}

const annotationRows: PerformanceRow[] = [
  {
    member: "张伟",
    sampleCount: 438,
    sampleTimes: 512,
    resultCount: 468,
    globalLabelCount: 1260,
    duration: "32.8h",
    averageDuration: "9.6m",
    efficiency: "13.4样本/小时",
    repairSampleCount: 42,
    repairSampleTimes: 57,
    repairDuration: "5.2h",
    repairEfficiency: "8.1样本/小时",
    repairAverageDuration: "7.4m",
    inspectedSampleCount: 401,
    qualityPassedCount: 353,
    passRate: "88.0%",
    accuracy: "94.6%",
  },
  {
    member: "李娜",
    sampleCount: 396,
    sampleTimes: 447,
    resultCount: 421,
    globalLabelCount: 1104,
    duration: "29.5h",
    averageDuration: "8.9m",
    efficiency: "13.4样本/小时",
    repairSampleCount: 38,
    repairSampleTimes: 49,
    repairDuration: "4.6h",
    repairEfficiency: "8.3样本/小时",
    repairAverageDuration: "7.3m",
    inspectedSampleCount: 358,
    qualityPassedCount: 319,
    passRate: "89.1%",
    accuracy: "95.2%",
  },
  {
    member: "王强",
    sampleCount: 352,
    sampleTimes: 401,
    resultCount: 379,
    globalLabelCount: 982,
    duration: "27.1h",
    averageDuration: "9.2m",
    efficiency: "13.0样本/小时",
    repairSampleCount: 31,
    repairSampleTimes: 43,
    repairDuration: "4.1h",
    repairEfficiency: "7.6样本/小时",
    repairAverageDuration: "7.9m",
    inspectedSampleCount: 321,
    qualityPassedCount: 281,
    passRate: "87.5%",
    accuracy: "93.9%",
  },
];

const qualityRows: PerformanceRow[] = [
  {
    member: "赵敏",
    sampleCount: 326,
    sampleTimes: 372,
    passedCount: 286,
    passedTimes: 314,
    rejectedCount: 40,
    rejectedTimes: 58,
    resultCount: 512,
    globalLabelCount: 904,
    duration: "21.4h",
    averageDuration: "3.9m",
    efficiency: "15.2样本/小时",
    repairSampleCount: 36,
    repairSampleTimes: 42,
    repairDuration: "3.8h",
    repairAverageDuration: "6.3m",
    repairEfficiency: "9.5样本/小时",
  },
  {
    member: "陈晨",
    sampleCount: 294,
    sampleTimes: 338,
    passedCount: 261,
    passedTimes: 282,
    rejectedCount: 33,
    rejectedTimes: 56,
    resultCount: 467,
    globalLabelCount: 816,
    duration: "19.6h",
    averageDuration: "4.0m",
    efficiency: "15.0样本/小时",
    repairSampleCount: 29,
    repairSampleTimes: 35,
    repairDuration: "3.1h",
    repairAverageDuration: "6.4m",
    repairEfficiency: "9.4样本/小时",
  },
  {
    member: "刘洋",
    sampleCount: 271,
    sampleTimes: 308,
    passedCount: 238,
    passedTimes: 255,
    rejectedCount: 33,
    rejectedTimes: 53,
    resultCount: 429,
    globalLabelCount: 758,
    duration: "18.2h",
    averageDuration: "4.0m",
    efficiency: "14.9样本/小时",
    repairSampleCount: 25,
    repairSampleTimes: 32,
    repairDuration: "2.8h",
    repairAverageDuration: "6.7m",
    repairEfficiency: "8.9样本/小时",
  },
];

const annotationColumns = computed<DmTableColumn<PerformanceRow>[]>(() => [
  {
    ...createPerformanceColumn("成员", "member", "绩效成员名称。", 110),
    fixed: "left",
  },
  createPerformanceColumn(
    "标注样本数",
    "sampleCount",
    "在标注节点提交的样本数量。",
  ),
  createPerformanceColumn(
    "标注样本次数",
    "sampleTimes",
    "在标注节点提交样本的次数。",
  ),
  createPerformanceColumn(
    "标注结果数",
    "resultCount",
    "新绘制的结果数，包括标注新增、审核修改新增和管理员编辑新增的结果。",
  ),
  createPerformanceColumn(
    "全局标签数",
    "globalLabelCount",
    "标注样本中包含的全局标签数量。",
  ),
  createPerformanceColumn("标注时长", "duration", "首次标注样本的总时长。"),
  createPerformanceColumn(
    "平均标注时长",
    "averageDuration",
    "首次标注样本的平均时长。",
  ),
  createPerformanceColumn(
    "标注效率",
    "efficiency",
    "标注样本的效率，返修时间也统计在内，n题/小时。",
  ),
  createPerformanceColumn(
    "返修样本数",
    "repairSampleCount",
    "驳回后修改提交的样本数量。",
  ),
  createPerformanceColumn(
    "返修样本次数",
    "repairSampleTimes",
    "驳回后返修提交样本的次数。",
  ),
  createPerformanceColumn(
    "返修时长",
    "repairDuration",
    "驳回后修改样本的累计时长。",
  ),
  createPerformanceColumn(
    "返修效率",
    "repairEfficiency",
    "返修样本的效率，n题/小时。",
  ),
  createPerformanceColumn(
    "返修平均时长",
    "repairAverageDuration",
    "驳回后修改样本的平均时长。",
  ),
  createPerformanceColumn(
    "被审核样本数",
    "inspectedSampleCount",
    "标注提交后，被审核的样本数量。",
  ),
  createPerformanceColumn(
    "审核通过样本数",
    "qualityPassedCount",
    "审核通过的样本数量。",
  ),
  createPerformanceColumn(
    "样本通过率",
    "passRate",
    "审核通过样本的比例，审核通过样本数 / 被审核样本数。",
  ),
  createPerformanceColumn(
    "结果准确率",
    "accuracy",
    "被审核样本中标注结果准确的比例，正确结果 /（正确结果 + 错误结果 + 漏标）。",
  ),
]);

const qualityColumns = computed<DmTableColumn<PerformanceRow>[]>(() => [
  {
    ...createPerformanceColumn("成员", "member", "绩效成员名称。", 110),
    fixed: "left",
  },
  createPerformanceColumn(
    "审核题目数",
    "sampleCount",
    "审核标注提交的题目数量。",
  ),
  createPerformanceColumn(
    "审核题目次数",
    "sampleTimes",
    "审核题目的次数，包括通过、驳回。",
  ),
  createPerformanceColumn("通过题目数", "passedCount", "审核通过的题目数量。"),
  createPerformanceColumn(
    "通过题目次数",
    "passedTimes",
    "审核题目的通过次数，仅包括通过。",
  ),
  createPerformanceColumn(
    "驳回题目数",
    "rejectedCount",
    "审核驳回的题目数量。",
  ),
  createPerformanceColumn(
    "驳回题目次数",
    "rejectedTimes",
    "审核题目的驳回次数，仅包括驳回。",
  ),
  createPerformanceColumn(
    "审核标签结果数",
    "resultCount",
    "审核题目数包含的结果数量。",
  ),
  createPerformanceColumn(
    "审核全局标签数",
    "globalLabelCount",
    "审核题目中包含的全局标签数量。",
  ),
  createPerformanceColumn("审核时长", "duration", "审核题目数消耗的有效时长。"),
  createPerformanceColumn(
    "审核平均时长",
    "averageDuration",
    "首次审核题目的平均时长。",
  ),
  createPerformanceColumn(
    "审核效率",
    "efficiency",
    "审核题目的效率，复审时间也统计在内，n题/小时。",
  ),
  createPerformanceColumn(
    "复审题目数",
    "repairSampleCount",
    "驳回后复审的题目数量。",
  ),
  createPerformanceColumn(
    "复审题目次数",
    "repairSampleTimes",
    "审核题目的复审次数，仅包括复审。",
  ),
  createPerformanceColumn(
    "复审时长",
    "repairDuration",
    "驳回后复审的累计时长。",
  ),
  createPerformanceColumn(
    "复审平均时长",
    "repairAverageDuration",
    "驳回后复审题目的平均时长。",
  ),
  createPerformanceColumn(
    "复审效率",
    "repairEfficiency",
    "复审题目的效率，n题/小时。",
  ),
]);

const activeColumns = computed(() =>
  activeTab.value === "annotation"
    ? annotationColumns.value
    : qualityColumns.value,
);
const activeRows = computed(() =>
  activeTab.value === "annotation" ? annotationRows : qualityRows,
);
</script>

<template>
  <section class="project-performance-overview">
    <div class="project-performance-overview__heading">
      <h2>{{ t("projectOverview.performance.title") }}</h2>
      <span>{{ t("projectOverview.performance.subtitle") }}</span>
    </div>
    <a-card class="project-performance-overview__card" :bordered="false">
      <a-tabs v-model:active-key="activeTab">
        <a-tab-pane
          key="annotation"
          :tab="t('projectOverview.performance.tabs.annotation')"
        />
        <a-tab-pane
          key="quality"
          :tab="t('projectOverview.performance.tabs.quality')"
        />
      </a-tabs>
      <DmAppTable
        :columns="activeColumns"
        :data-source="activeRows"
        row-key="member"
        :column-manager="true"
        :pagination="false"
        :scroll="{ x: 1800 }"
      >
        <template #titleTool>
          <a-range-picker
            v-model:value="performanceDateRange"
            :allow-clear="false"
            :placeholder="[
              t('projectOverview.performance.startDate'),
              t('projectOverview.performance.endDate'),
            ]"
            format="YYYY-MM-DD"
          />
          <a-tooltip :title="t('projectOverview.performance.export')">
            <a-button
              size="middle"
              :aria-label="t('projectOverview.performance.export')"
              @click="handleExport"
            >
              <template #icon><DownloadOutlined /></template>
              {{ t("projectOverview.performance.exportLabel") }}
            </a-button>
          </a-tooltip>
        </template>
      </DmAppTable>
    </a-card>
  </section>
</template>

<style scoped lang="less">
.project-performance-overview {
  padding: 22px 24px 24px;
}
.project-performance-overview__heading {
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin-bottom: 18px;
}
.project-performance-overview__heading h2 {
  margin: 0;
  color: var(--dm-text);
  font-size: 20px;
}
.project-performance-overview__heading span {
  color: var(--dm-text-2);
  font-size: 12px;
}
.project-performance-overview__card {
  position: relative;
  border-radius: 6px;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 8px rgb(0 0 0 / 3%);
}
.project-performance-overview__card :deep(.dm-table__header) {
  position: absolute;
  z-index: 2;
  top: 18px;
  right: 24px;
  margin-bottom: 0;
}
.project-performance-overview__card :deep(.dm-table__content) {
  /* 在保持工具栏绝对定位不变的前提下，将表格整体上移 25px。 */
  margin-top: 3px;
}
.project-performance-overview__card :deep(.ant-tabs-nav) {
  /* Tab 视觉位置上移 20px，并同步收紧后续表格的流式占位。 */
  position: relative;
  top: -20px;
  margin-bottom: -4px;
  padding-right: 112px;
}
.project-performance-overview__card :deep(.ant-tabs-nav::before) {
  display: none;
}
.project-performance-overview__card :deep(.ant-tabs-nav-list) {
  align-items: center;
}
/* 绩效工具栏按钮与日期范围选择器保持同一高度，避免工具栏控件上下错位。 */
.project-performance-overview__card :deep(.dm-table__header .ant-btn) {
  height: 32px;
  min-height: 32px;
}
.project-performance-overview__card :deep(.ant-table-cell) {
  white-space: nowrap;
}
.project-performance__column-title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
</style>
