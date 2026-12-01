<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import {
  getScenarioProjectsApi,
  type ScenarioProject,
  type ScenarioProjectStatistics,
  type ScenarioProjectsQuery,
  type ScenarioProjectStatus,
} from "@/api/scenario";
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
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { formatDateTime } from "@/utils/format";
import DmTable from "@/components/Table/index.vue";
import type { DmTableColumn, DmTableQuery } from "@/components/Table/types";
import { readEnumFilterValues } from "@/components/Table/utils/enum-values";
const route = useRoute();
const projects = ref<ScenarioProject[]>([]);
const statistics = ref<ScenarioProjectStatistics | null>(null);
const loading = ref(false);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);
const query = ref<ScenarioProjectsQuery>({});
let requestId = 0;

/** Fetch one server page; stale route and search responses cannot replace current data. */
async function loadProjects(): Promise<void> {
  const currentRequest = ++requestId;
  const id = Number(route.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    // 无效场景 ID 会使之前的请求失效，同时结束加载状态。
    loading.value = false;
    return;
  }
  loading.value = true;
  try {
    const data = await getScenarioProjectsApi(id, {
      ...query.value,
      pageNo: page.value,
      pageSize: pageSize.value,
      keyword: search.value,
    });
    if (currentRequest === requestId) {
      projects.value = data.page.list;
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

/** 完整读取 DmFilter 多选状态，并应用服务端支持的分页及排序。 */
function handleTableFilter(value: DmTableQuery): void {
  page.value = value.pagination.current;
  pageSize.value = value.pagination.pageSize;
  query.value = {
    projectStatus: readEnumFilterValues(
      value.filters.status,
      Object.keys(statusColors) as ScenarioProjectStatus[],
    ),
    sortField:
      value.sorter?.field === "progress" ? "progressPercent" : undefined,
    asc:
      value.sorter?.order === "ascend"
        ? true
        : value.sorter?.order === "descend"
          ? false
          : undefined,
  };
  void loadProjects();
}
/** Search against all projects, beginning at page one. */
function handleSearch(): void {
  page.value = 1;
  void loadProjects();
}

const { t } = useI18n();
const { token } = theme.useToken();
const search = ref("");
const selectedProject = ref<ScenarioProject | null>(null);
watch(
  () => route.params.id,
  () => {
    projects.value = [];
    statistics.value = null;
    selectedProject.value = null;
    page.value = 1;
    query.value = {};
    void loadProjects();
  },
  { immediate: true },
);
/** 打开所选项目的资源详情。 */
function handleViewProject(project: ScenarioProject): void {
  selectedProject.value = project;
}
/** 清除所选项目，保留列表已有查询与分页。 */
function handleCloseProject(): void {
  selectedProject.value = null;
}
// 按抽屉展示顺序组织接口字段，样本数为 0 时仍显示 0。
const detailFields = computed(() => {
  const project = selectedProject.value;
  if (!project) return [];
  return [
    { key: "listTitle", value: project.projectName },
    {
      key: "projectType",
      value: project.projectTypeCategory?.trim() || DEFAULT_EMPTY_TEXT,
    },
    { key: "dataCount", value: project.dataCount ?? DEFAULT_EMPTY_TEXT },
    {
      key: "creator",
      value: project.creatorName?.trim() || DEFAULT_EMPTY_TEXT,
    },
    { key: "progress", value: `${project.progressPercent}%` },
    {
      key: "status",
      value: projectStatusText(project.projectStatus),
    },
    { key: "updatedAt", value: formatDateTime(project.updatedAt) },
  ];
});
// 指标顺序对应设计稿，图标和字号沿用总览卡片。
const metricIcons = {
  total: DatabaseFilled,
  running: AppstoreFilled,
  reviewing: ThunderboltFilled,
  completed: RobotFilled,
  average: CheckCircleFilled,
};
const metrics = computed(() =>
  (Object.keys(metricIcons) as Array<keyof typeof metricIcons>).map((key) => ({
    key,
    label: t(`scenarioDetail.projectsPage.metrics.${key}`),
    value:
      {
        total: statistics.value?.projectCount,
        running: statistics.value?.runningCount,
        reviewing: statistics.value?.reviewingCount,
        completed: statistics.value?.completedCount,
        average: statistics.value?.completionRate,
      }[key] ?? 0,
    icon: metricIcons[key],
    unit: key === "average" ? "%" : undefined,
  })),
);
// 状态文案与筛选候选共享配置，标签颜色由组件库适配主题。
const statusColors: Record<ScenarioProjectStatus, string> = {
  PENDING: "default",
  PROCESSING: "processing",
  RUNNING: "processing",
  COMPLETED: "success",
  FAILED: "error",
};
/** Translate backend status values to visible labels. */
function projectStatusText(status: ScenarioProjectStatus): string {
  return t(`scenarioDetail.projectsPage.statuses.${status}`);
}
const statusOptions = computed(() =>
  Object.keys(statusColors).map((value) => ({
    value,
    label: projectStatusText(value as ScenarioProjectStatus),
  })),
);
// 保留原始状态给 DmTable 筛选，展示字段只用于单元格文案与主题色。
const tableData = computed(() =>
  projects.value.map((project) => ({
    ...project,
    name: project.projectName,
    creator: project.creatorName ?? DEFAULT_EMPTY_TEXT,
    progress: project.progressPercent,
    status: project.projectStatus,
    statusDisplay: projectStatusText(project.projectStatus),
    statusColor: statusColors[project.projectStatus],
    progressColor:
      project.progressPercent === 100
        ? token.value.colorSuccess
        : token.value.colorPrimary,
  })),
);
// 列宽使用 DmTable 默认均分；进度排序和状态过滤交由 DmTable client 模式处理。
const columns = computed<DmTableColumn<ScenarioProject>[]>(() => [
  {
    title: t("scenarioDetail.projectsPage.name"),
    key: "name",
    dataIndex: "name",
    className: "font-bold",
    ellipsis: true,
  },
  {
    title: t("scenarioDetail.projectsPage.creator"),
    key: "creator",
    dataIndex: "creator",
  },
  {
    title: t("scenarioDetail.projectsPage.progress"),
    key: "progress",
    dataIndex: "progress",
    sorter: true,
  },
  {
    title: t("scenarioDetail.projectsPage.status"),
    key: "status",
    dataIndex: "status",
    dmFilter: { type: "enum", options: statusOptions.value },
  },
  {
    title: t("scenarioDetail.projectsPage.updatedAt"),
    key: "updatedAt",
    dataIndex: "updatedAt",
    customRender: ({ record }) =>
      formatDateTime(record.updatedAt, "YYYY-MM-DD HH:mm:ss"),
  },
]);
// 默认每页 20 条；搜索数据变化后的页码重置由 DmTable 统一维护。
const pagination = computed(() => ({
  current: page.value,
  pageSize: pageSize.value,
  total: total.value,
  showSizeChanger: true,
}));
</script>

<template>
  <section class="scenario-projects">
    <h2 class="font-xl font-bold m-0 m-b-24">
      {{ t("scenarioDetail.projectsPage.overviewTitle") }}
    </h2>
    <a-card
      class="sp-overview"
      :bordered="false"
      :style="{ boxShadow: token.boxShadowTertiary }"
    >
      <div class="sp-metrics">
        <div
          v-for="metric in metrics"
          :key="metric.key"
          class="sp-metric flex-center gap-16"
        >
          <span class="sp-metric-icon flex-center font-xl" aria-hidden="true"
            ><component :is="metric.icon"
          /></span>
          <div class="sp-metric-copy">
            <div class="sp-metric-label font-xs m-b-4">{{ metric.label }}</div>
            <div class="sp-metric-value-row items-end gap-4">
              <span class="sp-metric-value font-xxl">{{ metric.value }}</span>
              <span v-if="metric.unit" class="sp-metric-unit font-xs">{{
                metric.unit
              }}</span>
            </div>
          </div>
        </div>
      </div>
    </a-card>

    <section
      class="sp-list-section"
      :style="{ boxShadow: token.boxShadowTertiary }"
    >
      <DmTable
        row-key="id"
        :table-title="t('scenarioDetail.projectsPage.listTitle')"
        :columns="columns"
        :data-source="tableData"
        mode="service"
        :loading="loading"
        :scroll="{ x: 1000 }"
        :pagination="pagination"
        @filter="handleTableFilter"
      >
        <template #titleTool>
          <a-input
            v-model:value="search"
            class="sp-search"
            size="large"
            allow-clear
            :placeholder="t('scenarioDetail.projectsPage.searchPlaceholder')"
            :aria-label="t('scenarioDetail.projectsPage.searchPlaceholder')"
            @press-enter="handleSearch"
            @change="handleSearch"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
        </template>
        <template #emptyText
          ><a-empty :description="t('scenarioDetail.projectsPage.empty')"
        /></template>
        <template #bodyCell="{ column, record }">
          <a-button
            v-if="column.key === 'name'"
            type="link"
            class="sp-name font-bold"
            :title="record.name"
            @click="handleViewProject(record)"
            ><span class="sp-name-text">{{ record.name }}</span></a-button
          >
          <div
            v-else-if="column.key === 'progress'"
            class="sp-progress items-center gap-8"
          >
            <a-progress
              :percent="record.progress"
              :show-info="false"
              :stroke-color="record.progressColor"
              size="small"
            />
            <span
              class="sp-percent font-xs"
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
      :open="selectedProject !== null"
      :title="t('scenarioDetail.projectsPage.detailTitle')"
      placement="right"
      width="min(520px, 100vw)"
      :body-style="{ padding: '24px' }"
      @close="handleCloseProject"
    >
      <a-descriptions
        v-if="selectedProject"
        class="sp-detail-fields"
        bordered
        :column="1"
      >
        <a-descriptions-item
          v-for="field in detailFields"
          :key="field.key"
          :label="t(`scenarioDetail.projectsPage.${field.key}`)"
          >{{ field.value }}</a-descriptions-item
        >
      </a-descriptions>
    </a-drawer>
  </section>
</template>

<style scoped lang="less">
/* 列表固定可用高度，表头与分页由 DmTable 固定，表体内部滚动。 */
.scenario-projects {
  min-width: 0;
}
.sp-overview,
.sp-list-section {
  background: var(--dm-bg-container);
}
.sp-overview :deep(.ant-card-body) {
  padding: 20px;
}
.sp-metrics {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: center;
  min-height: 96px;
}
.sp-metric {
  min-width: 0;
  min-height: 56px;
}
.sp-metric + .sp-metric {
  border-left: 1px solid var(--dm-border-2);
}
.sp-metric-icon {
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  border: 7px solid var(--dm-bg-layout);
  border-radius: 50%;
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.sp-metric-copy {
  min-width: 0;
}
.sp-metric-label {
  color: var(--dm-text);
}
.sp-metric-value-row {
  display: flex;
}
.sp-metric-value {
  line-height: 1;
  font-weight: 400;
}
.sp-metric-unit {
  padding-bottom: 1px;
  color: var(--dm-text-3);
  line-height: 1;
  font-weight: 600;
}
.sp-list-section {
  margin-top: 24px;
  padding: 20px;
  border-radius: 8px;
}

.sp-list-section {
  height: max(460px, calc(100vh - 392px));
}
.sp-search {
  width: 240px;
  height: 40px;
}
.sp-name {
  max-width: 100%;
  height: auto;
  padding: 0;
  overflow: hidden;
  text-align: left;
}
/* 在按钮内的文字节点处理省略号，保留完整按钮点击区域。 */
.sp-name-text {
  display: block;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
/* 与数据资产详情共用相同的尺寸约定，内容过长时在单元格内换行。 */
.sp-detail-fields :deep(.ant-descriptions-view table) {
  table-layout: fixed;
}
.sp-detail-fields :deep(.ant-descriptions-item-label) {
  width: 136px;
}
.sp-detail-fields :deep(.ant-descriptions-item-content) {
  overflow-wrap: anywhere;
}
/* 百分比单独展示，完成状态仍使用数值而非勾选图标。 */
.sp-progress {
  display: flex;
}
.sp-progress :deep(.ant-progress) {
  flex: 1;
  min-width: 0;
  margin: 0;
}
.sp-percent {
  min-width: 34px;
  white-space: nowrap;
}
/* 窄屏指标换行，表格继续使用横向滚动而不挤压字段。 */
@media (max-width: 900px) {
  .sp-metrics {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px 0;
  }
  .sp-metric:nth-child(4) {
    border-left: none;
  }
}
@media (max-width: 600px) {
  .sp-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .sp-metric:nth-child(3),
  .sp-metric:nth-child(5) {
    border-left: none;
  }
  .sp-metric:nth-child(4) {
    border-left: 1px solid var(--dm-border-2);
  }
  .sp-search {
    width: 180px;
  }
  .sp-list-section {
    padding: 12px;
  }
  .sp-list-section :deep(.dm-table__header) {
    flex-wrap: wrap;
  }
}
</style>
