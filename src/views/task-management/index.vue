<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  FileTextFilled,
  PlayCircleFilled,
  SearchOutlined,
} from "@ant-design/icons-vue";

import DmAppTable from "@/components/Table/index.vue";
import type { DmFilterOption, DmTableColumn } from "@/components/Table/types";
import {
  PROJECT_TYPE_CATEGORIES,
  type ProjectTypeCategoryKey,
} from "@/views/project-management/project-type-options";

type TaskManagementStatus = "pending" | "running" | "completed" | "abnormal";

type TaskManagementRow = {
  id: string;
  projectCode: string;
  projectName: string;
  projectType: ProjectTypeCategoryKey;
  status: TaskManagementStatus;
  sampleTotal: number;
  description: string;
  deadline: string;
};

const { t } = useI18n();
const router = useRouter();
const searchInput = ref("");

// 设计阶段使用固定数据验证列表布局，后续接入接口时只替换数据来源。
const mockRows: TaskManagementRow[] = [
  {
    id: "task-1",
    projectCode: "PJ202609220001",
    projectName: "医学影像项目",
    projectType: "image",
    status: "running",
    sampleTotal: 1200,
    description: "医学影像目标检测任务",
    deadline: "2026-10-08",
  },
  {
    id: "task-2",
    projectCode: "PJ202609220002",
    projectName: "城市点云项目",
    projectType: "point-cloud",
    status: "running",
    sampleTotal: 860,
    description: "城市道路三维点云标注",
    deadline: "2026-10-12",
  },
  {
    id: "task-3",
    projectCode: "PJ202609220003",
    projectName: "客服文本项目",
    projectType: "text",
    status: "abnormal",
    sampleTotal: 2400,
    description: "客服对话文本处理任务",
    deadline: "2026-09-28",
  },
  {
    id: "task-4",
    projectCode: "PJ202609220004",
    projectName: "大模型评测项目",
    projectType: "large-model",
    status: "completed",
    sampleTotal: 520,
    description: "大模型回答质量评测",
    deadline: "2026-09-18",
  },
  {
    id: "task-5",
    projectCode: "PJ202609220005",
    projectName: "语音采集项目",
    projectType: "audio-video",
    status: "completed",
    sampleTotal: 760,
    description: "多场景语音采集与校验",
    deadline: "2026-09-20",
  },
  {
    id: "task-6",
    projectCode: "PJ202609220006",
    projectName: "图片采集项目",
    projectType: "collection",
    status: "completed",
    sampleTotal: 430,
    description: "图片数据采集任务",
    deadline: "2026-09-21",
  },
  {
    id: "task-7",
    projectCode: "PJ202609220007",
    projectName: "智能问答项目",
    projectType: "large-model",
    status: "pending",
    sampleTotal: 680,
    description: "智能问答数据准备任务",
    deadline: "2026-10-22",
  },
];

const statisticsCards = computed(() => [
  {
    key: "all",
    label: t("taskManagement.status.all"),
    value: mockRows.length,
    icon: FileTextFilled,
    className: "task-management-stat-card--all",
  },
  {
    key: "running",
    label: t("taskManagement.status.running"),
    value: mockRows.filter((row) => row.status === "running").length,
    icon: PlayCircleFilled,
    className: "task-management-stat-card--annotating",
  },
  {
    key: "completed",
    label: t("taskManagement.status.completed"),
    value: mockRows.filter((row) => row.status === "completed").length,
    icon: CheckCircleFilled,
    className: "task-management-stat-card--completed",
  },
  {
    key: "abnormal",
    label: t("taskManagement.status.abnormal"),
    value: mockRows.filter((row) => row.status === "abnormal").length,
    icon: ExclamationCircleFilled,
    className: "task-management-stat-card--abnormal",
  },
]);

const statusOptions = computed(() => [
  { label: t("taskManagement.status.pending"), value: "pending" },
  { label: t("taskManagement.status.running"), value: "running" },
  { label: t("taskManagement.status.completed"), value: "completed" },
  { label: t("taskManagement.status.abnormal"), value: "abnormal" },
]);

const projectTypeOptions: DmFilterOption[] = PROJECT_TYPE_CATEGORIES.map(
  (category) => ({ label: category.label, value: category.value }),
);

function getProjectTypeText(projectType: ProjectTypeCategoryKey): string {
  return (
    PROJECT_TYPE_CATEGORIES.find((category) => category.value === projectType)
      ?.label ?? projectType
  );
}

function getTaskStatusText(status: TaskManagementStatus): string {
  return t(`taskManagement.status.${status}`);
}

const columns = computed<DmTableColumn<TaskManagementRow>[]>(() => [
  {
    title: t("taskManagement.table.projectName"),
    dataIndex: "projectName",
    key: "projectName",
    className: "table-bold-cell",
    fixed: "left",
    width: 300,
  },
  {
    title: t("taskManagement.table.type"),
    dataIndex: "projectType",
    key: "projectType",
    width: 150,
    dmFilter: { type: "enum", options: projectTypeOptions },
  },
  {
    title: t("taskManagement.table.status"),
    dataIndex: "status",
    key: "status",
    width: 150,
    dmFilter: { type: "enum", multiple: false, options: statusOptions.value },
  },
  {
    title: t("taskManagement.table.sampleTotal"),
    dataIndex: "sampleTotal",
    key: "sampleTotal",
    width: 120,
    align: "right",
  },
  {
    title: t("taskManagement.table.description"),
    dataIndex: "description",
    key: "description",
    width: 260,
    ellipsis: true,
  },
  {
    title: t("taskManagement.table.deadline"),
    dataIndex: "deadline",
    key: "deadline",
    width: 180,
    sorter: true,
  },
  {
    title: t("taskManagement.table.actions"),
    key: "actions",
    className: "table-actions-cell",
    fixed: "right",
    width: 120,
  },
]);

function isProjectEntryDisabled(status: TaskManagementStatus): boolean {
  return status === "completed" || status === "pending";
}

function handleEnterProject(row: TaskManagementRow) {
  if (isProjectEntryDisabled(row.status)) return;
  void router.push({
    name: "project-tasks",
    params: { id: row.projectCode },
  });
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

const taskRows = computed(() => mockRows);
</script>

<template>
  <main class="task-management-page flex flex-column gap-16">
    <section class="task-management-overview">
      <div class="task-management-statistics">
        <div
          v-for="item in statisticsCards"
          :key="item.key"
          class="task-management-stat-card"
        >
          <div class="task-management-stat-icon">
            <component :is="item.icon" />
          </div>
          <div class="task-management-stat-content">
            <div class="task-management-stat-label">{{ item.label }}</div>
            <div class="task-management-stat-value">{{ item.value }}</div>
          </div>
        </div>
      </div>
    </section>

    <a-card
      :bordered="false"
      class="task-management-content management-list-card"
    >
      <DmAppTable
        row-key="id"
        :table-title="t('taskManagement.table.title')"
        :columns="columns"
        :data-source="taskRows"
        mode="client"
        :pagination="pagination"
        :scroll="{ x: 1040 }"
      >
        <template #titleTool>
          <a-input
            v-model:value="searchInput"
            allow-clear
            size="large"
            class="task-management-search management-list-search"
            :placeholder="t('taskManagement.searchPlaceholder')"
          >
            <template #prefix><SearchOutlined /></template>
          </a-input>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'projectType'">
            {{ getProjectTypeText(record.projectType) }}
          </template>
          <template v-else-if="column.key === 'status'">
            {{ getTaskStatusText(record.status) }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <div class="table-actions">
              <a-button
                type="link"
                :disabled="isProjectEntryDisabled(record.status)"
                @click="handleEnterProject(record)"
              >
                {{ t("taskManagement.actions.enterProject") }}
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
.task-management-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.task-management-overview {
  flex: 0 0 auto;
  border: 0;
  background: transparent;
}

.task-management-statistics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.task-management-stat-card {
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
  line-height: normal;
}

.task-management-stat-icon {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  place-items: center;
  border-radius: 50%;
  color: #1677ff;
  background: #edf5ff;
  font-size: 20px;
}

.task-management-stat-content {
  min-width: 0;
}

.task-management-stat-icon :deep(svg) {
  width: 20px;
  height: 20px;
}

.task-management-stat-label {
  color: var(--dm-text);
  font-size: 0.13rem;
  font-weight: 400;
}

.task-management-stat-value {
  margin-top: 10px;
  color: var(--dm-text);
  font-size: 0.28rem;
  font-weight: 400;
  line-height: 1;
}

.task-management-content {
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

.task-management-content :deep(.ant-card-body) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 20px;
}

@media (max-width: 1024px) {
  .task-management-statistics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .task-management-statistics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .task-management-stat-card {
    gap: 12px;
    padding: 16px;
  }

  .task-management-search {
    flex: 1 1 220px;
  }
}
</style>
