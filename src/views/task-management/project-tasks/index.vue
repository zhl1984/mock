<script setup lang="ts">
import { computed, inject, ref, watch, onMounted, onBeforeUnmount } from "vue";
import { message, Modal } from "ant-design-vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import DmAppTable from "@/components/Table/index.vue";
import { LANE_LINE_PROJECT_CODE } from "@/api/project-design-seed";
import { getProjectTaskDataStatisticsMock } from "@/api/project-task-statistics";
import ProjectTaskStatistics from "./components/ProjectTaskStatistics.vue";
import ProjectDailyProduction from "./components/ProjectDailyProduction.vue";
import LlmProjectControls from "./components/LlmProjectControls.vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import {
  claimProjectTaskMock,
  getProjectTaskMockRows,
  reassignProjectTaskMock,
  type ProjectTaskRow,
  type ProjectTaskStatus,
  type ProjectTaskType,
} from "../project-task-mock";

const props = defineProps<{ entryRole?: "manager" | "operator" }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const searchInput = ref("");
const reassignOpen = ref(false);
const reassignTask = ref<ProjectTaskRow | null>(null);
const reassignAssignee = ref<string>();
const managerEntry = computed(
  () =>
    props.entryRole === "manager" ||
    (props.entryRole !== "operator" &&
      route.name === "project-management-tasks"),
);
const reassignOptions = [
  { label: "林玥", value: "林玥" },
  { label: "周衡", value: "周衡" },
  { label: "陈思远", value: "陈思远" },
];

// 当前路由的项目编号用于加载独立的日生产量演示趋势。
const projectCode = computed(() => String(route.params.id ?? ""));

const taskRows = ref<ProjectTaskRow[]>([]);
/** 工作台返回后重新读取同一份任务记录，避免审核进度停留在旧列表。 */
async function refreshTaskRows(): Promise<void> {
  try {
    taskRows.value = await getProjectTaskMockRows(projectCode.value);
  } catch (error: unknown) {
    message.error(
      error instanceof Error ? error.message : t("common.mockLoadFailed"),
    );
  }
}
const isLlmProject = computed(() =>
  taskRows.value.some((row) => row.id.startsWith("llm-")),
);
/** 新类型按唯一样本所在标注任务统计，不能把各级质检成员重复计入数据总量。 */
const projectStatistics = computed(() => {
  if (!isLlmProject.value)
    return getProjectTaskDataStatisticsMock(projectCode.value);
  const data = {
    pending: 0,
    annotation: 0,
    review: 0,
    rework: 0,
    completed: 0,
  };
  for (const row of taskRows.value.filter(
    (item) => item.type === "annotation",
  )) {
    const key =
      row.llmState === t("llmImageProject.published")
        ? "completed"
        : row.rework
          ? "rework"
          : row.status === "pending"
            ? "pending"
            : row.status === "completed"
              ? "review"
              : "annotation";
    data[key] += row.sampleTotal;
  }
  return data;
});
/** 工作台在新标签页完成后，返回原列表立即同步最新质检状态。 */
function handleWindowFocus(): void {
  void refreshTaskRows();
}
onMounted(() => window.addEventListener("focus", handleWindowFocus));
onBeforeUnmount(() => window.removeEventListener("focus", handleWindowFocus));

const typeOptions = computed(() => [
  {
    label: t("taskManagement.projectTasks.type.annotation"),
    value: "annotation",
  },
  { label: t("taskManagement.projectTasks.type.review"), value: "review" },
]);
const statusOptions = computed(() => [
  {
    label: t("taskManagement.projectTasks.status.pending"),
    value: "pending",
  },
  {
    label: t("taskManagement.projectTasks.status.running"),
    value: "running",
  },
  {
    label: t("taskManagement.projectTasks.status.completed"),
    value: "completed",
  },
]);

const columns = computed<DmTableColumn<ProjectTaskRow>[]>(() => [
  {
    title: t("taskManagement.projectTasks.table.taskName"),
    dataIndex: "taskName",
    key: "taskName",
    className: "table-bold-cell",
    fixed: "left",
    width: 260,
  },
  {
    title: t("taskManagement.projectTasks.table.type"),
    dataIndex: "type",
    key: "type",
    width: 120,
    dmFilter: { type: "enum", multiple: false, options: typeOptions.value },
  },
  {
    title: t("taskManagement.projectTasks.table.status"),
    dataIndex: "status",
    key: "status",
    width: 120,
    dmFilter: { type: "enum", multiple: false, options: statusOptions.value },
  },
  {
    title: t("taskManagement.projectTasks.table.sampleTotal"),
    dataIndex: "sampleTotal",
    key: "sampleTotal",
    width: 120,
    align: "right",
  },
  {
    title: t("taskManagement.projectTasks.table.processedSamples"),
    dataIndex: "processedSamples",
    key: "processedSamples",
    width: 160,
    align: "right",
  },
  {
    title: t("taskManagement.projectTasks.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 220,
  },
]);

function getTypeText(type: ProjectTaskType): string {
  return t(`taskManagement.projectTasks.type.${type}`);
}

function getStatusText(status: ProjectTaskStatus): string {
  return t(`taskManagement.projectTasks.status.${status}`);
}

function getTaskActionText(row: ProjectTaskRow): string {
  return row.status === "pending"
    ? t("taskManagement.projectTasks.actions.claim")
    : getTypeText(row.type);
}

/** 根据项目和任务类型打开相应的工作台或任务详情。 */
function openTaskDetail(row: ProjectTaskRow): void {
  // 车道线项目的批次直接进入独立工作台，并保留项目和任务上下文。
  if (projectCode.value === LANE_LINE_PROJECT_CODE) {
    void router.push({
      name: "lane-line-designer",
      query: { projectId: projectCode.value, taskId: row.id },
    });
    return;
  }
  const taskRouteName =
    row.type === "annotation"
      ? managerEntry.value
        ? "project-management-task-annotation-detail"
        : "project-task-annotation-detail"
      : managerEntry.value
        ? "project-management-task-review-detail"
        : "project-task-review-detail";
  void router.push({
    name: taskRouteName,
    params: {
      projectId: String(route.params.id ?? ""),
      taskId: row.id,
    },
  });
}

function handleTaskAction(row: ProjectTaskRow): void {
  if (row.status === "completed") return;
  if (row.status === "pending") {
    Modal.confirm({
      title: t("taskManagement.projectTasks.claim.title"),
      content: t("taskManagement.projectTasks.claim.content"),
      okText: t("taskManagement.projectTasks.claim.confirm"),
      cancelText: t("common.cancel"),
      onOk: async () => {
        try {
          taskRows.value = await claimProjectTaskMock(
            String(route.params.id ?? ""),
            row.id,
          );
        } catch (error: unknown) {
          // 保存失败保持待领取状态，不提前展示成功结果。
          message.error(
            error instanceof Error
              ? error.message
              : t("annotationTask.feedback.actionFailed"),
          );
        }
      },
    });
    return;
  }
  openTaskDetail(row);
}

function handleManagerView(row: ProjectTaskRow): void {
  openTaskDetail(row);
}

function openReassign(row: ProjectTaskRow): void {
  reassignTask.value = row;
  reassignAssignee.value =
    row.assigneeName === "未分配" ? undefined : row.assigneeName;
  reassignOpen.value = true;
}

async function confirmReassign(): Promise<void> {
  if (!reassignTask.value || !reassignAssignee.value) {
    message.warning(t("projectManagement.detail.feedback.selectMember"));
    return;
  }
  try {
    const projectCode = String(route.params.id ?? "");
    taskRows.value = await reassignProjectTaskMock(
      projectCode,
      reassignTask.value.id,
      reassignAssignee.value,
    );
    message.success(
      t("projectManagement.detail.feedback.reassignSuccess", {
        name: reassignAssignee.value,
      }),
    );
    reassignOpen.value = false;
  } catch (error: unknown) {
    // 弹窗保留原选择，允许存储恢复后重试。
    message.error(
      error instanceof Error
        ? error.message
        : t("annotationTask.feedback.actionFailed"),
    );
  }
}

const pagination = computed(() => ({
  current: 1,
  pageSize: 20,
  total: taskRows.value.length,
  showSizeChanger: true,
  pageSizeOptions: ["10", "20", "50"],
  showTotal: (total: number, range: [number, number]) =>
    t("taskManagement.paginationTotal", {
      end: range[1],
      start: range[0],
      total,
    }),
}));

// 复用同一路由组件切换项目时重新加载，避免残留上个项目的任务。
watch(
  projectCode,
  async (projectCode) => {
    taskRows.value = [];
    try {
      taskRows.value = await getProjectTaskMockRows(projectCode);
    } catch (error: unknown) {
      // 损坏记录不回填默认任务，避免掩盖已保存状态。
      message.error(
        error instanceof Error
          ? error.message
          : t("projectManagement.feedback.loadFailed"),
      );
    }
    const fromProjectManagement = route.name === "project-management-tasks";
    const parentPath = fromProjectManagement
      ? "/project-management"
      : "/task-management";
    const parentTitleKey = fromProjectManagement
      ? "navigation.menus.projectManagement"
      : "navigation.menus.taskManagement";
    const path = `${parentPath}/${projectCode}/tasks`;
    setLayoutPath?.(() => [
      {
        path: parentPath,
        title: t(parentTitleKey),
      },
      { path, title: t("navigation.pages.projectTasks") },
    ]);
  },
  { immediate: true },
);
</script>

<template>
  <main class="project-task-page">
    <div class="project-task-summary-grid">
      <ProjectTaskStatistics :rows="taskRows" :data="projectStatistics" />
      <ProjectDailyProduction :project-code="projectCode" />
    </div>

    <a-card :bordered="false" class="project-task-content management-list-card">
      <DmAppTable
        row-key="id"
        :table-title="t('taskManagement.projectTasks.table.title')"
        :columns="columns"
        :data-source="taskRows"
        mode="client"
        :pagination="pagination"
        :scroll="{ x: 880 }"
      >
        <template #titleTool>
          <a-input
            v-model:value="searchInput"
            allow-clear
            size="large"
            class="management-list-search"
            :placeholder="t('taskManagement.projectTasks.searchPlaceholder')"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'type'">
            {{ getTypeText(record.type) }}
          </template>
          <template v-else-if="column.key === 'status'">
            {{ getStatusText(record.status) }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button
                type="link"
                :disabled="!managerEntry && record.status === 'completed'"
                @click="
                  managerEntry
                    ? handleManagerView(record)
                    : handleTaskAction(record)
                "
              >
                {{
                  managerEntry
                    ? t("projectManagement.detail.actions.view")
                    : getTaskActionText(record)
                }}
              </a-button>
              <a-button
                v-if="managerEntry"
                type="link"
                :disabled="record.status === 'completed'"
                @click="openReassign(record)"
              >
                {{ t("projectManagement.detail.actions.reassign") }}
              </a-button>
              <LlmProjectControls
                v-if="record.isTrial && record.type === 'annotation'"
                :project-code="projectCode"
                :task-id="record.id"
                @changed="refreshTaskRows"
              />
            </div>
          </template>
        </template>
        <template #emptyText>
          <a-empty :description="t('taskManagement.empty')" />
        </template>
      </DmAppTable>
    </a-card>
    <a-modal
      :open="reassignOpen"
      :title="t('projectManagement.detail.reassign.title')"
      @cancel="reassignOpen = false"
      @ok="confirmReassign"
    >
      <p>{{ t("projectManagement.detail.reassign.subtitle") }}</p>
      <a-select
        v-model:value="reassignAssignee"
        style="width: 100%"
        :options="reassignOptions"
        :placeholder="t('projectManagement.detail.reassign.newAssignee')"
      />
    </a-modal>
  </main>
</template>

<style scoped lang="less">
.project-task-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.project-task-summary-grid {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: minmax(360px, 26fr) minmax(0, 40fr) minmax(0, 34fr);
  gap: 16px;
}

.project-task-content {
  display: flex;
  flex: 1 1 auto;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border: 0;
  border-radius: 8px;
  box-shadow: none;
}

.project-task-content :deep(.ant-card-body) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 20px;
}

@media (max-width: 1600px) {
  .project-task-page {
    overflow: auto;
  }
  .project-task-content {
    flex: 0 0 500px;
  }
}
@media (max-width: 1120px) {
  .project-task-summary-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
