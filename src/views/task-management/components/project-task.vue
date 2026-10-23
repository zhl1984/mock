<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import type { EChartsOption } from "echarts";
import DmCharts from "@/components/Charts/index.vue";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { formatThousands } from "@/utils/format";
import {
  taskManagementProjects,
  taskProjectOverviewMocks,
  type TaskWorkItem,
  type TaskWorkStatus,
  type TaskWorkType,
} from "@/views/task-management/mock";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const keyword = ref("");
const pagination = reactive({ current: 1, pageSize: 10 });
const selectedFilters = ref<Record<string, unknown>>({});

/** 路由项目 ID 同时驱动项目信息和任务页 mock，未知 ID 进入空态。 */
const projectId = computed(() => String(route.params.id ?? ""));
const project = computed(() =>
  taskManagementProjects.find((item) => item.id === projectId.value),
);
const overview = computed(() => taskProjectOverviewMocks[projectId.value]);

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

/** 原生菜单按列提供选中值，先过滤完整 mock 集合再分页。 */
const displayedTasks = computed(() => {
  const normalizedKeyword = keyword.value.trim().toLocaleLowerCase();
  const tasks = overview.value?.tasks ?? [];
  return tasks.filter((task) => {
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

/** 环形图展示三种任务状态，中心显示任务总数。 */
const statusChartOption = computed<EChartsOption>(() => {
  const total = overview.value?.tasks.length ?? 0;
  return {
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
          formatter: `{value|${total}}\n{label|${t("taskManagement.projectTask.statistics.taskTotal")}}`,
          rich: {
            value: { fontSize: 24, fontWeight: 600, lineHeight: 34 },
            label: { color: "#8c8c8c", fontSize: 12, lineHeight: 20 },
          },
        },
        data: statusOrder.map((status) => ({
          name: t(`taskManagement.projectTask.status.${status}`),
          value: overview.value?.statusCounts[status] ?? 0,
          itemStyle: { color: statusColors[status] },
        })),
      },
    ],
  };
});

/** 日产量采用平滑折线和浅色面积，坐标轴范围随 mock 数据自适应。 */
const productionChartOption = computed<EChartsOption>(() => ({
  tooltip: { trigger: "axis" },
  grid: { left: 8, right: 12, top: 16, bottom: 4, containLabel: true },
  xAxis: {
    type: "category",
    boundaryGap: false,
    data: overview.value?.dailyProduction.map((point) => point.date) ?? [],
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
      data: overview.value?.dailyProduction.map((point) => point.value) ?? [],
    },
  ],
}));

/** 数据完成比例限制在有效百分比范围内，避免异常 mock 撑破进度条。 */
const completionPercent = computed(() => {
  const data = overview.value?.dataCounts;
  if (!data?.total) return 0;
  return Math.min(100, Math.round((data.completed / data.total) * 100));
});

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

/** mock 阶段只承接可操作任务，已完成任务保持禁用。 */
function handleTaskAction(task: TaskWorkItem): void {
  if (task.status === "completed") return;
  message.info(
    t("taskManagement.projectTask.feedback.actionUnavailable", {
      name: task.name,
    }),
  );
}

/** 待领取优先于任务类型，体现截图中的操作状态。 */
function getActionLabel(task: TaskWorkItem): string {
  if (task.status === "pending") {
    return t("taskManagement.projectTask.actions.claim");
  }
  return t(`taskManagement.projectTask.actions.${task.type}`);
}

/** 页面挂载时设置稳定的二级面包屑，刷新直达也保持一致。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/task-management",
      title: t("navigation.menus.taskManagement"),
    },
    {
      path: route.fullPath,
      title: t("navigation.pages.taskManagementProjectTask"),
    },
  ]);
});
</script>

<template>
  <main class="task-project-page">
    <a-empty
      v-if="!project || !overview"
      class="tpp-empty"
      :description="t('taskManagement.projectTask.emptyProject')"
    />
    <template v-else>
      <section class="tpp-overview">
        <article class="tpp-panel">
          <h2 class="font-md">
            {{ t("taskManagement.projectTask.statistics.task") }}
          </h2>
          <div class="tpp-status-body">
            <DmCharts class="tpp-status-chart" :option="statusChartOption" />
            <div class="tpp-status-legend">
              <div
                v-for="status in statusOrder"
                :key="status"
                class="tpp-legend-row"
              >
                <i :style="{ backgroundColor: statusColors[status] }" />
                <span>{{
                  t(`taskManagement.projectTask.status.${status}`)
                }}</span>
                <strong>{{ overview.statusCounts[status] }}</strong>
              </div>
            </div>
          </div>
        </article>

        <article class="tpp-panel">
          <h2 class="font-md">
            {{ t("taskManagement.projectTask.statistics.data") }}
          </h2>
          <div class="tpp-data-total">
            <strong class="font-xxl">{{
              formatThousands(overview.dataCounts.total, 0)
            }}</strong>
            <span>{{ t("taskManagement.projectTask.statistics.items") }}</span>
          </div>
          <a-progress :percent="completionPercent" :show-info="false" />
          <div class="tpp-data-grid">
            <span>{{
              t("taskManagement.projectTask.statistics.completed")
            }}</span>
            <strong>{{
              formatThousands(overview.dataCounts.completed, 0)
            }}</strong>
            <span>{{
              t("taskManagement.projectTask.statistics.unfinished")
            }}</span>
            <strong>{{
              formatThousands(overview.dataCounts.unfinished, 0)
            }}</strong>
            <span>{{
              t("taskManagement.projectTask.statistics.annotating")
            }}</span>
            <strong>{{
              formatThousands(overview.dataCounts.annotating, 0)
            }}</strong>
            <span>{{
              t("taskManagement.projectTask.statistics.reviewing")
            }}</span>
            <strong>{{
              formatThousands(overview.dataCounts.reviewing, 0)
            }}</strong>
          </div>
        </article>

        <article class="tpp-panel tpp-panel--trend">
          <h2 class="font-md">
            {{ t("taskManagement.projectTask.statistics.daily") }}
          </h2>
          <DmCharts
            class="tpp-production-chart"
            :option="productionChartOption"
          />
        </article>
      </section>

      <section class="tpp-task-list">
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
              class="tpp-search"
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
              <a-tag :class="statusTagClasses[record.status]">
                {{ t(`taskManagement.projectTask.status.${record.status}`) }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'actions'">
              <div class="table-actions">
                <a-button
                  type="link"
                  size="small"
                  :disabled="record.status === 'completed'"
                  @click="handleTaskAction(record)"
                >
                  {{ getActionLabel(record) }}
                </a-button>
              </div>
            </template>
          </template>
        </DmAppTable>
      </section>
    </template>
  </main>
</template>

<style scoped lang="less">
.task-project-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  gap: 16px;
  overflow: hidden;
}

.tpp-overview {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: minmax(280px, 0.85fr) minmax(280px, 0.9fr) minmax(
      360px,
      1.35fr
    );
  gap: 16px;
}

.tpp-panel,
.tpp-task-list,
.tpp-empty {
  box-sizing: border-box;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.tpp-panel {
  height: 260px;
  min-width: 0;
  padding: 20px;
}

.tpp-panel h2 {
  margin: 0;
  color: var(--dm-text);
  font-weight: 600;
}

.tpp-status-body {
  display: flex;
  height: 190px;
  align-items: center;
  justify-content: space-around;
}

.tpp-status-chart {
  width: 150px;
  height: 150px;
  flex: 0 0 150px;
}

.tpp-status-legend {
  min-width: 116px;
}

.tpp-legend-row {
  display: grid;
  grid-template-columns: 8px minmax(56px, 1fr) 24px;
  align-items: center;
  gap: 8px;
  margin: 14px 0;
  color: var(--dm-text-2);
}

.tpp-legend-row i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.tpp-legend-row strong {
  color: var(--dm-text);
  text-align: right;
}

.tpp-data-total {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 26px 0 12px;
  color: var(--dm-text-2);
}

.tpp-data-total strong {
  color: var(--dm-text);
}

.tpp-data-grid {
  display: grid;
  grid-template-columns: 1fr auto 1fr auto;
  gap: 14px 10px;
  margin-top: 18px;
  color: var(--dm-text-2);
}

.tpp-data-grid strong {
  color: var(--dm-text);
  text-align: right;
}

.tpp-production-chart {
  height: 200px;
  margin-top: 8px;
}

.tpp-task-list {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  padding: 20px;
  overflow: hidden;
}

.tpp-search {
  width: min(360px, 100%);
}

.tpp-empty {
  min-height: 360px;
  padding-top: 100px;
}

.table-actions {
  display: flex;
  white-space: nowrap;
}

@media (max-width: 1100px) {
  .task-project-page {
    overflow-y: auto;
  }

  .tpp-overview {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .tpp-panel--trend {
    grid-column: 1 / -1;
  }
}

@media (max-width: 700px) {
  .tpp-overview {
    grid-template-columns: 1fr;
  }

  .tpp-panel--trend {
    grid-column: auto;
  }

  .tpp-task-list {
    min-height: 360px;
    padding: 12px;
  }
}
</style>
