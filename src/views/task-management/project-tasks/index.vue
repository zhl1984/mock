<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { message, Modal } from "ant-design-vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import DmAppTable from "@/components/Table/index.vue";
import { getProjectTaskDataStatisticsMock } from "@/api/project-task-statistics";
import ProjectTaskStatistics from "./components/ProjectTaskStatistics.vue";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import { PROJECT_TYPE_CATEGORIES } from "@/views/project-management/project-type-options";
import { getProjectReviewerCount } from "@/views/project-management/utils";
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

// 任务入口保留历史项目编号和状态，其余配置与项目详情共用同一快照。
const legacyProjects: Record<string, { code: string; status: string }> = {
  PJ202609220001: { code: "PJ202609230001", status: "running" },
  PJ202609220002: { code: "PJ202609230002", status: "running" },
  PJ202609220003: { code: "PJ202609230003", status: "abnormal" },
};
const projectStatusKeys: Record<string, string> = {
  PROCESSING: "processing",
  RUNNING: "running",
  COMPLETED: "completed",
  FAILED: "failed",
};

const projectInfo = computed(() => {
  const projectCode = String(route.params.id ?? "");
  return getLocalProjectDetail(
    legacyProjects[projectCode]?.code ?? projectCode,
  );
});

/** 按行从左到右组织十项配置，缺失数据不使用其他项目的配置补齐。 */
const basicInfoFields = computed(() => {
  const project = projectInfo.value;
  const empty = t("projectManagement.modal.scene.detailEmpty");
  const type = PROJECT_TYPE_CATEGORIES.flatMap(
    (category) => category.options,
  ).find((option) => option.value === project?.projectType);
  const legacy = legacyProjects[String(route.params.id ?? "")];
  const status = legacy
    ? t(`taskManagement.status.${legacy.status}`)
    : project
      ? t(
          `projectManagement.status.${projectStatusKeys[project.projectStatus]}`,
        )
      : empty;
  // 未知开关不能误报为未开启，已保存布尔值才转换为开关文案。
  const enabledText = (value: boolean | undefined): string =>
    value === undefined
      ? empty
      : t(
          value
            ? "projectManagement.iteration.enabled"
            : "projectManagement.iteration.disabled",
        );
  return [
    { key: "projectName", value: project?.projectName || empty },
    { key: "sceneType", value: project?.sceneName || empty },
    { key: "projectType", value: type?.label ?? project?.projectType ?? empty },
    { key: "status", value: status },
    { key: "startTime", value: project?.startDate || empty },
    { key: "deadline", value: project?.deadline || empty },
    { key: "labelTemplate", value: project?.labelTemplate?.name || empty },
    {
      key: "qualityLevels",
      value: project ? String(getProjectReviewerCount(project)) : empty,
    },
    { key: "preAnnotation", value: enabledText(project?.preAnnotationEnabled) },
    { key: "saltLearning", value: enabledText(project?.iterationEnabled) },
  ];
});

const taskRows = ref<ProjectTaskRow[]>([]);
// 两个入口复用原型的数据分布演示值，独立于任务状态统计。
const projectStatistics = getProjectTaskDataStatisticsMock();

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

function openTaskDetail(row: ProjectTaskRow): void {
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
      onOk: () => {
        taskRows.value = claimProjectTaskMock(
          String(route.params.id ?? ""),
          row.id,
        );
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

function confirmReassign(): void {
  if (!reassignTask.value || !reassignAssignee.value) {
    message.warning(t("projectManagement.detail.feedback.selectMember"));
    return;
  }
  const projectCode = String(route.params.id ?? "");
  taskRows.value = reassignProjectTaskMock(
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

onMounted(() => {
  const projectCode = String(route.params.id ?? "");
  taskRows.value = getProjectTaskMockRows(projectCode);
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
});
</script>

<template>
  <main class="project-task-page">
    <div class="project-task-summary-grid">
      <a-card :bordered="false" class="project-task-basic-info">
        <section class="project-task-info-section">
          <h2 class="project-task-info-title font-xl">
            {{ t("taskManagement.projectTasks.basicInfo.title") }}
          </h2>
          <dl class="project-task-basic-info-grid">
            <div v-for="field in basicInfoFields" :key="field.key">
              <dt>
                {{ t(`taskManagement.projectTasks.basicInfo.${field.key}`) }}
              </dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>
        </section>
      </a-card>
      <ProjectTaskStatistics :rows="taskRows" :data="projectStatistics" />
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

.project-task-basic-info {
  flex: 0 0 auto;
  height: 260px;
  min-width: 0;
  border: 0;
  border-radius: 8px;
  box-shadow: none;
}

.project-task-info-title {
  margin: 0 0 16px;
  color: var(--dm-text);
  font-weight: 600;
}

.project-task-info-section {
  min-width: 0;
}

.project-task-basic-info :deep(.ant-card-body) {
  height: 100%;
  overflow: auto;
  padding: 20px;
}

.project-task-summary-grid {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: minmax(0, 1.2fr) 400px minmax(360px, 1.3fr);
  gap: 16px;
}

.project-task-basic-info-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 15px 20px;
  margin: 0;
  line-height: 22px;
}

.project-task-basic-info-grid > div {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
}

.project-task-basic-info-grid dt {
  flex: 0 0 auto;
  color: var(--dm-text-3);
}

.project-task-basic-info-grid dd {
  min-width: 0;
  margin: 0;
  color: var(--dm-text);
  overflow-wrap: anywhere;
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

@media (max-width: 480px) {
  .project-task-basic-info-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 1280px) {
  .project-task-page {
    overflow: auto;
  }
  .project-task-summary-grid {
    grid-template-columns: 400px minmax(0, 1fr);
  }
  .project-task-basic-info {
    grid-column: 1 / -1;
  }
  .project-task-content {
    flex: 0 0 500px;
  }
}
@media (max-width: 760px) {
  .project-task-summary-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
