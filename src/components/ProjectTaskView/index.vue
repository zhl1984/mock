<script setup lang="ts">
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, onMounted, reactive, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { InfoCircleOutlined, SearchOutlined } from "@ant-design/icons-vue";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import DmAppTable from "@/components/Table/index.vue";
import type {
  DmTableColumn,
  DmFilterOption,
  DmTableQuery,
} from "@/components/Table/types";
import { formatThousands } from "@/utils/format";
import {
  getTaskListApi,
  getTaskStatisticsApi,
  type TaskStatistics,
  type TaskWorkItem,
  type TaskWorkStatus,
  type TaskWorkType,
} from "@/api/task";

const props = defineProps<{
  /**
   * 项目业务编码：任务统计与任务列表均按该编码查询真实接口；
   * 未传入时组件展示空态（使用方数据缺失场景）。
   */
  projectCode?: string;
  /**
   * 是否请求后端计算任务操作权限（checkPermissions=true）：任务管理入口
   * 传 true，行内 permissions 按当前用户返回；项目管理入口不传，后端
   * 不返回权限字段（前端按状态兜底）。
   */
  checkPermissions?: boolean;
}>();

const { t } = useI18n();

// 统计加载状态；列表加载独立进行，互不阻断。
const statisticsLoading = ref(false);
const fetchedStatistics = shallowRef<TaskStatistics>();
let statisticsRequestSeq = 0;

/** 实际渲染的统计数据。 */
const statistics = computed(() => fetchedStatistics.value);

// 组件未获得项目编码时进入空态，避免对空编码发起无效请求。
const showEmpty = computed(() => !props.projectCode);

/** 按项目编码加载统计数据；过期响应（期间切换项目）直接丢弃。 */
async function loadStatistics(): Promise<void> {
  if (!props.projectCode) return;
  const requestSeq = ++statisticsRequestSeq;
  statisticsLoading.value = true;
  try {
    const result = await getTaskStatisticsApi(props.projectCode);
    if (requestSeq === statisticsRequestSeq) fetchedStatistics.value = result;
  } catch (error) {
    // 失败仅弹出错误提示，保留上次成功数据（首次展示 0 值兜底），不用占位组件填充统计区。
    if (requestSeq === statisticsRequestSeq) {
      message.error(
        error instanceof Error
          ? error.message
          : t("taskManagement.projectTask.feedback.statisticsFailed"),
      );
    }
  } finally {
    if (requestSeq === statisticsRequestSeq) statisticsLoading.value = false;
  }
}

// 任务列表（真实接口 /task）的服务端分页、搜索与筛选状态。
const taskLoading = ref(false);
const taskList = ref<TaskWorkItem[]>([]);
let taskRequestSeq = 0;
const taskPagination = reactive({ current: 1, pageSize: 10, total: 0 });
const keyword = ref("");
const selectedStatus = ref<TaskWorkStatus>();
const selectedType = ref<TaskWorkType>();
// 排序始终保存为对象，清空时使用空对象。
const tableSorter = ref<NonNullable<DmTableQuery["sorter"]>>({});

/** 按当前搜索与筛选条件分页加载任务列表；过期响应（期间切换项目）直接丢弃。 */
async function loadTaskList(): Promise<void> {
  if (!props.projectCode) return;
  const requestSeq = ++taskRequestSeq;
  taskLoading.value = true;
  try {
    const result = await getTaskListApi({
      projectCode: props.projectCode,
      ...(tableSorter.value.field && tableSorter.value.order
        ? {
            sortField: tableSorter.value.field,
            ascSort: tableSorter.value.order === "ascend",
          }
        : {}),
      pageNo: taskPagination.current,
      pageSize: taskPagination.pageSize,
      // 权限计算由使用方按入口决定（任务管理开启、项目管理不携带）。
      ...(props.checkPermissions ? { checkPermissions: true } : {}),
      // 服务端搜索与筛选；业务枚举由 API 层转换为后端编码。
      ...(keyword.value.trim() ? { keyword: keyword.value.trim() } : {}),
      ...(selectedStatus.value ? { status: selectedStatus.value } : {}),
      ...(selectedType.value ? { taskType: selectedType.value } : {}),
    });
    if (requestSeq === taskRequestSeq) {
      taskList.value = result.list;
      taskPagination.total = result.total;
    }
  } catch (error) {
    // 失败时清空当前页数据并提示；错误消息优先使用业务层返回。
    if (requestSeq === taskRequestSeq) {
      taskList.value = [];
      taskPagination.total = 0;
      message.error(
        error instanceof Error
          ? error.message
          : t("taskManagement.projectTask.feedback.listFailed"),
      );
    }
  } finally {
    if (requestSeq === taskRequestSeq) taskLoading.value = false;
  }
}

// 任务状态环形图的固定顺序与配色；标签、筛选与图例共用同一组状态定义。
const statusOrder: TaskWorkStatus[] = ["pending", "inProgress", "completed"];
const statusColors: Record<TaskWorkStatus, string> = {
  pending: "#d9d9d9",
  inProgress: "#1677ff",
  completed: "#52c41a",
};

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

/** 图例中各状态占任务总数的百分比（保留 1 位小数；总数为 0 时 0%）。 */
function getStatusPercent(status: TaskWorkStatus): string {
  return `${toRatioPercent(
    statistics.value?.sampleStatistics[`${status}Count`] ?? 0,
    taskTotal.value,
  )}%`;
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

/** 日生产量采用平滑折线和浅色面积，坐标轴范围随统计数据自适应。 */
const productionChartOption = computed<EChartsOption>(() => ({
  tooltip: {
    trigger: "axis",
    // 浅色悬浮卡片（设计稿样式）：白色圆角卡片、深色文字；全局默认为深色，这里按卡片覆盖。
    backgroundColor: "#fff",
    borderWidth: 0,
    padding: [10, 14],
    textStyle: { color: "rgba(0, 0, 0, 0.88)", fontSize: 12 },
    extraCssText: "box-shadow: 0 6px 16px rgba(0, 0, 0, 0.08);",
    formatter: (params) => {
      const items = Array.isArray(params) ? params : [params];
      const title = String(items[0]?.name ?? "");
      // 行内结构：色点 + 系列名（灰）+ 数值（加粗右对齐），与设计稿一致。
      const rows = items
        .map((item) => {
          const value = Array.isArray(item.value) ? item.value[1] : item.value;
          const display =
            typeof value === "number"
              ? formatThousands(value, 0)
              : DEFAULT_EMPTY_TEXT;
          return [
            '<div style="display:flex;align-items:center;gap:8px;margin-top:8px;min-width:150px;">',
            item.marker ?? "",
            `<span style="color:rgba(0,0,0,0.45)">${item.seriesName ?? ""}</span>`,
            `<span style="margin-left:auto;font-weight:600">${display}</span>`,
            "</div>",
          ].join("");
        })
        .join("");
      return title ? `${title}${rows}` : "";
    },
  },
  grid: { left: 8, right: 12, top: 16, bottom: 4, containLabel: true },
  xAxis: {
    type: "category",
    boundaryGap: false,
    data: statistics.value?.dailyProduction.map((point) => point.date) ?? [],
    axisLabel: {
      // 日期全部左对齐，从刻度向右展开。
      // 末个日期贴在右边缘，左对齐后必然超出画布，轴上不再显示；悬浮仍能看到该日。
      align: "left",
      alignMinLabel: "left",
      showMaxLabel: false,
    },
  },
  // 横向网格线使用虚线，与设计稿一致。
  yAxis: {
    type: "value",
    min: 0,
    splitNumber: 4,
    splitLine: { lineStyle: { type: "dashed" } },
  },
  series: [
    {
      // 系列名称用于坐标轴悬浮提示；卡片内 HTML 图例共用同一文案。
      name: t("taskManagement.projectTask.statistics.daily"),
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

/** 类型筛选项（服务端单选）与表格标签共用统一国际化文案。 */
const typeFilterOptions = computed<DmFilterOption[]>(() =>
  (["annotation", "review"] as TaskWorkType[]).map((value) => ({
    value,
    label: t(`taskManagement.projectTask.type.${value}`),
  })),
);

/** 状态筛选项（服务端单选）与标签共用同一组状态定义。 */
const statusFilterOptions = computed<DmFilterOption[]>(() =>
  statusOrder.map((value) => ({
    value,
    label: t(`taskManagement.projectTask.status.${value}`),
  })),
);

const columns = computed<DmTableColumn<TaskWorkItem>[]>(() => [
  {
    title: t("taskManagement.projectTask.table.name"),
    dataIndex: "name",
    key: "name",
    className: "font-bold",
    ellipsis: true,
    width: 220,
  },
  {
    title: t("taskManagement.projectTask.table.type"),
    dataIndex: "type",
    key: "type",
    width: 140,
    align: "left",
    dmFilter: {
      type: "enum",
      options: typeFilterOptions.value,
    },
  },
  {
    title: t("taskManagement.projectTask.table.status"),
    dataIndex: "status",
    key: "status",
    width: 140,
    align: "left",
    dmFilter: {
      type: "enum",
      options: statusFilterOptions.value,
    },
  },
  {
    title: t("taskManagement.projectTask.table.sampleCount"),
    dataIndex: "sampleCount",
    key: "sampleCount",
    width: 140,
    align: "left",
    sorter: true,
    customRender: ({ record }) => formatThousands(record.sampleCount, 0),
  },
  {
    // 列绑定真实字段 processedCount（当前已处理样本数），表头沿用「已提交」文案。
    title: t("taskManagement.projectTask.table.submittedCount"),
    dataIndex: "processedCount",
    key: "processedCount",
    width: 140,
    align: "left",
    sorter: true,
    customRender: ({ record }) => formatThousands(record.processedCount, 0),
  },
  {
    title: t("taskManagement.projectTask.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 130,
    fixed: "right",
  },
]);

/** 读取 dmFilter 单选值：筛选值可能以数组或单值形式回传，统一取首个。 */
function readFilterValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

/** 将表格筛选值收窄为指定业务枚举；未知值视为未筛选（全部）。 */
function parseEnumFilter<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | undefined {
  return typeof value === "string" &&
    (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/** 服务端搜索任务名称：回到第一页重新查询（回车或清除时触发）。 */
function handleSearch(): void {
  taskPagination.current = 1;
  void loadTaskList();
}

const tablePagination = computed(() => ({ ...taskPagination }));

/** 响应表格筛选与分页：类型/状态为服务端单选筛选，条件变化回到第一页重新查询。 */
function handleFilter(query: DmTableQuery): void {
  const nextType = parseEnumFilter(readFilterValue(query.filters.type), [
    "annotation",
    "review",
  ] as const);
  const nextStatus = parseEnumFilter(
    readFilterValue(query.filters.status),
    statusOrder,
  );
  // 字段和方向都参与比较，避免同方向切换列时漏发请求。
  const nextSorter =
    query.sorter?.field && query.sorter.order
      ? { field: query.sorter.field, order: query.sorter.order }
      : {};
  const sortChanged =
    nextSorter.field !== tableSorter.value.field ||
    nextSorter.order !== tableSorter.value.order;
  tableSorter.value = nextSorter;
  const nextCurrent = query.pagination.current ?? taskPagination.current;
  const nextPageSize = query.pagination.pageSize ?? taskPagination.pageSize;
  const filterChanged =
    nextType !== selectedType.value || nextStatus !== selectedStatus.value;
  const pageChanged =
    nextCurrent !== taskPagination.current ||
    nextPageSize !== taskPagination.pageSize;
  selectedType.value = nextType;
  selectedStatus.value = nextStatus;
  // 筛选条件变化时回到第一页，保证查询结果与条件一致。
  taskPagination.current = filterChanged || sortChanged ? 1 : nextCurrent;
  taskPagination.pageSize = nextPageSize;
  if (filterChanged || sortChanged || pageChanged) void loadTaskList();
}

/** 供使用方在行操作成功后刷新统计数据与任务列表（如领取、重新指派完成）。 */
function refresh(): void {
  void loadStatistics();
  void loadTaskList();
}
defineExpose({ refresh });

// 切换项目编码时复位查询状态并重新加载统计与列表，避免残留上一项目数据。
watch(
  () => props.projectCode,
  () => {
    taskPagination.current = 1;
    keyword.value = "";
    selectedStatus.value = undefined;
    selectedType.value = undefined;
    tableSorter.value = {};
    void loadStatistics();
    void loadTaskList();
  },
);

onMounted(() => {
  void loadStatistics();
  void loadTaskList();
});
</script>

<template>
  <main class="project-task-view">
    <!-- 无项目编码（使用方数据缺失）时展示空态。 -->
    <a-empty
      v-if="showEmpty"
      class="ptv-empty"
      :description="t('taskManagement.projectTask.emptyProject')"
    />
    <template v-else>
      <!-- 统计区：加载中仅覆盖统计面板；失败时弹出错误提示并保留现有数据。 -->
      <div v-if="statisticsLoading" class="ptv-state">
        <a-spin />
      </div>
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
                <span>{{ getStatusPercent(status) }}</span>
              </div>
            </div>
          </div>
        </article>

        <article class="ptv-panel">
          <h2 class="font-md">
            {{ t("taskManagement.projectTask.statistics.data") }}
          </h2>
          <div class="ptv-data-total">
            <strong class="font-xxxl">{{
              formatThousands(statistics?.dataStatistics.totalCount ?? 0, 0)
            }}</strong>
          </div>
          <!-- 五项数据指标按设计稿一行五列排布。 -->
          <div class="ptv-data-metrics">
            <div v-for="metric in dataMetrics" :key="metric.key">
              <span>{{ metric.label }}</span>
              <strong class="font-xxl">{{
                formatThousands(metric.value, 0)
              }}</strong>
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
          <!-- 图例用 HTML 实现以便在图例后追加悬浮帮助图标；色块与折线配色一致。 -->
          <div class="ptv-production-legend font-xs">
            <i />
            <span>{{ t("taskManagement.projectTask.statistics.daily") }}</span>
            <!-- 设计稿为浅色气泡：白底深色文字，仅此帮助图标局部覆盖全局深色 Tooltip 样式。 -->
            <a-tooltip
              :title="t('taskManagement.projectTask.statistics.dailyTip')"
              color="#fff"
              :overlay-inner-style="{ color: 'rgba(0, 0, 0, 0.88)' }"
            >
              <InfoCircleOutlined class="ptv-legend-help" />
            </a-tooltip>
          </div>
          <DmCharts
            class="ptv-production-chart"
            :option="productionChartOption"
          />
        </article>
      </section>

      <!-- 任务列表：真实接口服务端分页，操作栏内容由使用方通过插槽定制。 -->
      <section class="ptv-task-list">
        <DmAppTable
          row-key="id"
          :table-title="t('taskManagement.projectTask.table.title')"
          :columns="columns"
          :data-source="taskList"
          mode="service"
          :loading="taskLoading"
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
              {{ t(`taskManagement.projectTask.status.${record.status}`) }}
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
  /* 横向留滚动：容器窄于统计面板最小宽度时滚动查看，文案不被裁切出右边界。 */
  overflow-x: auto;
  overflow-y: hidden;
}

/* 统计三面板：首列最小宽度需容纳环形图与图例并排（170px 图 + 156px 图例 + 内边距），
   其余两列各 320px；min-width 与三列最小宽度之和一致，容器更窄时触发外层横向滚动。 */
.ptv-overview {
  display: grid;
  flex: 0 0 auto;
  min-width: 1038px;
  grid-template-columns: minmax(366px, 0.9fr) minmax(320px, 1.25fr) minmax(
      320px,
      1fr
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
  height: 220px;
  align-items: center;
  justify-content: space-around;
}

.ptv-status-chart {
  width: 170px;
  height: 170px;
  flex: 0 0 170px;
}

/* 图例最小宽度与图例行内容下限一致（8px 色点 + 56px 文案 + 24px 数值 + 44px 占比 + 3×8px 间距），
   空间不足时不再压缩图例，防止行内文案溢出面板右边界。 */
.ptv-status-legend {
  min-width: 156px;
}

.ptv-legend-row {
  display: grid;
  grid-template-columns: 8px minmax(56px, 1fr) 24px 44px;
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
  margin: 8px 0 18px;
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
  margin-bottom: 10px;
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

/* 日生产量图例：HTML 实现并右对齐，末尾为带悬浮说明的帮助图标。 */
.ptv-production-legend {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  margin: 4px 0 0;
  color: var(--dm-text-2);
}

.ptv-production-legend i {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  background: #1677ff;
}

.ptv-legend-help {
  color: var(--dm-text-2);
  cursor: help;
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
  width: min(240px, 100%);
}

.ptv-empty {
  min-height: 360px;
  padding-top: 100px;
}

.ptv-state {
  display: grid;
  min-height: 240px;
  place-items: center;
}

.table-actions {
  display: flex;
  white-space: nowrap;
}

@media (max-width: 1100px) {
  .project-task-view {
    overflow-y: auto;
  }

  /* 两列布局同样按面板内容下限设最小宽度，容器更窄时横向滚动而不是压缩面板。 */
  .ptv-overview {
    min-width: 748px;
    grid-template-columns: repeat(2, minmax(366px, 1fr));
  }

  .ptv-panel--trend {
    grid-column: 1 / -1;
  }
}

@media (max-width: 700px) {
  .ptv-overview {
    min-width: 366px;
    grid-template-columns: minmax(366px, 1fr);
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
