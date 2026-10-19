<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { Tag } from "ant-design-vue";
import type { ProjectStatus, ProjectTaskOverview } from "@/api/project";

const props = defineProps<{
  /** 项目任务页顶部基本信息数据（当前为设计稿 mock）。 */
  overview: ProjectTaskOverview;
}>();

const { t } = useI18n();

/**
 * 项目状态标签配置。
 * 进行中按 v0.8 设计稿使用金色标签（dm-tag-5），其余状态沿用列表语义色。
 */
const statusConfig = computed<
  Record<ProjectStatus, { label: string; className: string }>
>(() => ({
  // PENDING 为 v0.8 创建流程新增的初始状态，沿用列表的灰色中性标签。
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
    className: "dm-tag-5",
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

/** 基本信息卡单个字段；状态字段带标签类名，渲染为语义色标签而非纯文本。 */
interface OverviewField {
  key: string;
  label: string;
  value: string;
  statusClassName?: string;
}

/** 基本信息字段（标签在上、值在下，按设计稿两行三列排布）。 */
const fields = computed<OverviewField[]>(() => {
  const status = statusConfig.value[props.overview.status];
  return [
    {
      key: "projectName",
      label: t("projectManagement.taskOverview.projectName"),
      value: props.overview.projectName,
    },
    {
      key: "status",
      label: t("projectManagement.taskOverview.status"),
      value: status.label,
      statusClassName: status.className,
    },
    {
      key: "annotationType",
      label: t("projectManagement.taskOverview.annotationType"),
      value: props.overview.annotationTypeName,
    },
    {
      key: "owner",
      label: t("projectManagement.taskOverview.owner"),
      // 负责人未指派时统一回退展示「未分配」。
      value:
        props.overview.ownerName ??
        t("projectManagement.taskOverview.unassigned"),
    },
    {
      key: "deadlineAt",
      label: t("projectManagement.taskOverview.deadlineAt"),
      value: props.overview.deadlineAt,
    },
    {
      key: "description",
      label: t("projectManagement.taskOverview.description"),
      value: props.overview.description,
    },
  ];
});
</script>

<template>
  <section class="task-overview-card">
    <h2 class="toc-title font-md">
      {{ t("projectManagement.taskOverview.title") }}
    </h2>
    <div class="toc-fields">
      <div v-for="field in fields" :key="field.key" class="toc-field">
        <span class="toc-label font-sm">{{ field.label }}</span>
        <!-- 状态字段渲染为语义色标签，其余为纯文本展示。 -->
        <Tag v-if="field.statusClassName" :class="field.statusClassName">{{
          field.value
        }}</Tag>
        <span v-else class="toc-value font-base">{{ field.value }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 基本信息卡：白色容器，标题下六列字段网格，与项目详情总览页同一展示语言。 */
.task-overview-card {
  box-sizing: border-box;
  padding: 20px 24px;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.toc-title {
  margin: 0 0 24px;
  color: var(--dm-text);
  font-weight: 600;
}

/* 六个字段两行三列排布；minmax(0, 1fr) 保证长文本在列内换行不挤压相邻列。 */
.toc-fields {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px 24px;
}

/* 字段为「标签在上、值在下」。 */
.toc-field {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.toc-label {
  color: var(--dm-text-3);
}

.toc-value {
  min-width: 0;
  color: var(--dm-text);
  overflow-wrap: anywhere;
}

/* 窄屏时三列退化为两列、单列，避免内容挤压。 */
@media (width <= 992px) {
  .toc-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 640px) {
  .toc-fields {
    grid-template-columns: 1fr;
  }
}
</style>
