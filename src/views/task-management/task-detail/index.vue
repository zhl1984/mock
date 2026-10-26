<script setup lang="ts">
import { computed, inject, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import TaskDetailView from "@/components/TaskDetailView/index.vue";
import type { TaskDetailInfo } from "@/api/task";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由参数：项目业务编码与任务 ID。 */
const projectCode = computed(() => String(route.params.id ?? ""));
const taskId = computed(() => String(route.params.taskId ?? ""));

/**
 * 设置三级面包屑；详情加载前末级为通用「任务详情」，
 * 加载完成后按任务类型刷新为「标注任务详情/审核任务详情」。
 */
function setBreadcrumb(type?: TaskDetailInfo["type"]): void {
  setLayoutPath?.(() => [
    {
      path: "/task-management",
      title: t("navigation.menus.taskManagement"),
    },
    {
      path: `/task-management/${projectCode.value}`,
      title: t("navigation.pages.taskManagementProjectTask"),
    },
    {
      path: route.fullPath,
      title:
        type === "review"
          ? t("taskManagement.taskDetail.titleReview")
          : type === "annotation"
            ? t("taskManagement.taskDetail.titleAnnotation")
            : t("navigation.pages.taskDetail"),
    },
  ]);
}

/** 详情加载成功后按任务类型刷新面包屑末级标题。 */
function handleDetailLoaded(detail: TaskDetailInfo): void {
  setBreadcrumb(detail.type);
}

/** 挂载时先设置默认面包屑，刷新直达也保持一致。 */
onMounted(() => {
  setBreadcrumb();
});
</script>

<template>
  <main class="task-detail-page">
    <TaskDetailView :task-id="taskId" @loaded="handleDetailLoaded" />
  </main>
</template>

<style scoped lang="less">
.task-detail-page {
  min-width: 0;
}
</style>
