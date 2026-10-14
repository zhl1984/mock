<script setup lang="ts">
import { computed, inject, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import {
  getProjectTaskOverviewApi,
  type ProjectTaskOverview,
} from "@/api/project";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import TaskOverviewCard from "./components/TaskOverviewCard.vue";
import ProjectTaskTable from "./components/ProjectTaskTable.vue";

const { t } = useI18n();
const route = useRoute();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);

/** 路由中的项目业务编码；基本信息 mock 暂不使用，任务列表按编码查询真实数据。 */
const projectCode = computed(() => String(route.params.id ?? ""));

const overview = ref<ProjectTaskOverview | null>(null);
const loading = ref(false);
const failed = ref(false);

/** 加载项目任务页基本信息；当前为设计 mock，接入真实接口后沿用该流程。 */
async function loadOverview(): Promise<void> {
  loading.value = true;
  failed.value = false;
  try {
    overview.value = await getProjectTaskOverviewApi(projectCode.value);
  } catch {
    // 失败时清空数据进入失败态；任务列表独立加载，不受基本信息影响。
    overview.value = null;
    failed.value = true;
  } finally {
    loading.value = false;
  }
}

/** 基本信息加载失败后的重试入口。 */
function handleRetry(): void {
  void loadOverview();
}

/** 直达路由和从列表进入都生成一致面包屑，不依赖历史缓存。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    { path: route.fullPath, title: t("navigation.pages.projectTask") },
  ]);
  void loadOverview();
});
</script>

<template>
  <main class="project-task-page">
    <a-result
      v-if="failed"
      status="warning"
      :title="t('projectManagement.taskOverview.overviewFailed')"
      ><template #extra>
        <a-button @click="handleRetry">{{
          t("projectManagement.modal.retry")
        }}</a-button>
      </template></a-result
    >
    <div v-else-if="loading" class="ptp-loading">
      <a-spin />
    </div>
    <template v-else>
      <!-- 上：项目任务基本信息（设计稿 mock 数据）。 -->
      <TaskOverviewCard v-if="overview" :overview="overview" />
      <!-- 下：项目任务列表（真实接口，服务端分页）。 -->
      <ProjectTaskTable :project-code="projectCode" />
    </template>
  </main>
</template>

<style scoped>
/* 项目任务页：上下两块卡片纵向排布，页面背景使用布局底色并由自身滚动。 */
.project-task-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  background: var(--dm-bg-layout);
}

/* 加载占位保持整页居中，避免数据到达时内容区跳动。 */
.ptp-loading {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}
</style>
