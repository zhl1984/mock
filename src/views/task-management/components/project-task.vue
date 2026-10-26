<script setup lang="ts">
import { computed, inject, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";
import ProjectTaskView from "@/components/ProjectTaskView/index.vue";
import type { TaskWorkItem } from "@/components/ProjectTaskView/types";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import { taskProjectOverviewMocks } from "@/views/task-management/mock";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由项目 ID 驱动任务统计 mock，未知 ID 交由共享组件展示空态。 */
const overview = computed(
  () => taskProjectOverviewMocks[String(route.params.id ?? "")],
);

/** mock 阶段只承接可操作任务，已完成任务保持禁用。 */
function handleTaskAction(task: TaskWorkItem): void {
  if (task.status === "completed") return;
  message.info(
    t("taskManagement.projectTask.feedback.actionUnavailable", {
      name: task.name,
    }),
  );
}

/** 待领取优先于任务类型，体现设计稿中的操作状态。 */
function getActionLabel(task: TaskWorkItem): string {
  if (task.status === "pending") {
    return t("taskManagement.projectTask.actions.claim");
  }
  return t(`taskManagement.projectTask.actions.${task.type}`);
}

/** 页面挂载时设置稳定的二级面包屑，刷新直达也保持一致。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/task-management",
      title: t("navigation.menus.taskManagement"),
    },
    {
      path: route.fullPath,
      title: t("navigation.pages.taskManagementProjectTask"),
    },
  ]);
});
</script>

<template>
  <main class="task-project-page">
    <ProjectTaskView :overview="overview">
      <template #actions="{ record }">
        <a-button
          type="link"
          size="small"
          :disabled="record.status === 'completed'"
          @click="handleTaskAction(record)"
        >
          {{ getActionLabel(record) }}
        </a-button>
      </template>
    </ProjectTaskView>
  </main>
</template>

<style scoped lang="less">
.task-project-page {
  display: flex;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
</style>
