<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { message } from "ant-design-vue";
import { SearchOutlined } from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

type ProjectTaskType = "annotation" | "review";
type ProjectTaskStatus = "running" | "completed";

type ProjectTaskRow = {
  id: string;
  taskName: string;
  type: ProjectTaskType;
  status: ProjectTaskStatus;
  sampleTotal: number;
  unclaimedSamples: number;
  claimedSamples: number;
  processedSamples: number;
};

type ProjectBasicInfo = {
  projectName: string;
  status: "running";
  annotationType: string;
  owner: string;
  deadline: string;
  description: string;
};

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const searchInput = ref("");

const projectInfoMap: Record<string, ProjectBasicInfo> = {
  PJ202609220001: {
    projectName: "医学影像项目",
    status: "running",
    annotationType: "图像",
    owner: "未分配",
    deadline: "2026-10-08",
    description: "医学影像目标检测任务",
  },
  PJ202609220002: {
    projectName: "城市点云项目",
    status: "running",
    annotationType: "点云",
    owner: "未分配",
    deadline: "2026-10-12",
    description: "城市道路三维点云标注",
  },
  PJ202609220003: {
    projectName: "客服文本项目",
    status: "running",
    annotationType: "文本",
    owner: "未分配",
    deadline: "2026-10-15",
    description: "客服对话文本处理任务",
  },
};

const projectInfo = computed<ProjectBasicInfo>(() => {
  const projectCode = String(route.params.id ?? "");
  return projectInfoMap[projectCode] ?? projectInfoMap.PJ202609220001;
});

const mockRows: ProjectTaskRow[] = [
  {
    id: "project-task-1",
    taskName: "医学影像标注任务",
    type: "annotation",
    status: "running",
    sampleTotal: 1200,
    unclaimedSamples: 320,
    claimedSamples: 880,
    processedSamples: 640,
  },
  {
    id: "project-task-2",
    taskName: "医学影像审核任务",
    type: "review",
    status: "running",
    sampleTotal: 640,
    unclaimedSamples: 180,
    claimedSamples: 460,
    processedSamples: 280,
  },
  {
    id: "project-task-3",
    taskName: "历史影像标注任务",
    type: "annotation",
    status: "completed",
    sampleTotal: 800,
    unclaimedSamples: 0,
    claimedSamples: 800,
    processedSamples: 800,
  },
  {
    id: "project-task-4",
    taskName: "历史影像审核任务",
    type: "review",
    status: "completed",
    sampleTotal: 800,
    unclaimedSamples: 0,
    claimedSamples: 800,
    processedSamples: 800,
  },
];

const typeOptions = computed(() => [
  {
    label: t("taskManagement.projectTasks.type.annotation"),
    value: "annotation",
  },
  { label: t("taskManagement.projectTasks.type.review"), value: "review" },
]);
const statusOptions = computed(() => [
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
    title: t("taskManagement.projectTasks.table.unclaimedSamples"),
    dataIndex: "unclaimedSamples",
    key: "unclaimedSamples",
    width: 140,
    align: "right",
  },
  {
    title: t("taskManagement.projectTasks.table.claimedSamples"),
    dataIndex: "claimedSamples",
    key: "claimedSamples",
    width: 140,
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
    width: 120,
  },
]);

function getTypeText(type: ProjectTaskType): string {
  return t(`taskManagement.projectTasks.type.${type}`);
}

function getStatusText(status: ProjectTaskStatus): string {
  return t(`taskManagement.projectTasks.status.${status}`);
}

function handleTaskAction(row: ProjectTaskRow): void {
  if (row.status === "completed") return;
  message.info(t("taskManagement.feedback.projectBuilding"));
}

const pagination = computed(() => ({
  current: 1,
  pageSize: 20,
  total: mockRows.length,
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
    <a-card
      :bordered="false"
      class="project-task-basic-info"
      :title="t('taskManagement.projectTasks.basicInfo.title')"
    >
      <dl class="project-task-basic-info-grid">
        <div>
          <dt>{{ t("taskManagement.projectTasks.basicInfo.projectName") }}</dt>
          <dd>{{ projectInfo.projectName }}</dd>
        </div>
        <div>
          <dt>{{ t("taskManagement.projectTasks.basicInfo.status") }}</dt>
          <dd>
            <a-tag :bordered="false">
              {{ t(`taskManagement.status.${projectInfo.status}`) }}
            </a-tag>
          </dd>
        </div>
        <div>
          <dt>
            {{ t("taskManagement.projectTasks.basicInfo.annotationType") }}
          </dt>
          <dd>{{ projectInfo.annotationType }}</dd>
        </div>
        <div>
          <dt>{{ t("taskManagement.projectTasks.basicInfo.owner") }}</dt>
          <dd>{{ projectInfo.owner }}</dd>
        </div>
        <div>
          <dt>{{ t("taskManagement.projectTasks.basicInfo.deadline") }}</dt>
          <dd>{{ projectInfo.deadline }}</dd>
        </div>
        <div>
          <dt>{{ t("taskManagement.projectTasks.basicInfo.description") }}</dt>
          <dd>{{ projectInfo.description }}</dd>
        </div>
      </dl>
    </a-card>

    <a-card :bordered="false" class="project-task-content">
      <DmAppTable
        row-key="id"
        :table-title="t('taskManagement.projectTasks.table.title')"
        :columns="columns"
        :data-source="mockRows"
        mode="client"
        :pagination="pagination"
        :scroll="{ x: 1160 }"
      >
        <template #titleTool>
          <a-input
            v-model:value="searchInput"
            allow-clear
            size="large"
            class="project-task-search"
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
                :disabled="record.status === 'completed'"
                @click="handleTaskAction(record)"
              >
                {{ getTypeText(record.type) }}
              </a-button>
            </div>
          </template>
        </template>
        <template #emptyText>
          <a-empty :description="t('taskManagement.empty')" />
        </template>
      </DmAppTable>
    </a-card>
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
  border: 0;
  border-radius: 8px;
  box-shadow: none;
}

.project-task-basic-info :deep(.ant-card-head) {
  min-height: 56px;
  padding: 0 32px;
  border-bottom: 0;
}

.project-task-basic-info :deep(.ant-card-head-title) {
  padding: 20px 0 8px;
  color: var(--dm-text);
  font-size: 16px;
  font-weight: 600;
}

.project-task-basic-info :deep(.ant-card-body) {
  padding: 14px 32px 20px;
}

.project-task-basic-info-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px 48px;
  margin: 0;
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
  overflow: hidden;
  color: var(--dm-text);
  text-overflow: ellipsis;
  white-space: nowrap;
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

.project-task-search {
  width: min(280px, 100%);
}

@media (max-width: 480px) {
  .project-task-basic-info-grid {
    grid-template-columns: 1fr;
  }

  .project-task-basic-info :deep(.ant-card-head),
  .project-task-basic-info :deep(.ant-card-body) {
    padding-right: 20px;
    padding-left: 20px;
  }

  .project-task-search {
    flex: 1 1 220px;
  }
}

@media (min-width: 481px) and (max-width: 1024px) {
  .project-task-basic-info-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
