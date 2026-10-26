<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { SearchOutlined } from "@ant-design/icons-vue";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import { formatThousands } from "@/utils/format";
import { getTaskStatisticsApi, type TaskStatistics } from "@/api/task";
import type { TaskWorkItem, TaskWorkStatus, TaskWorkType } from "./types";
import { DEFAULT_PROJECT_TASKS } from "./mock";

const props = defineProps<{
  /**
   * 项目业务编码：未传入 overview 时作为统计接口的查询参数；
   * 与 overview 均未传入时组件展示空态（设计入口数据缺失场景）。
   */
  projectCode?: string;
  /**
   * 直传的统计数据（设计 mock 入口使用）：传入后组件跳过统计接口，
   * 不发请求；真实入口不传，由组件按 projectCode 自行加载。
   */
  overview?: TaskStatistics;
  /**
   * 任务列表数据（设计用 mock 列表）：不传时使用组件内置默认列表；
   * 任务列表接口就绪前两个入口共用同一份设计数据，仅操作栏存在差异。
   */
  tasks?: TaskWorkItem[];
}>();

const { t } = useI18n();

// 统计加载与失败状态仅作用于真实接口模式；overview 直传时保持恒定值。
const statisticsLoading = ref(false);
const statisticsFailed = ref(false);
const fetchedStatistics = shallowRef<TaskStatistics>();
let statisticsRequestSeq = 0;

/** 实际渲染的统计数据：直传优先，否则使用接口加载结果。 */
const statistics = computed(() => props.overview ?? fetchedStatistics.value);

// 组件既无直传数据也无查询编码时进入空态（任务管理设计入口数据缺失场景）。
const showEmpty = computed(() => !props.overview && !props.projectCode);

/** 按项目编码加载统计数据；过期响应（期间切换项目）直接丢弃。 */
async function loadStatistics(): Promise<void> {
  if (!props.projectCode) return;
  const requestSeq = ++statisticsRequestSeq;
  statisticsLoading.value = true;
  statisticsFailed.value = false;
  try {
    const result = await getTaskStatisticsApi(props.projectCode);
    if (requestSeq === statisticsRequestSeq) fetchedStatistics.value = result;
  } catch {
    // 失败时清空旧数据进入失败态，由展示区提供重试入口。
    if (requestSeq === statisticsRequestSeq) {
      fetchedStatistics.value = undefined;
      statisticsFailed.value = true;
    }
  } finally {
    if (requestSeq === statisticsRequestSeq) statisticsLoading.value = false;
  }
}

/** 统计加载失败后的重试入口。 */
function handleStatisticsRetry(): void {
  void loadStatistics();
}

// 切换项目编码时重新加载统计，避免残留上一项目的数据。
watch(
  () => props.projectCode,
  () => {
    if (!props.overview) void loadStatistics();
  },
);

onMounted(() => {
  if (!props.overview) void loadStatistics();
});

// 任务状态环形图的固定顺序与配色；标签、筛选与图例共用同一组状态定义。
const statusOrder: TaskWorkStatus[] = ["pending", "inProgress", "completed"];
const statusColors: Record<TaskWorkStatus, string> = {
  pending: "#f5a623",
  inProgress: "#1677ff",
  completed: "#52c41a",
};
const statusTagClasses: Record<TaskWorkStatus, string> = {
  pending: "dm-tag-4",
  inProgress: "dm-tag-2",
  completed: "dm-tag-3",
};

/** 返回任务状态对应标签类名；插槽记录类型宽泛，先收窄再索引避免隐式 any。 */
function getStatusTagClass(status: unknown): string {
  return typeof status === "string" && status in statusTagClasses
    ? statusTagClasses[status as TaskWorkStatus]
    : "";
}

/** 环形图中心任务总数：三种状态数量求和。 */
const taskTotal = computed(
  () =>
    (statistics.value?.sampleStatistics.pendingCount ?? 0) +
    (statistics.value?.sampleStatistics.inProgressCount ?? 0) +
    (statistics.value?.sampleStatistics.completedCount ?? 0),
);

/** 环形图展示三种任务状态，中心显示任务总数。 */
const statusChartOption = computed<EChartsOption>(() => ({
  tooltip: { trigger: "item" },
  legend: { show: false },
  series: [
    {
      type: "pie",
      radius: ["62%", "82%"],
      center: ["50%", "50%"],
      avoidLabelOverlap: true,
      label: {
        show: true,
        position: "center",
        formatter: `{value|${taskTotal.value}}\n{label|${t("taskManagement.projectTask.statistics.taskTotal")}}`,
        rich: {
          value: { fontSize: 24, fontWeight: 600, lineHeight: 34 },
          label: { color: "#8c8c8c", fontSize: 12, lineHeight: 20 },
        },
      },
      data: statusOrder.map((status) => ({
        name: t(`taskManagement.projectTask.status.${status}`),
        value: statistics.value?.sampleStatistics[`${status}Count`] ?? 0,
        itemStyle: { color: statusColors[status] },
      })),
    },
  ],
}));

/** 数据总量模块的五项指标：标签与数值按设计稿顺序集中维护。 */
const dataMetrics = computed(() => {
  const data = statistics.value?.dataStatistics;
  return [
    {
      key: "completed",
      label: t("taskManagement.projectTask.statistics.completed"),
      value: data?.completedCount ?? 0,
    },
    {
      key: "pending",
      label: t("taskManagement.projectTask.statistics.pending"),
      value: data?.pendingCount ?? 0,
    },
    {
      key: "annotating",
      label: t("taskManagement.projectTask.statistics.annotating"),
      value: data?.annotatingCount ?? 0,
    },
    {
      key: "reviewing",
      label: t("taskManagement.projectTask.statistics.reviewing"),
      value: data?.reviewingCount ?? 0,
    },
    {
      key: "unfinished",
      label: t("taskManagement.projectTask.statistics.unfinished"),
      value: data?.unfinishedCount ?? 0,
    },
  ];
});

/** 占比换算为百分数并保留 1 位小数；总量为 0 时返回 0，避免除零。 */
function toRatioPercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

/** 整体生产进度（已完成/数据总量）的进度条百分数。 */
const progressPercent = computed(() =>
  toRatioPercent(
    statistics.value?.dataStatistics.completedCount ?? 0,
    statistics.value?.dataStatistics.totalCount ?? 0,
  ),
);

/** 进度条下方的两个百分数：左为已完成比例，右为未完成比例。 */
const completedRatioPercent = computed(() => progressPercent.value);
const unfinishedRatioPercent = computed(() =>
  toRatioPercent(
    statistics.value?.dataStatistics.unfinishedCount ?? 0,
    statistics.value?.dataStatistics.totalCount ?? 0,
  ),
);

/** 日产量采用平滑折线和浅色面积，坐标轴范围随统计数据自适应。 */
const productionChartOption = computed<EChartsOption>(() => ({
  tooltip: { trigger: "axis" },
  grid: { left: 8, right: 12, top: 16, bottom: 4, containLabel: true },
  xAxis: {
    type: "category",
    boundaryGap: false,
    data: statistics.value?.dailyProduction.map((point) => point.date) ?? [],
  },
  yAxis: { type: "value", min: 0, splitNumber: 4 },
  series: [
    {
      type: "line",
      smooth: true,
      symbol: "circle",
      symbolSize: 6,
      itemStyle: { color: "#1677ff" },
      lineStyle: { width: 2, color: "#1677ff" },
      areaStyle: { color: "rgba(22, 119, 255, 0.1)" },
      data:
        statistics.value?.dailyProduction.map(
          (point) => point.completedCount,
        ) ?? [],
    },
  ],
}));

// 任务列表（设计用 mock 数据）的搜索、筛选与分页状态。
const keyword = ref("");
const pagination = reactive({ current: 1, pageSize: 10 });
const selectedFilters = ref<Record<string, unknown>>({});

/** 实际渲染的任务列表：未传入 tasks 时使用组件内置默认列表。 */
const taskList = computed(() => props.tasks ?? DEFAULT_PROJECT_TASKS);

/** 类型筛选与表格标签共用统一国际化选项。 */
const typeFilterOptions = computed(() =>
  (["annotation", "review"] as TaskWorkType[]).map((value) => ({
    value,
    text: t(`taskManagement.projectTask.type.${value}`),
  })),
);

/** 状态筛选、标签与图例共用同一组状态定义。 */
const statusFilterOptions = computed(() =>
  statusOrder.map((value) => ({
    value,
    text: t(`taskManagement.projectTask.status.${value}`),
  })),
);

const columns = computed<DmTableColumn<TaskWorkItem>[]>(() => [
  {
    title: t("taskManagement.projectTask.table.name"),
    dataIndex: "name",
    key: "name",
    className: "font-bold",
    width: 280,
  },
  {
    title: t("taskManagement.projectTask.table.type"),
    dataIndex: "type",
    key: "type",
    width: 140,
    filters: typeFilterOptions.value,
    filterMultiple: true,
  },
  {
    title: t("taskManagement.projectTask.table.status"),
    dataIndex: "status",
    key: "status",
    width: 140,
    filters: statusFilterOptions.value,
    filterMultiple: true,
  },
  {
    title: t("taskManagement.projectTask.table.sampleCount"),
    dataIndex: "sampleCount",
    key: "sampleCount",
    width: 140,
    align: "right",
    customRender: ({ record }) => formatThousands(record.sampleCount, 0),
  },
  {
    title: t("taskManagement.projectTask.table.submittedCount"),
    dataIndex: "submittedCount",
    key: "submittedCount",
    width: 140,
    align: "right",
    customRender: ({ record }) => formatThousands(record.submittedCount, 0),
  },
  {
    title: t("taskManagement.projectTask.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 120,
    fixed: "right",
  },
]);

/** 原生菜单按列提供选中值，先过滤完整列表再分页。 */
const displayedTasks = computed(() => {
  const normalizedKeyword = keyword.value.trim().toLocaleLowerCase();
  return taskList.value.filter((task) => {
    const matchesName = task.name
      .toLocaleLowerCase()
      .includes(normalizedKeyword);
    return (
      matchesName &&
      (["type", "status"] as const).every((field) => {
        const selected = selectedFilters.value[field];
        // 清空选项表示该列不限制，列内多选取并集、列间取交集。
        return (
          !Array.isArray(selected) ||
          !selected.length ||
          selected.includes(task[field])
        );
      })
    );
  });
});

/** 页面承接本地分页，避免原生筛选值进入自定义 dmFilter 协议。 */
const pagedTasks = computed(() =>
  displayedTasks.value.slice(
    (pagination.current - 1) * pagination.pageSize,
    pagination.current * pagination.pageSize,
  ),
);
const tablePagination = computed(() => ({
  ...pagination,
  total: displayedTasks.value.length,
}));

/** 搜索条件变化后回到第一页，防止当前页在结果范围之外。 */
function handleSearch(): void {
  pagination.current = 1;
}

/** 原生筛选变化时回到第一页，翻页时保留已选的类型和状态。 */
function handleFilter(query: DmTableQuery): void {
  const changed =
    JSON.stringify(selectedFilters.value) !== JSON.stringify(query.filters);
  selectedFilters.value = query.filters;
  pagination.current = changed ? 1 : query.pagination.current;
  pagination.pageSize = query.pagination.pageSize;
}
</script>

<template>
  <main class="project-task-view">
    <!-- 无数据来源（既无直传统计也无项目编码）时展示空态。 -->
    <a-empty
      v-if="showEmpty"
      class="ptv-empty"
      :description="t('taskManagement.projectTask.emptyProject')"
    />
    <template v-else>
      <!-- 统计区：仅真实接口模式存在加载与失败态；失败提供重试。 -->
      <div v-if="statisticsLoading" class="ptv-state">
        <a-spin />
      </div>
      <a-result
        v-else-if="statisticsFailed"
        class="ptv-state"
        status="warning"
        :title="t('taskManagement.projectTask.feedback.statisticsFailed')"
      >
        <template #extra>
          <a-button @click="handleStatisticsRetry">{{
            t("projectManagement.modal.retry")
          }}</a-button>
        </template>
      </a-result>
      <section v-else class="ptv-overview">
        <article class="ptv-panel">
          <h2 class="font-md">
            {{ t("taskManagement.projectTask.statistics.task") }}
          </h2>
          <div class="ptv-status-body">
            <DmCharts class="ptv-status-chart" :option="statusChartOption" />
            <div class="ptv-status-legend">
              <div
                v-for="status in statusOrder"
                :key="status"
                class="ptv-legend-row"
              >
                <i :style="{ backgroundColor: statusColors[status] }" />
                <span>{{
                  t(`taskManagement.projectTask.status.${status}`)
                }}</span>
                <strong>{{
                  statistics?.sampleStatistics[`${status}Count`] ?? 0
                }}</strong>
              </div>
            </div>
          </div>
        </article>

        <article class="ptv-panel">
          <h2 class="font-md">
            {{ t("taskManagement.projectTask.statistics.data") }}
          </h2>
          <div class="ptv-data-total">
            <strong class="font-xxl">{{
              formatThousands(statistics?.dataStatistics.totalCount ?? 0, 0)
            }}</strong>
            <span>{{ t("taskManagement.projectTask.statistics.items") }}</span>
          </div>
          <!-- 五项数据指标按设计稿一行五列排布。 -->
          <div class="ptv-data-metrics">
            <div v-for="metric in dataMetrics" :key="metric.key">
              <span>{{ metric.label }}</span>
              <strong>{{ formatThousands(metric.value, 0) }}</strong>
            </div>
          </div>
          <!-- 整体生产进度：标题行右侧展示已完成/总量。 -->
          <div class="ptv-progress-header">
            <span>{{
              t("taskManagement.projectTask.statistics.progress")
            }}</span>
            <span>{{
              `${formatThousands(statistics?.dataStatistics.completedCount ?? 0, 0)} / ${formatThousands(statistics?.dataStatistics.totalCount ?? 0, 0)}`
            }}</span>
          </div>
          <a-progress :percent="progressPercent" :show-info="false" />
          <!-- 进度行下方两个百分数：左已完成比例、右未完成比例。 -->
          <div class="ptv-progress-ratio">
            <span>{{ `${completedRatioPercent}%` }}</span>
            <span>{{ `${unfinishedRatioPercent}%` }}</span>
          </div>
        </article>

        <article class="ptv-panel ptv-panel--trend">
          <h2 class="font-md">
            {{ t("taskManagement.projectTask.statistics.daily") }}
          </h2>
          <DmCharts
            class="ptv-production-chart"
            :option="productionChartOption"
          />
        </article>
      </section>

      <!-- 任务列表：设计用 mock 数据，操作栏内容由使用方通过插槽定制。 -->
      <section class="ptv-task-list">
        <DmAppTable
          row-key="id"
          :table-title="t('taskManagement.projectTask.table.title')"
          :columns="columns"
          :data-source="pagedTasks"
          mode="service"
          :pagination="tablePagination"
          :scroll="{ x: 960 }"
          @filter="handleFilter"
        >
          <template #titleTool>
            <DmInput
              v-model:value="keyword"
              class="ptv-search"
              :placeholder="t('taskManagement.projectTask.searchPlaceholder')"
              size="large"
              allow-clear
              @clear="handleSearch"
              @press-enter="handleSearch"
            >
              <template #prefix><SearchOutlined /></template>
            </DmInput>
          </template>
          <template #emptyText>
            <a-empty :description="t('components.table.empty')" />
          </template>
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'type'">
              {{ t(`taskManagement.projectTask.type.${record.type}`) }}
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :class="getStatusTagClass(record.status)">
                {{ t(`taskManagement.projectTask.status.${record.status}`) }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'actions'">
              <div class="table-actions">
                <slot name="actions" :record="record" />
              </div>
            </template>
          </template>
        </DmAppTable>
      </section>
    </template>
  </main>
</template>

<style scoped lang="less">
.project-task-view {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  gap: 16px;
  overflow: hidden;
}

.ptv-overview {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: minmax(280px, 0.85fr) minmax(300px, 1fr) minmax(
      360px,
      1.2fr
    );
  gap: 16px;
}

.ptv-panel,
.ptv-task-list,
.ptv-empty,
.ptv-state {
  box-sizing: border-box;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.ptv-panel {
  min-width: 0;
  min-height: 264px;
  padding: 20px;
}

.ptv-panel h2 {
  margin: 0;
  color: var(--dm-text);
  font-weight: 600;
}

.ptv-status-body {
  display: flex;
  height: 190px;
  align-items: center;
  justify-content: space-around;
}

.ptv-status-chart {
  width: 150px;
  height: 150px;
  flex: 0 0 150px;
}

.ptv-status-legend {
  min-width: 116px;
}

.ptv-legend-row {
  display: grid;
  grid-template-columns: 8px minmax(56px, 1fr) 24px;
  align-items: center;
  gap: 8px;
  margin: 14px 0;
  color: var(--dm-text-2);
}

.ptv-legend-row i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.ptv-legend-row strong {
  color: var(--dm-text);
  text-align: right;
}

.ptv-data-total {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 14px 0 12px;
  color: var(--dm-text-2);
}

.ptv-data-total strong {
  color: var(--dm-text);
}

/* 数据总量五项指标：一行五列，标签在上、数值在下。 */
.ptv-data-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.ptv-data-metrics span {
  display: block;
  color: var(--dm-text-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ptv-data-metrics strong {
  color: var(--dm-text);
}

/* 整体生产进度标题行：左侧固定文案，右侧已完成/总量。 */
.ptv-progress-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 14px 0 6px;
  color: var(--dm-text-2);
}

/* 进度行下方百分数：左已完成比例、右未完成比例。 */
.ptv-progress-ratio {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  color: var(--dm-text-2);
}

.ptv-production-chart {
  height: 200px;
  margin-top: 8px;
}

.ptv-task-list {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  padding: 20px;
  overflow: hidden;
}

.ptv-search {
  width: min(360px, 100%);
}

.ptv-empty {
  min-height: 360px;
  padding-top: 100px;
}

.ptv-state {
  min-height: 240px;
  padding-top: 60px;
}

.table-actions {
  display: flex;
  white-space: nowrap;
}

@media (max-width: 1100px) {
  .project-task-view {
    overflow-y: auto;
  }

  .ptv-overview {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .ptv-panel--trend {
    grid-column: 1 / -1;
  }
}

@media (max-width: 700px) {
  .ptv-overview {
    grid-template-columns: 1fr;
  }

  .ptv-panel--trend {
    grid-column: auto;
  }

  .ptv-task-list {
    min-height: 360px;
    padding: 12px;
  }
}
</style>
