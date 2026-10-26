<script setup lang="ts">
import { computed, inject, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { message } from "ant-design-vue";
import ProjectTaskView from "@/components/ProjectTaskView/index.vue";
import type { TaskWorkItem } from "@/api/task";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由中的项目业务编码，作为任务统计与任务列表接口的查询参数。 */
const projectCode = computed(() => String(route.params.id ?? ""));

/** 未开始任务展示「待领取」，进行中与已完成按任务类型展示「标注/审核」。 */
function getActionLabel(task: TaskWorkItem): string {
  if (task.status === "pending") {
    return t("taskManagement.projectTask.actions.claim");
  }
  return t(`taskManagement.projectTask.actions.${task.type}`);
}

/**
 * 操作可用性按状态判断：未开始看 canClaim、进行中看 canOperate，
 * 已完成任务一律置灰不可点击。
 */
function isActionDisabled(task: TaskWorkItem): boolean {
  if (task.status === "completed") return true;
  if (task.status === "pending") return !task.permissions.canClaim;
  return !task.permissions.canOperate;
}

/** 领取/标注/审核的跳转行为待后续联调定义，先提示尚未接入。 */
function handleTaskAction(task: TaskWorkItem): void {
  if (isActionDisabled(task)) return;
  message.info(
    t("taskManagement.projectTask.feedback.actionUnavailable", {
      name: task.name,
    }),
  );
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
    <!-- 任务管理入口开启后端权限计算，操作栏按返回的 permissions 判断。 -->
    <ProjectTaskView :project-code="projectCode" check-permissions>
      <template #actions="{ record }">
        <a-button
          type="link"
          size="small"
          :disabled="isActionDisabled(record)"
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
