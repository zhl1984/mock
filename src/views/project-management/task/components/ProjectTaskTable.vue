<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message, Tag } from "ant-design-vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import DmAppTable from "@/components/Table/index.vue";
import type {
  DmFilterOption,
  DmTableColumn,
  DmTableQuery,
} from "@/components/Table/types";
import { getAnnotationTaskListApi } from "@/api/annotation-task";
import { formatDateTime, formatThousands } from "@/utils/format";
import type { AnnotationTaskStatus } from "@/views/annotation-task/types";
// 重新指派弹窗直接复用旧版项目详情页的既有组件；旧页面约定保持不动，不搬迁不复制。
import ReassignModal from "@/views/project-details/components/ReassignModal.vue";
import type { ProjectTaskDisplay } from "../types";

/** v0.8 设计稿任务时间为分钟级展示。 */
const TASK_TIME_FORMAT = "YYYY-MM-DD HH:mm";

const props = defineProps<{
  /** 项目业务编码，作为任务列表的服务端查询条件。 */
  projectCode: string;
}>();

const { t } = useI18n();
const router = useRouter();

const keyword = ref("");
const tableData = ref<ProjectTaskDisplay[]>([]);
const loading = ref(false);
const failed = ref(false);
const selectedStatus = ref<AnnotationTaskStatus>();
const deadlineSortOrder = ref<"ascend" | "descend">();
const pagination = reactive({ current: 1, pageSize: 10, total: 0 });

/** 任务状态标签文案与主题色，与旧版项目详情页任务列表保持一致。 */
const statusMap: Record<
  AnnotationTaskStatus,
  { label: string; className: string }
> = {
  annotating: {
    label: t("projectManagement.detail.status.annotating"),
    className: "dm-tag-2",
  },
  qualityChecking: {
    label: t("projectManagement.detail.status.qualityChecking"),
    className: "dm-tag-1",
  },
  reworking: {
    label: t("projectManagement.detail.status.reworking"),
    className: "dm-tag-5",
  },
  completed: {
    label: t("projectManagement.detail.status.completed"),
    className: "dm-tag-3",
  },
};

/** 状态筛选项与状态标签共用同一套文案。 */
const statusFilterOptions = computed<DmFilterOption[]>(() =>
  (Object.keys(statusMap) as AnnotationTaskStatus[]).map((value) => ({
    value,
    label: statusMap[value].label,
  })),
);

const columns = computed<DmTableColumn<ProjectTaskDisplay>[]>(() => [
  {
    title: t("projectManagement.detail.table.name"),
    dataIndex: "displayName",
    key: "displayName",
    className: "font-bold",
    width: 300,
    fixed: "left",
  },
  {
    title: t("projectManagement.detail.table.status"),
    dataIndex: "status",
    key: "status",
    width: 140,
    dmFilter: {
      type: "enum",
      multiple: false,
      options: statusFilterOptions.value,
    },
  },
  {
    title: t("projectManagement.detail.table.assignee"),
    dataIndex: "assigneeName",
    key: "assigneeName",
    width: 140,
  },
  {
    title: t("projectManagement.detail.table.sampleCount"),
    dataIndex: "sampleCount",
    key: "sampleCount",
    width: 140,
    align: "right",
    customRender: ({ record }) => record.sampleCountDisplay,
  },
  {
    title: t("projectManagement.detail.table.startedAt"),
    dataIndex: "startedAt",
    key: "startedAt",
    width: 160,
    customRender: ({ record }) => record.startedAtDisplay,
  },
  {
    title: t("projectManagement.detail.table.deadlineAt"),
    dataIndex: "deadlineAt",
    key: "deadlineAt",
    sorter: true,
    width: 160,
    customRender: ({ record }) => record.deadlineAtDisplay,
  },
  {
    title: t("projectManagement.detail.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    width: 140,
    fixed: "right",
  },
]);

/** 返回任务状态展示配置，兼容表格插槽的宽泛记录类型。 */
function getTaskStatus(status: unknown) {
  if (typeof status === "string" && status in statusMap) {
    return statusMap[status as AnnotationTaskStatus];
  }
  return { label: "--", className: "" };
}

/** 按当前搜索、筛选、排序与分页条件请求项目任务列表（真实接口）。 */
async function loadTaskList() {
  loading.value = true;
  failed.value = false;
  try {
    const result = await getAnnotationTaskListApi({
      projectCode: props.projectCode,
      keyword: keyword.value,
      page: pagination.current,
      pageSize: pagination.pageSize,
      status: selectedStatus.value ?? "all",
      ...(deadlineSortOrder.value
        ? {
            sortField: "deadline" as const,
            ascSort: deadlineSortOrder.value === "ascend",
          }
        : {}),
    });
    tableData.value = result.list.map((task) => ({
      ...task,
      // 展示字段仅在调用层生成，排序与接口参数仍使用原始字段。
      startedAtDisplay: formatDateTime(task.startedAt, TASK_TIME_FORMAT),
      deadlineAtDisplay: formatDateTime(task.deadlineAt, TASK_TIME_FORMAT),
      sampleCountDisplay: formatThousands(task.sampleCount, 0),
    }));
    pagination.total = result.total;
  } catch (error) {
    // 失败时清空旧数据并进入失败态，提供重试入口。
    tableData.value = [];
    pagination.total = 0;
    failed.value = true;
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.taskOverview.taskListFailed"),
    );
  } finally {
    loading.value = false;
  }
}

/** 搜索任务并回到第一页。 */
function handleSearch() {
  pagination.current = 1;
  void loadTaskList();
}

/** 响应任务列表的状态筛选、截止时间排序和分页。 */
function handleFilter(payload: DmTableQuery) {
  const nextStatus = parseTaskStatusFilter(payload.filters.status);
  const nextSortOrder =
    payload.sorter?.field === "deadlineAt" ? payload.sorter.order : undefined;
  const nextPageSize = payload.pagination.pageSize ?? pagination.pageSize;
  const statusChanged = nextStatus !== selectedStatus.value;
  const sortChanged = nextSortOrder !== deadlineSortOrder.value;
  const pageSizeChanged = nextPageSize !== pagination.pageSize;
  selectedStatus.value = nextStatus;
  deadlineSortOrder.value = nextSortOrder;
  pagination.pageSize = nextPageSize;
  // 筛选和排序由服务端作用于完整任务集，条件变化时从第一页重新查询。
  if (statusChanged || sortChanged || pageSizeChanged) {
    pagination.current = 1;
    void loadTaskList();
    return;
  }
  const nextPage = payload.pagination.current ?? 1;
  if (nextPage !== pagination.current) {
    pagination.current = nextPage;
    void loadTaskList();
  }
}

/** 将状态筛选值收窄为项目任务支持的单个状态。 */
function parseTaskStatusFilter(
  value: unknown,
): AnnotationTaskStatus | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate === "annotating" ||
    candidate === "qualityChecking" ||
    candidate === "reworking" ||
    candidate === "completed"
    ? candidate
    : undefined;
}

/** 进入既有标注任务详情页（按 v0.8 设计稿行操作为「详情」）。 */
function handleViewTask(task: ProjectTaskDisplay) {
  void router.push({
    name: "annotation-task-detail",
    params: { id: task.id },
  });
}

/** 重新指派弹窗开关与当前操作任务；弹窗内部自行加载成员并提交指派。 */
const reassignOpen = ref(false);
const reassignTask = ref<ProjectTaskDisplay>();

/** 打开重新指派弹窗并记录当前任务。 */
function handleReassign(task: ProjectTaskDisplay) {
  reassignTask.value = task;
  reassignOpen.value = true;
}

/** 失败态重试。 */
function handleRetry() {
  void loadTaskList();
}

/** 首次挂载加载首屏任务列表；面包屑与标题由页面入口统一处理。 */
onMounted(() => {
  void loadTaskList();
});

// 切换项目编码时复位查询条件并重新加载，避免残留上一项目的筛选状态。
watch(
  () => props.projectCode,
  () => {
    pagination.current = 1;
    selectedStatus.value = undefined;
    deadlineSortOrder.value = undefined;
    void loadTaskList();
  },
);
</script>

<template>
  <section class="project-task-table">
    <a-result
      v-if="failed"
      status="warning"
      :title="t('projectManagement.taskOverview.taskListFailed')"
      ><template #extra>
        <a-button @click="handleRetry">{{
          t("projectManagement.modal.retry")
        }}</a-button>
      </template></a-result
    >
    <DmAppTable
      v-else
      row-key="id"
      :table-title="t('projectManagement.detail.table.title')"
      :columns="columns"
      :data-source="tableData"
      mode="service"
      :loading="loading"
      :scroll="{ x: 1180 }"
      :pagination="pagination"
      @filter="handleFilter"
    >
      <template #titleTool>
        <DmInput
          v-model:value="keyword"
          class="ptt-keyword"
          :placeholder="t('projectManagement.detail.searchPlaceholder')"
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
        <template v-if="column.key === 'status'">
          <Tag :class="getTaskStatus(record.status).className">{{
            getTaskStatus(record.status).label
          }}</Tag>
        </template>
        <template v-else-if="column.key === 'actions'">
          <div class="table-actions">
            <a-button
              type="link"
              size="small"
              @click="handleViewTask(record)"
              >{{ t("projectManagement.actions.detail") }}</a-button
            >
            <a-button
              type="link"
              size="small"
              @click="handleReassign(record)"
              >{{ t("projectManagement.detail.actions.reassign") }}</a-button
            >
          </div>
        </template>
      </template>
    </DmAppTable>
    <!-- 指派成功后刷新当前页任务列表，处理人列随最新指派结果回显。 -->
    <ReassignModal
      v-model:open="reassignOpen"
      :project-code="projectCode"
      :task="reassignTask"
      @assigned="loadTaskList"
    />
  </section>
</template>

<style scoped>
/* 任务列表卡：白色容器承载服务端表格，页面整体滚动时表格自然展开。 */
.project-task-table {
  box-sizing: border-box;
  padding: 20px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.ptt-keyword {
  width: max(20vw, 200px);
}
</style>
