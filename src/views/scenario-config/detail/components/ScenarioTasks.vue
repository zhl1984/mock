<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  getScenarioTasksApi,
  type ScenarioTask,
  type ScenarioTaskStatistics,
  type ScenarioTasksQuery,
  type ScenarioTaskStatus,
  type ScenarioTaskType,
} from "@/api/scenario";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { useI18n } from "vue-i18n";
import { theme } from "ant-design-vue";
import {
  AppstoreFilled,
  CheckCircleFilled,
  DatabaseFilled,
  RobotFilled,
  ThunderboltFilled,
  SearchOutlined,
} from "@ant-design/icons-vue";
import DmTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import { readEnumFilterValues } from "@/components/Table/utils/enum-values";
import { formatDateTime, formatThousands } from "@/utils/format";
const route = useRoute();
const tasks = ref<ScenarioTask[]>([]);
const statistics = ref<ScenarioTaskStatistics | null>(null);
const loading = ref(false);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);
const query = ref<ScenarioTasksQuery>({});
let requestId = 0;

/** Fetch the current task page and ignore responses from earlier queries. */
async function loadTasks(): Promise<void> {
  const currentRequest = ++requestId;
  const id = Number(route.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    // 无效场景 ID 会使之前的请求失效，同时结束加载状态。
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const data = await getScenarioTasksApi(id, {
      ...query.value,
      pageNo: page.value,
      pageSize: pageSize.value,
      keyword: search.value,
    });
    if (currentRequest === requestId) {
      tasks.value = data.page.list;
      statistics.value = data.statistics;
      total.value = data.page.total;
    }
  } catch {
    // 接口层已提示请求错误，保留上次成功加载的数据。
    return;
  } finally {
    if (currentRequest === requestId) loading.value = false;
  }
}
/** Convert table controls into the task API's supported query fields. */
function handleTableFilter(value: DmTableQuery): void {
  page.value = value.pagination.current;
  pageSize.value = value.pagination.pageSize;
  query.value = {
    status: readEnumFilterValues(value.filters.status, taskStatuses),
    taskType: readEnumFilterValues(value.filters.type, taskTypes),
    sortField:
      value.sorter?.field === "samples"
        ? "sampleTotal"
        : value.sorter?.field === "progress"
          ? "progressPercent"
          : undefined,
    asc:
      value.sorter?.order === "ascend"
        ? true
        : value.sorter?.order === "descend"
          ? false
          : undefined,
  };
  void loadTasks();
}
/** Search all matching tasks from the first page. */
function handleSearch(): void {
  page.value = 1;
  void loadTasks();
}
const { t } = useI18n();
const { token } = theme.useToken();
const search = ref("");
const selectedTask = ref<ScenarioTask | null>(null);
watch(
  () => route.params.id,
  () => {
    tasks.value = [];
    statistics.value = null;
    selectedTask.value = null;
    page.value = 1;
    query.value = {};
    void loadTasks();
  },
  { immediate: true },
);
/** 打开所选任务记录的资源详情。 */
function handleViewTask(task: ScenarioTask): void {
  selectedTask.value = task;
}
/** 关闭详情仅清除所选记录，保留列表查询状态。 */
function handleCloseTask(): void {
  selectedTask.value = null;
}
// 描述字段按设计稿顺序展示，数值 0 原样保留。
const detailFields = computed(() => {
  const task = selectedTask.value;
  // 未选中任务时不渲染描述列表。
  if (!task) return [];
  return [
    { key: "listTitle", value: task.taskName },
    {
      key: "type",
      value: t(`scenarioDetail.tasksPage.types.${task.taskType}`),
    },
    { key: "project", value: task.projectName },
    { key: "operator", value: task.assigneeName ?? DEFAULT_EMPTY_TEXT },
    { key: "samples", value: task.sampleTotal },
    { key: "progress", value: `${task.progressPercent}%` },
    {
      key: "status",
      value: t(`scenarioDetail.tasksPage.statuses.${task.status}`),
    },
    { key: "deadline", value: formatDateTime(task.endAt) },
    { key: "createdAt", value: formatDateTime(task.createdAt) },
  ];
});
// 五项指标保持截图顺序，千分位使用项目已有格式化工具。
const metricIcons = {
  total: DatabaseFilled,
  pending: AppstoreFilled,
  running: ThunderboltFilled,
  completed: RobotFilled,
  risk: CheckCircleFilled,
};
const metrics = computed(() =>
  (Object.keys(metricIcons) as Array<keyof typeof metricIcons>).map((key) => ({
    key,
    label: t(`scenarioDetail.tasksPage.metrics.${key}`),
    value: formatThousands(
      {
        total: statistics.value?.taskCount,
        pending: statistics.value?.pendingCount,
        running: statistics.value?.runningCount,
        completed: statistics.value?.todayCompletedCount,
        risk: statistics.value?.riskCount,
      }[key] ?? 0,
      0,
    ),
    icon: metricIcons[key],
    unit: undefined,
  })),
);
// 筛选使用原始编码，标签与搜索使用翻译文案。
const statusColors: Record<ScenarioTaskStatus, string> = {
  PENDING: "default",
  IN_PROGRESS: "processing",
  COMPLETED: "success",
};
const taskStatuses = Object.keys(statusColors) as ScenarioTaskStatus[];
const taskTypes: ScenarioTaskType[] = ["ANNOTATION", "QUALITY"];
const statusOptions = computed(() =>
  taskStatuses.map((value) => ({
    value,
    label: t(`scenarioDetail.tasksPage.statuses.${value}`),
  })),
);
const typeOptions = computed(() =>
  taskTypes.map((value) => ({
    value,
    label: t(`scenarioDetail.tasksPage.types.${value}`),
  })),
);
/** Preserve raw fields for service filtering while supplying display values. */
const tableData = computed(() => {
  return tasks.value.map((task) => ({
    ...task,
    name: task.taskName,
    type: task.taskType,
    project: task.projectName,
    operator: task.assigneeName ?? DEFAULT_EMPTY_TEXT,
    samples: task.sampleTotal,
    progress: task.progressPercent,
    typeDisplay: t(`scenarioDetail.tasksPage.types.${task.taskType}`),
    statusDisplay: t(`scenarioDetail.tasksPage.statuses.${task.status}`),
    statusColor: statusColors[task.status],
    progressColor:
      task.progressPercent === 100
        ? token.value.colorSuccess
        : token.value.colorPrimary,
  }));
});
// 均分列宽沿用 DmTable 默认设置，两个数值列按原始数字排序。
const columns = computed<DmTableColumn<ScenarioTask>[]>(() => [
  {
    title: t("scenarioDetail.tasksPage.name"),
    key: "name",
    dataIndex: "name",
    className: "font-bold",
    ellipsis: true,
  },
  {
    title: t("scenarioDetail.tasksPage.type"),
    key: "type",
    dataIndex: "type",
    dmFilter: { type: "enum", options: typeOptions.value },
  },
  {
    title: t("scenarioDetail.tasksPage.project"),
    key: "project",
    dataIndex: "project",
    ellipsis: true,
  },
  {
    title: t("scenarioDetail.tasksPage.operator"),
    key: "operator",
    dataIndex: "operator",
  },
  {
    title: t("scenarioDetail.tasksPage.samples"),
    key: "samples",
    dataIndex: "samples",
    // 样本数是数量，表头和单元格右对齐，便于纵向比较。
    align: "right",
    sorter: true,
    customCell: () => ({ class: "st-samples-cell" }),
    customHeaderCell: () => ({ class: "st-samples-header" }),
  },
  {
    title: t("scenarioDetail.tasksPage.progress"),
    key: "progress",
    dataIndex: "progress",
    sorter: true,
  },
  {
    title: t("scenarioDetail.tasksPage.status"),
    key: "status",
    dataIndex: "status",
    dmFilter: { type: "enum", options: statusOptions.value },
  },
]);
// 静态列表使用前端分页，搜索变化时由公共表格自动回到第一页。
const pagination = computed(() => ({
  current: page.value,
  pageSize: pageSize.value,
  total: total.value,
  showSizeChanger: true,
}));
</script>

<template>
  <section class="scenario-tasks">
    <h2 class="font-xl font-bold m-0 m-b-24">
      {{ t("scenarioDetail.tasksPage.overviewTitle") }}
    </h2>
    <a-card
      class="st-overview"
      :bordered="false"
      :style="{ boxShadow: token.boxShadowTertiary }"
    >
      <div class="st-metrics">
        <div
          v-for="metric in metrics"
          :key="metric.key"
          class="st-metric flex-center gap-16"
        >
          <span class="st-metric-icon flex-center font-xl" aria-hidden="true"
            ><component :is="metric.icon"
          /></span>
          <div class="st-metric-copy">
            <div class="st-metric-label font-xs m-b-4">{{ metric.label }}</div>
            <div class="st-metric-value-row items-end gap-4">
              <span class="st-metric-value font-xxl">{{ metric.value }}</span>
              <span v-if="metric.unit" class="st-metric-unit font-xs">{{
                metric.unit
              }}</span>
            </div>
          </div>
        </div>
      </div>
    </a-card>

    <section
      class="st-list-section"
      :style="{ boxShadow: token.boxShadowTertiary }"
    >
      <DmTable
        row-key="id"
        :table-title="t('scenarioDetail.tasksPage.listTitle')"
        :columns="columns"
        :data-source="tableData"
        mode="service"
        :loading="loading"
        :scroll="{ x: 1400 }"
        :pagination="pagination"
        @filter="handleTableFilter"
      >
        <template #titleTool>
          <a-input
            v-model:value="search"
            class="st-search"
            size="large"
            allow-clear
            :placeholder="t('scenarioDetail.tasksPage.searchPlaceholder')"
            :aria-label="t('scenarioDetail.tasksPage.searchPlaceholder')"
            @press-enter="handleSearch"
            @change="handleSearch"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
        </template>
        <template #emptyText
          ><a-empty :description="t('scenarioDetail.tasksPage.empty')"
        /></template>
        <template #bodyCell="{ column, record }">
          <a-button
            v-if="column.key === 'name'"
            type="link"
            class="st-name font-bold"
            :title="record.name"
            @click="handleViewTask(record)"
            ><span class="st-name-text">{{ record.name }}</span></a-button
          >
          <span v-else-if="column.key === 'type'">{{
            record.typeDisplay
          }}</span>
          <div
            v-else-if="column.key === 'progress'"
            class="st-progress items-center gap-8"
          >
            <a-progress
              :percent="record.progress"
              :show-info="false"
              :stroke-color="record.progressColor"
              size="small"
            />
            <span
              class="st-percent font-xs"
              :style="
                record.progress === 100
                  ? { color: record.progressColor }
                  : undefined
              "
              >{{ record.progress }}%</span
            >
          </div>
          <a-tag
            v-else-if="column.key === 'status'"
            :color="record.statusColor"
            >{{ record.statusDisplay }}</a-tag
          >
        </template>
      </DmTable>
    </section>
    <a-drawer
      :open="selectedTask !== null"
      :title="t('scenarioDetail.tasksPage.detailTitle')"
      placement="right"
      width="min(520px, 100vw)"
      :body-style="{ padding: '24px' }"
      @close="handleCloseTask"
    >
      <a-descriptions
        v-if="selectedTask"
        class="st-detail-fields"
        bordered
        :column="1"
      >
        <a-descriptions-item
          v-for="field in detailFields"
          :key="field.key"
          :label="t(`scenarioDetail.tasksPage.${field.key}`)"
          >{{ field.value }}</a-descriptions-item
        >
      </a-descriptions>
    </a-drawer>
  </section>
</template>

<style scoped lang="less">
/* 列表固定可用高度，表头与分页由 DmTable 固定，表体内部滚动。 */
.scenario-tasks {
  min-width: 0;
}
.st-overview,
.st-list-section {
  background: var(--dm-bg-container);
}
.st-overview :deep(.ant-card-body) {
  padding: 20px;
}
.st-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;
  min-height: 96px;
}
.st-metric {
  min-width: 0;
  min-height: 56px;
}
.st-metric + .st-metric {
  border-left: 1px solid var(--dm-border-2);
}
.st-metric-icon {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 7px solid var(--dm-bg-layout);
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.st-metric-copy {
  min-width: 0;
}
.st-metric-label {
  color: var(--dm-text);
}
.st-metric-value-row {
  display: flex;
}
.st-metric-value {
  line-height: 1;
  font-weight: 400;
}
.st-metric-unit {
  padding-bottom: 1px;
  color: var(--dm-text-3);
  line-height: 1;
  font-weight: 600;
}
.st-list-section {
  margin-top: 24px;
  padding: 20px;
  border-radius: 8px;
}

.st-list-section {
  height: max(460px, calc(100vh - 392px));
}
.st-search {
  width: 240px;
  height: 40px;
}
/* 全局排序标题默认靠左，样本数列把标题和排序图标一起靠右。 */
.scenario-tasks :deep(.st-samples-cell),
.scenario-tasks :deep(.st-samples-header) {
  text-align: right;
}
.scenario-tasks :deep(.st-samples-header) .ant-table-column-sorters {
  justify-content: flex-end;
}
.st-name {
  max-width: 100%;
  height: auto;
  padding: 0;
  overflow: hidden;
  text-align: left;
}
/* 省略号作用于按钮内的文字节点，避免 flex 按钮只裁切文字。 */
.st-name-text {
  display: block;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
/* 与数据资产详情保持同样的标签宽度和长文本换行规则。 */
.st-detail-fields :deep(.ant-descriptions-view table) {
  table-layout: fixed;
}
.st-detail-fields :deep(.ant-descriptions-item-label) {
  width: 120px;
}
.st-detail-fields :deep(.ant-descriptions-item-content) {
  overflow-wrap: anywhere;
}
/* 百分比单独展示，完成状态仍使用数值而非勾选图标。 */
.st-progress {
  display: flex;
}
.st-progress :deep(.ant-progress) {
  flex: 1;
  min-width: 0;
  margin: 0;
}
.st-percent {
  min-width: 34px;
  white-space: nowrap;
}
/* 窄屏指标换行，表格继续使用横向滚动而不挤压字段。 */
@media (max-width: 900px) {
  .st-metrics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 0;
  }
  .st-metric:nth-child(4) {
    border-left: none;
  }
}
@media (max-width: 600px) {
  .st-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .st-metric:nth-child(3),
  .st-metric:nth-child(5) {
    border-left: none;
  }
  .st-metric:nth-child(4) {
    border-left: 1px solid var(--dm-border-2);
  }
  .st-search {
    width: 180px;
  }
  .st-list-section {
    padding: 12px;
  }
  .st-list-section :deep(.dm-table__header) {
    flex-wrap: wrap;
  }
}
</style>
