<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message, Modal, Tag, TypographyText } from "ant-design-vue";
import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  FileTextFilled,
  PlayCircleFilled,
  PlusOutlined,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons-vue";
import { useRoute, useRouter } from "vue-router";
import DmAppTable from "@/components/Table/index.vue";
import type {
  DmFilterOption,
  DmTableColumn,
  DmTableQuery,
} from "@/components/Table/types";
import { formatThousands } from "@/utils/format";
import {
  getProjectListApi,
  getProjectStatisticsApi,
  deleteProjectApi,
  type ProjectListItem,
  type ProjectStatus,
  type ProjectStatistics,
} from "@/api/project";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();
/** 新建作为列表子路由，保留列表实例以恢复原查询与原生表格状态。 */
const isCreating = computed(() => route?.name === "project-create");
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

const loading = ref(false);
const keyword = ref("");
const tableData = ref<ProjectListItem[]>([]);
const deadlineSortOrder = ref<"ascend" | "descend">();
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });
const stats = ref<ProjectStatistics>({
  TOTAL: 0,
  PROCESSING: 0,
  RUNNING: 0,
  COMPLETED: 0,
  FAILED: 0,
});
const statusMap = computed<
  Record<ProjectStatus, { label: string; className: string }>
>(() => ({
  // PENDING 为 v0.8 创建流程新增的初始状态，用灰色中性标签表达「未开始」。
  PENDING: {
    label: t("projectManagement.status.pending"),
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
    value: stats.value.TOTAL,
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
const columns = computed<DmTableColumn<ProjectListItem>[]>(() => [
  {
    title: t("projectManagement.table.name"),
    dataIndex: "projectName",
    key: "projectName",
    className: "font-bold",
    width: 200,
    fixed: "left",
  },
  {
    title: t("projectManagement.table.projectId"),
    dataIndex: "projectCode",
    key: "projectCode",
    width: 200,
    fixed: "left",
  },
  {
    title: t("projectManagement.table.status"),
    dataIndex: "projectStatus",
    key: "projectStatus",
    width: 140,
    // fixed: "left",
    dmFilter: {
      type: "enum",
      multiple: false,
      options: statusFilterOptions.value,
    },
  },
  {
    title: t("projectManagement.table.iterationStatus"),
    dataIndex: "iterationEnabled",
    key: "iterationEnabled",
    width: 120,
    // fixed: "left",
    dmFilter: {
      type: "enum",
      multiple: false,
      options: iterationFilterOptions.value,
    },
  },
  {
    title: t("projectManagement.table.type"),
    // 类型统一取分类名称 projectTypeCategory（与任务管理一致）；缺失展示占位符。
    dataIndex: "projectTypeCategory",
    key: "projectTypeCategory",
    width: 120,
    customRender: ({ record }) => record.projectTypeCategory ?? "--",
    // fixed: "left",
  },
  {
    title: t("projectManagement.table.description"),
    // 描述列绑定列表接口原始字段 projectDesc，后端无 description 字段。
    dataIndex: "projectDesc",
    key: "projectDesc",
    // className: "font-bold",
    width: 200,
    // fixed: "left",
  },
  // {
  //   title: t("projectManagement.table.memberCount"),
  //   dataIndex: "memberCount",
  //   key: "memberCount",
  //   width: 96,
  //   align: "right",
  //   customCell: () => ({ class: "project-table-number-cell" }),
  //   customHeaderCell: () => ({ class: "project-table-number-header" }),
  // },
  // {
  //   title: t("projectManagement.table.sampleCount"),
  //   dataIndex: "dataCount",
  //   key: "dataCount",
  //   width: 96,
  //   align: "right",
  //   customCell: () => ({ class: "project-table-number-cell" }),
  //   customHeaderCell: () => ({ class: "project-table-number-header" }),
  // },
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
    width: 170,
    fixed: "right",
    align: "center",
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

/** 将人数和样本数量格式化为无小数位的千分位文本。 */
function formatCount(value: number) {
  return formatThousands(value, 0);
}

/** 生成名称/ID 列的复制配置：复制原始文本，悬浮与成功提示文案走项目语言包。 */
function getCopyable(text: string) {
  return {
    text,
    tooltips: [
      t("projectManagement.actions.copy"),
      t("projectManagement.actions.copySuccess"),
    ] as [string, string],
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
      ...(deadlineSortOrder.value
        ? {
            sortField: "deadline" as const,
            ascSort: deadlineSortOrder.value === "ascend",
          }
        : {}),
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

/** 首次进入页面时并行加载统计信息与首屏项目列表。 */
async function initializePage() {
  await Promise.all([loadProjectStatistics(), loadProjectList()]);
}
/** 搜索项目名称并回到第一页。 */
function handleSearch() {
  pagination.current = 1;
  void loadProjectList();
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
  const sortChanged = nextSortOrder !== deadlineSortOrder.value;
  selectedStatus.value = nextStatus;
  selectedIterationEnabled.value = nextIterationEnabled;
  deadlineSortOrder.value = nextSortOrder;
  if (!payload.pagination) return;
  const nextPage = payload.pagination.current ?? 1;
  const nextPageSize = payload.pagination.pageSize ?? pagination.pageSize;
  const pageChanged =
    nextPage !== pagination.current || nextPageSize !== pagination.pageSize;
  pagination.current = filterChanged || sortChanged ? 1 : nextPage;
  pagination.pageSize = nextPageSize;
  // 筛选和排序均由服务端作用于完整结果集，条件变化时重新请求第一页。
  if (filterChanged || sortChanged || pageChanged) {
    void loadProjectList();
  }
}
/** 进入独立新建页；列表保留挂载，返回时无需重建查询控件。 */
function handleCreateProject() {
  void router.push({ name: "project-create" });
}
/** 跳转到 SALT 自主学习记录页，并将记录页路径追加到主布局面包屑。 */
function handleViewProject(record: ProjectListItem) {
  const path = `/project-management/${record.projectCode}`;
  setLayoutPath?.((pathList) => [
    ...pathList,
    { path, title: t("navigation.pages.projectSaltRecord") },
  ]);
  void router.push({
    name: "project-detail",
    params: { id: record.projectCode },
  });
}

/** 进入新建页编辑模式（query 携带项目编码，复用六模块表单）；面包屑由该页自行设置。 */
function handleEditProject(record: ProjectListItem) {
  void router.push({
    name: "project-create",
    query: { projectCode: record.projectCode },
  });
}

/** 进入 v0.8 新版项目任务二级页；面包屑由任务页自行设置。 */
function handleViewProjectTasks(record: ProjectListItem) {
  void router.push({
    name: "project-task-v2",
    params: { id: record.projectCode },
  });
}

/** 确认删除项目，并在删除成功后刷新列表和统计数据。 */
function handleDeleteProject(record: ProjectListItem) {
  Modal.confirm({
    class: "app-delete-confirm",
    okButtonProps: { danger: true },
    okType: "primary",
    title: t("projectManagement.delete.title"),
    content: t("projectManagement.delete.confirm", {
      name: record.projectName,
    }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    async onOk() {
      try {
        await deleteProjectApi(record.projectCode);
        await initializePage();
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
/** 首次直达新建页不请求隐藏列表，返回列表时再刷新真实数据。 */
onMounted(() => {
  if (!isCreating.value) void initializePage();
});
/** 子路由退出时刷新数据；原分页、筛选与排序实例继续保留。 */
watch(isCreating, (creating, wasCreating) => {
  if (!creating && wasCreating) void initializePage();
});
</script>

<template>
  <div class="project-management-route">
    <div v-show="!isCreating" class="project-management-page">
      <div class="project-summary">
        <div v-for="card in cards" :key="card.tone" class="summary-card">
          <div class="summary-card__icon"><component :is="card.icon" /></div>
          <div class="summary-card__content">
            <span>{{ card.label }}</span>
            <strong>{{ card.value }}</strong>
          </div>
        </div>
      </div>
      <section class="project-list">
        <DmAppTable
          row-key="projectId"
          :table-title="t('projectManagement.table.title')"
          :columns="columns"
          :data-source="tableData"
          mode="service"
          :loading="loading"
          :scroll="{ x: 1220 }"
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
              <!-- 名称列：文本后置复制图标，复制原始项目名称。 -->
              <TypographyText :copyable="getCopyable(record.projectName)">{{
                record.projectName
              }}</TypographyText> </template
            ><template v-else-if="column.key === 'projectStatus'">
              <Tag :class="getProjectStatus(record).className">{{
                getProjectStatus(record).label
              }}</Tag> </template
            ><template v-else-if="column.key === 'iterationEnabled'">
              <Tag
                :class="getIterationStatus(record.iterationEnabled).className"
                >{{ getIterationStatus(record.iterationEnabled).label }}</Tag
              > </template
            ><template v-else-if="column.key === 'projectCode'">
              <!-- ID 列展示千分位数字，复制不含千分位的原始 ID 文本便于直接粘贴。 -->
              <TypographyText
                :copyable="getCopyable(String(record.projectCode))"
                >{{ record.projectCode }}</TypographyText
              >
            </template>
            <template v-else-if="column.key === 'dataCount'">
              {{ formatCount(record.dataCount) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <div class="table-actions">
                <!-- <a-button
                  type="link"
                  size="small"
                  @click="handleViewProject(record)"
                  >{{ t("projectManagement.actions.view") }}
                </a-button> -->
                <a-button
                  type="link"
                  size="small"
                  @click="handleEditProject(record)"
                  >{{ t("projectManagement.actions.edit") }}
                </a-button>
                <a-button
                  type="link"
                  size="small"
                  @click="handleViewProjectTasks(record)"
                  >{{ t("projectManagement.actions.detail") }}
                </a-button>
                <!-- SALT 记录仅对开启自主迭代的项目存在，未开启项目隐藏入口。 -->
                <a-button
                  v-if="record.iterationEnabled"
                  type="link"
                  size="small"
                  @click="handleViewProject(record)"
                  >{{ t("projectManagement.actions.record") }}
                </a-button>
                <a-button
                  type="link"
                  danger
                  size="small"
                  @click="handleDeleteProject(record)"
                >
                  {{ t("projectManagement.actions.delete") }}
                </a-button>
              </div>
            </template></template
          >
        </DmAppTable>
      </section>
    </div>
    <router-view />
  </div>
</template>

<style scoped>
.project-management-route {
  width: 100%;
  height: 100%;
  min-height: 0;
}

.project-management-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  gap: 16px;
  background: var(--dm-bg-layout);
  overflow: hidden;
}

.project-summary {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.summary-card {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 16px;
  height: 108px;
  padding: 16px 32px;
  border: 0;
  border-radius: 8px;
  background: var(--dm-bg-container);
  box-shadow: none;
}
.summary-card[class*="dm-card-"] {
  background: var(--dm-bg-container);
  border-color: transparent;
  color: inherit;
}
.summary-card :deep(.ant-card-body) {
  padding: 16px;
}

.summary-card__icon {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  place-items: center;
  border-radius: 50%;
  color: #1677ff !important;
  background: #edf5ff;
  font-size: 20px;
}

.summary-card__icon :deep(svg) {
  width: 20px;
  height: 20px;
}

.summary-card__content {
  min-width: 0;
}

.summary-card span {
  display: block;
  font-size: 0.13rem;
  font-weight: 400;
}

.summary-card strong {
  display: block;
  margin-top: 10px;
  color: var(--dm-text);
  font-size: 0.28rem;
  font-weight: 400;
  line-height: 1;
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
  width: min(240px, 100%);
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
</style>
