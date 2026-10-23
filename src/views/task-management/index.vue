<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import {
  CheckCircleFilled,
  ExclamationCircleFilled,
  FileTextFilled,
  SearchOutlined,
  SyncOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";
import DmAppTable from "@/components/Table/index.vue";
import type { DmTableColumn } from "@/components/Table/types";
import {
  taskManagementProjects,
  taskManagementStatistics,
  type TaskManagementProject,
  type TaskProjectStatus,
  type TaskProjectType,
} from "./mock";

const { t } = useI18n();
const router = useRouter();
const keyword = ref("");

/** 统计卡片文案、图标与色调按设计稿固定配置。 */
const statisticItems = computed(() => {
  const definitions = {
    all: { label: t("taskManagement.statistics.all"), icon: FileTextFilled },
    inProgress: {
      label: t("taskManagement.status.inProgress"),
      icon: SyncOutlined,
    },
    completed: {
      label: t("taskManagement.status.completed"),
      icon: CheckCircleFilled,
    },
    exception: {
      label: t("taskManagement.status.exception"),
      icon: ExclamationCircleFilled,
    },
  } as const;
  return taskManagementStatistics.map((statistic) => ({
    ...statistic,
    ...definitions[statistic.key],
  }));
});

/** 由本地关键词生成表格数据，批次号可搜索但不额外占用截图列。 */
const visibleProjects = computed(() => {
  const normalizedKeyword = keyword.value.trim().toLocaleLowerCase();
  if (!normalizedKeyword) return taskManagementProjects;
  return taskManagementProjects.filter((project) =>
    [project.projectName, project.batchNo].some((value) =>
      value.toLocaleLowerCase().includes(normalizedKeyword),
    ),
  );
});

/** 类型和状态筛选项使用稳定的业务枚举值。 */
const typeOptions = computed(() =>
  (
    [
      "image",
      "pointCloud",
      "text",
      "llm",
      "audioVideo",
      "dataCollection",
    ] as const satisfies readonly TaskProjectType[]
  ).map((value) => ({
    value,
    text: t(`taskManagement.type.${value}`),
  })),
);
const statusOptions = computed(() =>
  (["inProgress", "completed", "exception", "pending"] as const).map(
    (value) => ({
      value,
      text: t(`taskManagement.status.${value}`),
    }),
  ),
);

/** 状态标签样式从业务状态映射，避免在模板中内联判断。 */
const statusClassMap: Record<TaskProjectStatus, string> = {
  inProgress: "dm-tag-2",
  completed: "dm-tag-3",
  exception: "dm-tag-4",
  pending: "dm-tag-6",
};

/** 列配置复用平台表格的客户端筛选、排序和分页能力。 */
const columns = computed<DmTableColumn<TaskManagementProject>[]>(() => [
  {
    title: t("taskManagement.table.projectName"),
    dataIndex: "projectName",
    key: "projectName",
    width: 190,
    fixed: "left",
  },
  {
    title: t("taskManagement.table.type"),
    dataIndex: "type",
    key: "type",
    width: 130,
    filters: typeOptions.value,
    onFilter: (value, record) => record.type === value,
  },
  {
    title: t("taskManagement.table.status"),
    dataIndex: "status",
    key: "status",
    width: 130,
    filters: statusOptions.value,
    onFilter: (value, record) => record.status === value,
  },
  {
    title: t("taskManagement.table.sampleCount"),
    dataIndex: "sampleCount",
    key: "sampleCount",
    width: 130,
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
    width: 150,
    sorter: true,
  },
  {
    title: t("taskManagement.table.actions"),
    key: "actions",
    width: 130,
    fixed: "right",
    className: "table-actions-cell",
  },
]);

/** 状态标签显示本地化文案及对应的主题状态样式。 */
function getStatusPresentation(status: TaskProjectStatus) {
  return {
    label: t(`taskManagement.status.${status}`),
    className: statusClassMap[status],
  };
}

/** 类型字段在表格中显示本地化文案。 */
function getTypeLabel(type: TaskProjectType): string {
  return t(`taskManagement.type.${type}`);
}

/** 已完成项目无需继续处理，待开始项目尚不可进入。 */
function isProjectEntryDisabled(project: TaskManagementProject): boolean {
  return project.status === "completed" || project.status === "pending";
}

/** 可进入项目进入对应任务页；禁用状态同时在处理入口保护。 */
function handleEnterProject(project: TaskManagementProject) {
  // 防止非按钮调用绕过禁用状态触发提示或未来的导航逻辑。
  if (isProjectEntryDisabled(project)) return;
  void router.push({
    name: "task-management-project-task",
    params: { id: project.id },
  });
}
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
          <span class="font-sm">{{ item.label }}</span>
          <strong class="font-xl">{{ item.value }}</strong>
        </span>
      </article>
    </section>
    <section class="tm-project-list">
      <DmAppTable
        row-key="id"
        :table-title="t('taskManagement.table.title')"
        :columns="columns"
        :data-source="visibleProjects"
        :scroll="{ x: 1120 }"
      >
        <template #titleTool>
          <DmInput
            v-model:value="keyword"
            class="tm-search"
            :placeholder="t('taskManagement.searchPlaceholder')"
            size="large"
            allow-clear
          >
            <template #prefix><SearchOutlined /></template>
          </DmInput>
        </template>
        <template #emptyText>
          <a-empty :description="t('components.table.empty')" />
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'type'">{{
            getTypeLabel(record.type)
          }}</template>
          <template v-else-if="column.key === 'status'">
            <a-tag :class="getStatusPresentation(record.status).className">
              {{ getStatusPresentation(record.status).label }}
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
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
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
  font-weight: 500;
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
  width: min(360px, 100%);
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
