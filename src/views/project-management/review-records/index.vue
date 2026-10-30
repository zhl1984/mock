<script setup lang="ts">
import { computed, inject, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import TaskReviewRecords from "@/components/TaskReviewRecords/index.vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import type { TaskDetailInfo } from "@/api/task";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由参数：项目业务编码与任务 ID。 */
const projectCode = computed(() => String(route.params.id ?? ""));
const taskId = computed(() => String(route.params.taskId ?? ""));

/** 来源任务详情页类型：由任务详情页跳转时通过 query 携带，直达地址可能缺失。 */
const sourceType = computed(() =>
  route.query.type === "review" || route.query.type === "annotation"
    ? (route.query.type as TaskDetailInfo["type"])
    : undefined,
);

/** 第三级标题按来源任务类型展示；类型缺失时退回通用「任务详情」。 */
const detailTitle = computed(() => {
  if (sourceType.value === "review") {
    return t("taskManagement.taskDetail.titleReview");
  }
  if (sourceType.value === "annotation") {
    return t("taskManagement.taskDetail.titleAnnotation");
  }
  return t("navigation.pages.taskDetail");
});

/** 设置四级面包屑：项目管理 / 项目任务 / 任务详情 / 审核记录。 */
function setBreadcrumb(): void {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    {
      path: `/project-management/task/${projectCode.value}`,
      title: t("navigation.pages.projectTask"),
    },
    {
      path: `/project-management/task/${projectCode.value}/detail/${taskId.value}`,
      title: detailTitle.value,
    },
    {
      path: route.fullPath,
      title: t("taskManagement.taskReviewRecords.title"),
    },
  ]);
}

/** 挂载时设置面包屑，刷新直达也保持一致。 */
onMounted(() => {
  setBreadcrumb();
});
</script>

<template>
  <main class="review-records-page">
    <TaskReviewRecords :task-id="taskId" />
  </main>
</template>

<style scoped lang="less">
.review-records-page {
  min-width: 0;
}
</style>
