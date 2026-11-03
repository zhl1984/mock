<script setup lang="ts">
import { computed, h, inject, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { ExclamationCircleFilled } from "@ant-design/icons-vue";
import { message, Modal } from "ant-design-vue";
import ProjectTaskView from "@/components/ProjectTaskView/index.vue";
import type { TaskWorkItem } from "@/api/task";
import { claimTaskApi } from "@/api/task";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由中的项目业务编码，作为任务统计与任务列表接口的查询参数。 */
const projectCode = computed(() => String(route.params.id ?? ""));

/** 共享组件实例，用于领取成功后刷新任务列表。 */
const taskViewRef = ref<InstanceType<typeof ProjectTaskView>>();

/** 未开始任务展示「待领取」，进行中与已完成按任务类型展示「标注/审核」。 */
function getActionLabel(task: TaskWorkItem): string {
  if (task.status === "pending" && !task.assigneeId) {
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

/**
 * 领取任务：二次确认后调用领取接口，成功提示并刷新任务列表；
 * 失败提示后端业务错误消息（无业务消息时用通用失败文案）。
 */
function handleClaimTask(task: TaskWorkItem): void {
  Modal.confirm({
    // 按设计稿使用警示图标（感叹号圆底），颜色取主题警告色，随深浅主题适配。
    icon: h(ExclamationCircleFilled, { style: { color: "var(--dm-warning)" } }),
    title: t("taskManagement.projectTask.claimModal.title"),
    content: t("taskManagement.projectTask.claimModal.content"),
    okText: t("taskManagement.projectTask.claimModal.ok"),
    cancelText: t("taskManagement.projectTask.claimModal.cancel"),
    onOk: async () => {
      try {
        await claimTaskApi(task.id);
        message.success(t("taskManagement.projectTask.feedback.claimSuccess"));
        taskViewRef.value?.refresh();
      } catch (error: unknown) {
        message.error(
          error instanceof Error
            ? error.message
            : t("taskManagement.projectTask.feedback.claimFailed"),
        );
      }
    },
  });
}

/** 任务列表操作入口：待领取走领取确认流程，标注/审核进入任务详情页。 */
function handleTaskAction(task: TaskWorkItem): void {
  if (isActionDisabled(task)) return;
  if (task.status === "pending") {
    handleClaimTask(task);
    return;
  }
  // 标注/审核进入 v0.8 任务详情页；项目编码随路径携带，保证面包屑与返回可用。
  void router.push({
    name: "task-management-task-detail",
    params: { id: projectCode.value, taskId: String(task.id) },
  });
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
    <ProjectTaskView
      ref="taskViewRef"
      :project-code="projectCode"
      check-permissions
    >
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
