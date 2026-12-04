<script setup lang="ts">
import { readEnumFilterValues } from "@/components/Table/utils/enum-values";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { computed, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  FileTextFilled,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import DmAppTable from "@/components/Table/index.vue";
import type {
  DmFilterOption,
  DmTableColumn,
  DmTableQuery,
} from "@/components/Table/types";
import { formatThousands } from "@/utils/format";
import {
  getParticipatingProjectStatisticsApi,
  getParticipatingProjectsApi,
  PROJECT_TYPE_CATEGORIES,
  type ParticipatingProjectItem,
  type ParticipatingProjectStatistics,
  type ProjectTypeCategory,
} from "@/api/task";
import type { ProjectStatus } from "@/api/project";

const { t } = useI18n();
const router = useRouter();

const loading = ref(false);
const keyword = ref("");
const tableData = ref<ParticipatingProjectItem[]>([]);
const selectedStatus = ref<ProjectStatus[]>([]);
const selectedCategory = ref<ProjectTypeCategory[]>([]);
const tableSorter = ref<NonNullable<DmTableQuery["sorter"]>>({});
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });
const stats = ref<ParticipatingProjectStatistics>({
  totalCount: 0,
  runningCount: 0,
  completedCount: 0,
  abnormalCount: 0,
});

/** 统计卡片文案、图标与数值；四个口径由任务管理专用统计接口直接给出。 */
const statisticItems = computed(() => [
  {
    key: "all",
    label: t("taskManagement.statistics.all"),
    value: stats.value.totalCount,
    icon: FileTextFilled,
  },
  {
    key: "inProgress",
    label: t("taskManagement.status.inProgress"),
    value: stats.value.runningCount,
    icon: SyncOutlined,
  },
  {
    key: "completed",
    label: t("taskManagement.status.completed"),
    value: stats.value.completedCount,
    icon: CheckCircleFilled,
  },
  {
    key: "exception",
    label: t("taskManagement.status.exception"),
    value: stats.value.abnormalCount,
    icon: ExclamationCircleFilled,
  },
]);

/** 状态标签文案与样式：本页 PENDING 统一展示「待开始」，与筛选、项目任务列表口径一致。 */
const statusMap = computed<
  Record<ProjectStatus, { label: string; className: string }>
>(() => ({
  // PROCESSING 不在状态筛选项中，但行内标签仍需按此文案与配色渲染。
  PENDING: {
    label: t("taskManagement.status.pending"),
    className: "dm-tag-6",
  },
  PROCESSING: {
    label: t("projectManagement.status.processing"),
    className: "dm-tag-1",
  },
  RUNNING: {
    label: t("projectManagement.status.running"),
    className: "dm-tag-2",
  },
  COMPLETED: {
    label: t("projectManagement.status.completed"),
    className: "dm-tag-3",
  },
  FAILED: {
    label: t("projectManagement.status.failed"),
    className: "dm-tag-4",
  },
}));

/** 状态筛选项：不开放「系统处理中」（PROCESSING）筛选；文案与状态标签共用同一套。 */
const statusFilterOptions = computed<DmFilterOption[]>(() =>
  (["PENDING", "RUNNING", "COMPLETED", "FAILED"] as ProjectStatus[]).map(
    (value) => ({
      value,
      label: statusMap.value[value].label,
    }),
  ),
);

/** 类型筛选项：候选为后端约定的六个一级分类，选项值直接作为查询参数值。 */
const typeFilterOptions = computed<DmFilterOption[]>(() =>
  PROJECT_TYPE_CATEGORIES.map((category) => ({
    value: category,
    label: category,
  })),
);

/** 列配置使用服务端筛选、排序与分页，查询参数结构与项目管理列表一致。 */
const columns = computed<DmTableColumn<ParticipatingProjectItem>[]>(() => [
  {
    title: t("taskManagement.table.projectName"),
    dataIndex: "projectName",
    key: "projectName",
    className: "font-bold",
    width: 190,
    fixed: "left",
    ellipsis: true,
  },
  {
    title: t("taskManagement.table.type"),
    // 类型统一取分类名称 projectTypeCategory（与项目管理一致）；缺失展示占位符。
    dataIndex: "projectTypeCategory",
    key: "projectTypeCategory",
    width: 130,
    customRender: ({ record }) =>
      record.projectTypeCategory ?? DEFAULT_EMPTY_TEXT,
    // 类型查询参数是单个分类名，默认多选会把选项包进数组导致条件丢失。
    dmFilter: {
      type: "enum",
      options: typeFilterOptions.value,
    },
  },
  {
    title: t("taskManagement.table.status"),
    dataIndex: "projectStatus",
    key: "projectStatus",
    width: 100,
    // status 同样只接受一个项目状态。
    dmFilter: {
      type: "enum",
      options: statusFilterOptions.value,
    },
  },
  {
    title: t("taskManagement.table.sampleCount"),
    dataIndex: "dataCount",
    key: "dataCount",
    width: 100,
    align: "left",
    sorter: true,
    // 项目未统计时后端返回 null，展示占位符避免渲染成 0。
    customRender: ({ record }) =>
      record.dataCount == null
        ? DEFAULT_EMPTY_TEXT
        : formatThousands(record.dataCount, 0),
  },
  {
    title: t("taskManagement.table.description"),
    dataIndex: "projectDesc",
    key: "projectDesc",
    width: 260,
    ellipsis: true,
    visible: false,
  },
  {
    title: t("taskManagement.table.deadline"),
    dataIndex: "deadline",
    key: "deadline",
    sorter: true,
    width: 150,
    // 截止时间未配置时后端返回 null，展示占位符保持列对齐。
    customRender: ({ record }) => record.deadline ?? DEFAULT_EMPTY_TEXT,
  },
  {
    title: t("taskManagement.table.actions"),
    key: "actions",
    width: 100,
    fixed: "right",
    className: "table-actions-cell",
  },
]);

/** 返回项目状态对应的国际化文案和主题类名。 */
function getStatusPresentation(status: ProjectStatus) {
  return statusMap.value[status];
}

/** 已完成项目无需继续处理，待启动项目尚不可进入。 */
function isProjectEntryDisabled(project: ParticipatingProjectItem): boolean {
  return (
    project.projectStatus === "COMPLETED" || project.projectStatus === "PENDING"
  );
}

/** 可进入项目按项目编码打开对应任务页；禁用状态同时在处理入口保护。 */
function handleEnterProject(project: ParticipatingProjectItem) {
  // 防止非按钮调用绕过禁用状态触发提示或导航。
  if (isProjectEntryDisabled(project)) return;
  void router.push({
    name: "task-management-project-task",
    params: { id: project.projectCode },
  });
}

/** 按当前搜索、类型/状态筛选与分页条件加载参与项目列表（服务端查询）。 */
async function loadProjectList() {
  loading.value = true;
  try {
    // 任务管理专用参与项目列表接口，参数结构与项目管理列表保持一致。
    const list = await getParticipatingProjectsApi({
      keyword: keyword.value || undefined,
      ...(selectedStatus.value.length ? { status: selectedStatus.value } : {}),
      ...(selectedCategory.value.length
        ? { projectTypeCategory: selectedCategory.value }
        : {}),
      ...(tableSorter.value.field && tableSorter.value.order
        ? {
            sortField: tableSorter.value.field,
            ascSort: tableSorter.value.order === "ascend",
          }
        : {}),
      pageNo: pagination.current,
      pageSize: pagination.pageSize,
    });
    tableData.value = list.list;
    pagination.total = list.total;
  } catch (error) {
    // 失败时清空旧数据，由统一空态承接，错误信息走业务消息优先。
    tableData.value = [];
    pagination.total = 0;
    message.error(
      error instanceof Error
        ? error.message
        : t("taskManagement.feedback.listFailed"),
    );
  } finally {
    loading.value = false;
  }
}

/** 页面初始化时加载一次参与项目统计信息；失败仅提示，不阻断列表。 */
async function loadProjectStatistics() {
  try {
    // 任务管理专用统计接口，口径与四张卡片一一对应。
    stats.value = await getParticipatingProjectStatisticsApi();
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("taskManagement.feedback.statisticsFailed"),
    );
  }
}

/** 首次进入页面时并行加载统计信息与首屏项目列表。 */
function initializePage() {
  void Promise.all([loadProjectStatistics(), loadProjectList()]);
}

/** 搜索项目名称并回到第一页。 */
function handleSearch() {
  pagination.current = 1;
  void loadProjectList();
}

/** 响应服务端表格查询变化；类型/状态筛选、排序条件变化时回到第一页。 */
function handleTableFilter(payload: DmTableQuery) {
  // 完整读取多选值，按候选顺序归一化，避免勾选顺序导致重复查询。
  const nextStatus = readEnumFilterValues(
    payload.filters.projectStatus,
    Object.keys(statusMap.value) as ProjectStatus[],
  );
  const nextCategory = readEnumFilterValues(
    payload.filters.projectTypeCategory,
    PROJECT_TYPE_CATEGORIES,
  );
  // Compare both field and direction so switching columns also reloads the list.
  const nextSorter =
    payload.sorter?.field && payload.sorter.order
      ? { field: payload.sorter.field, order: payload.sorter.order }
      : {};
  const filterChanged =
    JSON.stringify(nextStatus) !== JSON.stringify(selectedStatus.value) ||
    JSON.stringify(nextCategory) !== JSON.stringify(selectedCategory.value);
  const sortChanged =
    nextSorter.field !== tableSorter.value.field ||
    nextSorter.order !== tableSorter.value.order;
  selectedStatus.value = nextStatus;
  selectedCategory.value = nextCategory;
  tableSorter.value = nextSorter;
  if (!payload.pagination) return;
  const nextPage = payload.pagination.current ?? 1;
  const nextPageSize = payload.pagination.pageSize ?? pagination.pageSize;
  const pageChanged =
    nextPage !== pagination.current || nextPageSize !== pagination.pageSize;
  pagination.current = filterChanged || sortChanged ? 1 : nextPage;
  pagination.pageSize = nextPageSize;
  // 筛选和排序均由服务端作用于完整结果集，条件变化时重新请求。
  if (filterChanged || sortChanged || pageChanged) {
    void loadProjectList();
  }
}

onMounted(() => {
  initializePage();
});
</script>

<template>
  <div class="task-management-page">
    <section
      class="tm-statistics"
      :aria-label="t('taskManagement.statistics.title')"
    >
      <article
        v-for="item in statisticItems"
        :key="item.key"
        class="tm-statistic"
      >
        <span class="tm-statistic-icon" aria-hidden="true"
          ><component :is="item.icon"
        /></span>
        <span class="tm-statistic-copy">
          <span class="font-xs">{{ item.label }}</span>
          <strong class="font-xxl">{{ formatThousands(item.value, 0) }}</strong>
        </span>
      </article>
    </section>
    <section class="tm-project-list">
      <DmAppTable
        row-key="projectId"
        :table-title="t('taskManagement.table.title')"
        :columns="columns"
        :data-source="tableData"
        mode="service"
        :loading="loading"
        :scroll="{ x: 1120 }"
        :pagination="pagination"
        @filter="handleTableFilter"
      >
        <template #titleTool>
          <DmInput
            v-model:value="keyword"
            class="tm-search"
            :placeholder="t('taskManagement.searchPlaceholder')"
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
          <template v-if="column.key === 'projectStatus'">
            <a-tag
              :class="getStatusPresentation(record.projectStatus).className"
            >
              {{ getStatusPresentation(record.projectStatus).label }}
            </a-tag>
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button
                type="link"
                size="small"
                :disabled="isProjectEntryDisabled(record)"
                @click="handleEnterProject(record)"
              >
                {{ t("taskManagement.actions.enter") }}
              </a-button>
            </div>
          </template>
        </template>
      </DmAppTable>
    </section>
  </div>
</template>

<style scoped lang="less">
.task-management-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  gap: 16px;
  overflow: hidden;
}

.tm-statistics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.tm-statistic {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  min-width: 0;
  height: 108px;
  gap: 16px;
  padding: 16px 32px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.tm-statistic-icon {
  display: grid;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 20px;
}

.tm-statistic-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 8px;
}

.tm-statistic-copy strong {
  color: var(--dm-text);
  /* 数字沿用项目管理统计卡片的默认字体和字重。 */
  font-weight: 400;
  line-height: 1;
}

.tm-project-list {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.tm-search {
  width: min(240px, 100%);
}

.table-actions {
  display: flex;
  gap: 8px;
  white-space: nowrap;
}

@media (max-width: 900px) {
  .tm-statistics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .tm-project-list {
    padding: 12px;
  }

  .tm-statistic {
    gap: 10px;
    padding: 12px;
  }
}
</style>
