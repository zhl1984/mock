<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";
import { message, Modal, Tag } from "ant-design-vue";
import {
  CheckCircleFilled,
  CopyOutlined,
  ExclamationCircleFilled,
  FileTextFilled,
  PlayCircleFilled,
  PlusOutlined,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons-vue";
import { useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type {
  DmFilterOption,
  DmTableColumn,
  DmTableQuery,
} from "@/components/Table/types";
import { getAnnotationTypePageApi } from "@/api/development-config";
import type { ProjectDisplayRow } from "./types";
import {
  getProjectListApi,
  getProjectSampleStatisticsApi,
  getProjectStatisticsApi,
  deleteProjectApi,
  type ProjectListItem,
  type ProjectSampleStatistics,
  type ProjectStatus,
  type ProjectStatistics,
} from "@/api/project";
import ProjectModal from "./components/ProjectModal.vue";
import ProjectDailyWorkloadChart from "./components/ProjectDailyWorkloadChart.vue";
import ProjectSampleStatisticsChart from "./components/ProjectSampleStatisticsChart.vue";
import ProjectStatisticsChart from "./components/ProjectStatisticsChart.vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();

const loading = ref(false);
const keyword = ref("");
const tableData = ref<ProjectListItem[]>([]);
const annotationTypeNames = shallowRef(new Map<number, string>());
const deadlineSortOrder = ref<"ascend" | "descend">();
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });
const stats = ref<ProjectStatistics>({
  total: 0,
  PROCESSING: 0,
  RUNNING: 0,
  COMPLETED: 0,
  FAILED: 0,
});
const sampleStatistics = ref<ProjectSampleStatistics>({
  total: 0,
  byStatus: {
    PROCESSING: 0,
    RUNNING: 0,
    COMPLETED: 0,
    FAILED: 0,
  },
});
const statusMap = computed<
  Record<ProjectStatus, { label: string; className: string }>
>(() => ({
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
const statusFilterOptions = computed(() =>
  (Object.keys(statusMap.value) as ProjectStatus[]).map((value) => ({
    value,
    label: statusMap.value[value].label,
  })),
);
const iterationFilterOptions = computed<DmFilterOption[]>(() => [
  {
    value: "true",
    label: t("projectManagement.iteration.enabled"),
  },
  {
    value: "false",
    label: t("projectManagement.iteration.disabled"),
  },
]);
const cards = computed(() => [
  {
    label: t("projectManagement.summary.total"),
    value: stats.value.total,
    icon: FileTextFilled,
    tone: "all",
    className: "dm-card-1",
  },
  {
    label: t("projectManagement.status.processing"),
    value: stats.value.PROCESSING,
    icon: SyncOutlined,
    tone: "processing",
    className: "dm-card-2",
  },
  {
    label: t("projectManagement.status.running"),
    value: stats.value.RUNNING,
    icon: PlayCircleFilled,
    tone: "running",
    className: "dm-card-3",
  },
  {
    label: t("projectManagement.status.completed"),
    value: stats.value.COMPLETED,
    icon: CheckCircleFilled,
    tone: "completed",
    className: "dm-card-4",
  },
  {
    label: t("projectManagement.status.failed"),
    value: stats.value.FAILED,
    icon: ExclamationCircleFilled,
    tone: "failed",
    className: "dm-card-5",
  },
]);
const columns = computed<DmTableColumn<ProjectDisplayRow>[]>(() => [
  {
    title: t("projectManagement.table.name"),
    dataIndex: "projectName",
    key: "projectName",
    className: "font-bold",
    width: 240,
    fixed: "left",
  },
  {
    title: t("projectManagement.table.projectCode"),
    dataIndex: "projectCode",
    key: "projectCode",
    width: 180,
    customRender: ({ text }) => text || "-",
  },
  {
    title: t("projectManagement.table.status"),
    dataIndex: "projectStatus",
    key: "projectStatus",
    width: 140,
    dmFilter: {
      type: "enum",
      multiple: false,
      options: statusFilterOptions.value,
    },
  },
  {
    title: t("projectManagement.table.type"),
    dataIndex: "annotationTypeId",
    key: "annotationTypeId",
    width: 160,
    ellipsis: true,
    customRender: ({ record }) => record.annotationTypeIdDisplay,
  },
  {
    title: t("projectManagement.table.iterationStatus"),
    dataIndex: "iterationEnabled",
    key: "iterationEnabled",
    width: 120,
    dmFilter: {
      type: "enum",
      multiple: false,
      options: iterationFilterOptions.value,
    },
  },
  {
    title: t("projectManagement.table.description"),
    dataIndex: "projectDesc",
    key: "projectDesc",
    width: 240,
    ellipsis: true,
    customRender: ({ record }) => record.projectDescDisplay,
  },
  {
    title: t("projectManagement.table.deadline"),
    dataIndex: "deadline",
    key: "deadline",
    sorter: true,
    width: 120,
  },
  {
    title: t("projectManagement.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 180,
    fixed: "right",
  },
]);

/** 返回项目状态对应的国际化文案和主题类名。 */
function getProjectStatus(record: ProjectListItem) {
  return statusMap.value[record.projectStatus];
}

/** 返回自迭代状态的国际化文案和主题类名。 */
function getIterationStatus(enabled: boolean) {
  return enabled
    ? { label: t("projectManagement.iteration.enabled"), className: "dm-tag-5" }
    : {
        label: t("projectManagement.iteration.disabled"),
        className: "dm-tag-6",
      };
}

/** 按当前搜索与分页条件刷新项目列表。 */
async function loadProjectList() {
  loading.value = true;
  try {
    const list = await getProjectListApi({
      keyword: keyword.value || undefined,
      ...(selectedStatus.value ? { status: selectedStatus.value } : {}),
      ...(selectedIterationEnabled.value === undefined
        ? {}
        : { iterationEnabled: selectedIterationEnabled.value }),
      pageNo: pagination.current,
      pageSize: pagination.pageSize,
    });
    tableData.value = list.list;
    pagination.total = list.total;
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.feedback.loadFailed"),
    );
  } finally {
    loading.value = false;
  }
}

const selectedStatus = ref<ProjectStatus>();
const selectedIterationEnabled = ref<boolean>();
// 原始字段用于路由和接口，名称与占位文案仅在列表显示时补充。
const displayTableData = computed<ProjectDisplayRow[]>(() =>
  sortRecordsByDeadline(
    tableData.value.map((item) => ({
      ...item,
      annotationTypeIdDisplay:
        annotationTypeNames.value.get(item.annotationTypeId) || "-",
      projectDescDisplay: item.projectDesc?.trim() || "-",
    })),
    deadlineSortOrder.value,
    (item) => item.deadline,
  ),
);

/** 按截止时间对当前页记录做展示排序，空值始终排在末尾。 */
function sortRecordsByDeadline<T>(
  records: T[],
  order: "ascend" | "descend" | undefined,
  getDeadline: (item: T) => string | null | undefined,
): T[] {
  if (!order) return records;
  const direction = order === "ascend" ? 1 : -1;
  return [...records].sort((left, right) => {
    const leftDeadline = getDeadline(left);
    const rightDeadline = getDeadline(right);
    // 空截止时间无法比较，统一沉底以免打乱有效日期顺序。
    if (!leftDeadline && !rightDeadline) return 0;
    if (!leftDeadline) return 1;
    if (!rightDeadline) return -1;
    return (Date.parse(leftDeadline) - Date.parse(rightDeadline)) * direction;
  });
}

/** 页面初始化时加载一次项目统计信息。 */
async function loadProjectStatistics() {
  try {
    stats.value = await getProjectStatisticsApi();
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.feedback.statisticsFailed"),
    );
  }
}

/** 一次查询全部标注类型，已停用类型仍用于历史项目展示。 */
async function loadAnnotationTypeNames(): Promise<void> {
  try {
    const result = await getAnnotationTypePageApi({
      pageNo: 1,
      pageSize: 10000,
    });
    annotationTypeNames.value = new Map(
      (result.list ?? []).map((item) => [
        item.annotationTypeId,
        item.annotationTypeName,
      ]),
    );
  } catch (error: unknown) {
    // 类型加载失败不阻止项目列表展示，未解析的类型显示占位。
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.feedback.typesFailed"),
    );
  }
}

/** 首次进入页面时并行加载统计信息与首屏项目列表。 */
async function initializePage() {
  await Promise.all([
    loadProjectStatistics(),
    loadProjectSampleStatistics(),
    loadProjectList(),
  ]);
}
/** 创建成功后刷新列表与统计卡片。 */
async function handleProjectCreated() {
  await initializePage();
}

/** 搜索项目名称并回到第一页。 */
function handleSearch() {
  pagination.current = 1;
  void loadProjectList();
}

/** 将项目名称或项目 ID 复制到剪贴板。 */
async function handleCopy(value: string) {
  try {
    if (!navigator.clipboard?.writeText)
      throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(value);
    message.success(t("projectManagement.feedback.copySuccess"));
  } catch {
    message.error(t("projectManagement.feedback.copyFailed"));
  }
}

/** 响应服务端表格查询变化；分页信息由统一 DmTableQuery 直接提供。 */
function handleTableFilter(payload: DmTableQuery) {
  const statusValue = Array.isArray(payload.filters.projectStatus)
    ? payload.filters.projectStatus[0]
    : payload.filters.projectStatus;
  const iterationValue = Array.isArray(payload.filters.iterationEnabled)
    ? payload.filters.iterationEnabled[0]
    : payload.filters.iterationEnabled;
  const nextStatus =
    typeof statusValue === "string" && statusValue in statusMap.value
      ? (statusValue as ProjectStatus)
      : undefined;
  // 枚举筛选项只能使用 SelectValue，布尔条件用 "true"/"false" 往返转换。
  const nextIterationEnabled =
    iterationValue === "true"
      ? true
      : iterationValue === "false"
        ? false
        : undefined;
  const nextSortOrder =
    payload.sorter?.field === "deadline" ? payload.sorter.order : undefined;
  const filterChanged =
    nextStatus !== selectedStatus.value ||
    nextIterationEnabled !== selectedIterationEnabled.value;
  selectedStatus.value = nextStatus;
  selectedIterationEnabled.value = nextIterationEnabled;
  deadlineSortOrder.value = nextSortOrder;
  if (!payload.pagination) return;
  const nextPage = payload.pagination.current ?? 1;
  const nextPageSize = payload.pagination.pageSize ?? pagination.pageSize;
  const pageChanged =
    nextPage !== pagination.current || nextPageSize !== pagination.pageSize;
  pagination.current = filterChanged ? 1 : nextPage;
  pagination.pageSize = nextPageSize;
  // 仅排序时不重新请求，避免覆盖当前页展示排序。
  if (filterChanged || pageChanged) {
    void loadProjectList();
  }
}
/** 进入独立新建页，返回列表时重新加载项目数据与统计。 */
function handleCreateProject() {
  void router.push({ name: "project-create" });
}
/** 跳转到项目详情页，并将详情路径追加到主布局面包屑。 */
function handleViewProject(record: ProjectListItem) {
  void router.push({
    name: "project-detail",
    params: { id: record.projectCode },
  });
}

/** 从项目经理入口进入当前项目的任务列表。 */
function handleProjectTasks(record: ProjectListItem) {
  void router.push({
    name: "project-management-tasks",
    params: { id: record.projectCode },
  });
}

/** 从当前本地项目列表和统计中移除指定项目。 */
function deleteProjectLocally(record: ProjectListItem) {
  const nextTableData = tableData.value.filter(
    (item) => item.projectCode !== record.projectCode,
  );
  if (nextTableData.length === tableData.value.length) return;

  tableData.value = nextTableData;
  pagination.total = Math.max(0, pagination.total - 1);
  stats.value = {
    ...stats.value,
    total: Math.max(0, stats.value.total - 1),
    [record.projectStatus]: Math.max(0, stats.value[record.projectStatus] - 1),
  };
}

/** 确认删除项目；本地开发时仅更新页面数据。 */
function handleDeleteProject(record: ProjectListItem) {
  Modal.confirm({
    title: t("projectManagement.delete.title"),
    content: t("projectManagement.delete.confirm", {
      name: record.projectName,
    }),
    okType: "danger",
    okText: t("projectManagement.delete.actions.confirm"),
    cancelText: t("projectManagement.delete.actions.cancel"),
    async onOk() {
      try {
        if (import.meta.env.DEV) {
          deleteProjectLocally(record);
        } else {
          await deleteProjectApi(record.projectCode);
          await initializePage();
        }
        message.success(t("projectManagement.feedback.deleteSuccess"));
      } catch (error) {
        message.error(
          error instanceof Error
            ? error.message
            : t("projectManagement.feedback.deleteFailed"),
        );
        throw error;
      }
    },
  });
}
onMounted(() => {
  void initializePage();
  void loadAnnotationTypeNames();
});
</script>

<template>
  <div class="project-management-page">
    <section class="project-dashboard">
      <ProjectStatisticsChart :statistics="stats" />
      <ProjectSampleStatisticsChart :statistics="sampleStatistics" />
      <ProjectDailyWorkloadChart />
    </section>
    <section class="project-list">
      <DmAppTable
        row-key="projectId"
        :table-title="t('projectManagement.table.title')"
        :columns="columns"
        :data-source="displayTableData"
        mode="service"
        :loading="loading"
        :scroll="{ x: 1280 }"
        :pagination="pagination"
        @filter="handleTableFilter"
      >
        <template #titleTool>
          <DmInput
            v-model:value="keyword"
            class="project-list-keyword"
            :placeholder="t('projectManagement.searchPlaceholder')"
            size="large"
            allow-clear
            @clear="handleSearch"
            @press-enter="handleSearch"
            ><template #prefix> <SearchOutlined /> </template
          ></DmInput>
          <a-button type="primary" size="large" @click="handleCreateProject">
            <PlusOutlined /> {{ t("projectManagement.actions.create") }}
          </a-button>
        </template>
        <template #emptyText>
          <a-empty :description="t('components.table.empty')" />
        </template>
        <template #bodyCell="{ column, record }"
          ><template v-if="column.key === 'projectName'">
            <div class="project-copy-cell">
              <span class="project-copy-cell__text">{{
                record.projectName || "-"
              }}</span>
              <a-button
                type="link"
                size="small"
                class="project-copy-button"
                :aria-label="t('projectManagement.actions.copyName')"
                :title="t('projectManagement.actions.copyName')"
                @click.stop="handleCopy(record.projectName)"
              >
                <CopyOutlined />
              </a-button>
            </div>
          </template>
          <template v-else-if="column.key === 'projectCode'">
            <div class="project-copy-cell">
              <span class="project-copy-cell__text">{{
                record.projectCode || "-"
              }}</span>
              <a-button
                type="link"
                size="small"
                class="project-copy-button"
                :aria-label="t('projectManagement.actions.copyProjectCode')"
                :title="t('projectManagement.actions.copyProjectCode')"
                @click.stop="handleCopy(record.projectCode)"
              >
                <CopyOutlined />
              </a-button>
            </div>
          </template>
          <template v-else-if="column.key === 'projectStatus'">
            <Tag :class="getProjectStatus(record).className">{{
              getProjectStatus(record).label
            }}</Tag> </template
          ><template v-else-if="column.key === 'iterationEnabled'">
            <Tag
              :class="getIterationStatus(record.iterationEnabled).className"
              >{{ getIterationStatus(record.iterationEnabled).label }}</Tag
            > </template
          ><template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button
                type="link"
                size="small"
                @click="handleViewProject(record)"
                >{{ t("projectManagement.actions.detail") }}</a-button
              ><a-button
                type="link"
                size="small"
                @click="handleProjectTasks(record)"
                >{{ t("projectManagement.actions.task") }}</a-button
              ><a-button
                type="link"
                danger
                size="small"
                @click="handleDeleteProject(record)"
                >{{ t("projectManagement.actions.delete") }}</a-button
              >
            </div>
          </template></template
        >
      </DmAppTable>
    </section>
  </div>
</template>

<style scoped>
.project-management-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
  gap: 16px;
  background: var(--dm-bg-layout);
  overflow: hidden;
}

.project-dashboard {
  display: grid;
  grid-template-columns: minmax(280px, 1fr) minmax(320px, 1.8fr) minmax(
      320px,
      2fr
    );
  gap: 12px;
}

.project-dashboard > * {
  box-sizing: border-box;
  min-height: 224px;
  padding: 18px 24px;
  border: 0;
  border-radius: 8px;
  background: var(--dm-bg-container);
  box-shadow: none;
}

.project-list {
  flex: 1;
  overflow: hidden;
  height: 100%;
  padding: 20px;
  background: var(--dm-bg-container);
  border-radius: 8px;
}

.project-list-keyword {
  width: max(20vw, 200px);
}

.project-copy-cell {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  gap: 4px;
}

.project-copy-cell__text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-copy-button {
  flex: 0 0 auto;
  padding: 0;
  color: var(--dm-primary);
  line-height: 1;
}

.project-copy-button:hover,
.project-copy-button:focus {
  color: var(--dm-primary-hover);
}

.table-actions {
  display: flex;
  gap: 8px;
  white-space: nowrap;
}

.project-management-page :deep(.project-table-number-cell) {
  text-align: right !important;
}

.project-management-page :deep(.project-table-number-header) {
  text-align: right !important;
}

@media (max-width: 1100px) {
  .project-dashboard {
    grid-template-columns: repeat(2, minmax(280px, 1fr));
  }
}

@media (max-width: 720px) {
  .project-dashboard {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
