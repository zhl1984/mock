<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import ProjectTaskView from "@/components/ProjectTaskView/index.vue";
import type { TaskWorkItem, TaskWorkStatus, TaskWorkType } from "@/api/task";
import type {
  AnnotationTask,
  AnnotationTaskStatus,
} from "@/views/annotation-task/types";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
// 重新指派弹窗直接复用旧版项目详情页的既有组件；旧页面约定保持不动，不搬迁不复制。
import ReassignModal from "@/views/project-details/components/ReassignModal.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由中的项目业务编码，作为任务统计与任务列表接口的查询参数。 */
const projectCode = computed(() => String(route.params.id ?? ""));

/** 任务行状态与标注任务状态枚举不一致，按最近似值映射仅满足弹窗入参类型；弹窗内部不读取该字段。 */
const REASSIGN_STATUS_MAP: Record<TaskWorkStatus, AnnotationTaskStatus> = {
  pending: "annotating",
  inProgress: "annotating",
  completed: "completed",
};

/** 将任务行转换为重新指派弹窗所需的最小任务模型；待领取行无负责人，兜底 0 不会误禁用任何候选。 */
function toReassignTask(record: TaskWorkItem): AnnotationTask {
  return {
    id: String(record.id),
    displayName: record.name,
    status: REASSIGN_STATUS_MAP[record.status],
    annotatorId: record.assigneeId ?? 0,
    sampleCount: record.sampleCount,
  };
}

/** 进入 v0.8 任务详情页（共享组件，按任务 id）。 */
function handleViewTask(record: TaskWorkItem): void {
  void router.push({
    name: "project-task-detail-v2",
    params: { id: projectCode.value, taskId: String(record.id) },
  });
}

/** 已完成任务生产已结束，不允许再变更负责人，重新指派按钮置灰。 */
function isReassignDisabled(record: TaskWorkItem): boolean {
  return record.status === "completed";
}

/** 共享组件实例引用：重新指派成功后调用其 refresh 刷新任务列表。 */
const taskViewRef = ref<InstanceType<typeof ProjectTaskView>>();

/** 重新指派弹窗开关与当前操作任务；弹窗内部自行加载成员并提交指派。 */
const reassignOpen = ref(false);
const reassignTask = ref<AnnotationTask>();
/** 当前操作任务的类型；弹窗据此展示标注员或审核员候选。 */
const reassignTaskType = ref<TaskWorkType>("annotation");

/** 打开重新指派弹窗并记录当前任务及其类型。 */
function handleReassign(record: TaskWorkItem): void {
  reassignTask.value = toReassignTask(record);
  reassignTaskType.value = record.type;
  reassignOpen.value = true;
}

/** 指派成功后刷新任务列表，处理人随最新指派结果回显。 */
function handleReassigned(): void {
  taskViewRef.value?.refresh();
}

/** 页面挂载时设置稳定的二级面包屑，刷新直达也保持一致。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    { path: route.fullPath, title: t("navigation.pages.projectTask") },
  ]);
});
</script>

<template>
  <main class="project-task-page">
    <ProjectTaskView ref="taskViewRef" :project-code="projectCode">
      <template #actions="{ record }">
        <a-button type="link" size="small" @click="handleViewTask(record)">{{
          t("projectManagement.actions.view")
        }}</a-button>
        <!-- 已完成任务重新指派置灰，仅未开始与进行中任务允许变更负责人。 -->
        <a-button
          type="link"
          size="small"
          :disabled="isReassignDisabled(record)"
          @click="handleReassign(record)"
          >{{ t("projectManagement.detail.actions.reassign") }}</a-button
        >
      </template>
    </ProjectTaskView>
    <ReassignModal
      v-model:open="reassignOpen"
      :project-code="projectCode"
      :task="reassignTask"
      :task-type="reassignTaskType"
      @assigned="handleReassigned"
    />
  </main>
</template>

<style scoped>
/* 项目任务页：由共享组件承载全部内容，页面壳仅负责撑满布局内容区。 */
.project-task-page {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
</style>
