<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import {
  OCC_DEMO_PROJECT_CODE,
  OCC_WORKBENCH_URL,
} from "@/constants/occ-workbench";
import ProjectConfigurationForm from "@/views/project-management/components/ProjectConfigurationForm.vue";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import type { ProjectDetailDisplay } from "@/views/project-management/types";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
const projectCode = computed(() => String(route.params.id ?? ""));
const detail = ref<ProjectDetailDisplay | null>(null);
const loading = ref(true);
const failed = ref(false);

/** 沿用设计分支的详情快照，只读表单不加载任务或 SALT 记录。 */
async function loadDetail(): Promise<void> {
  loading.value = true;
  failed.value = false;
  try {
    detail.value = await getLocalProjectDetail(projectCode.value);
    // 未找到项目时保留原有失败提示与返回入口。
    if (!detail.value)
      throw new Error(t("projectManagement.feedback.detailFailed"));
  } catch (error: unknown) {
    detail.value = null;
    failed.value = true;
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.feedback.detailFailed"),
    );
  } finally {
    loading.value = false;
  }
}

/** 失败时返回项目列表；成功时通过面包屑返回。 */
function handleBack(): void {
  void router.push({ name: "project-management" });
}

// 详情路由负责面包屑，公共配置组件不覆盖详情层级。
watch(
  projectCode,
  () => {
    setLayoutPath?.(() => [
      {
        path: "/project-management",
        title: t("navigation.menus.projectManagement"),
      },
      {
        path: `/project-management/${projectCode.value}`,
        title: t("navigation.pages.projectDetail"),
      },
    ]);
    loadDetail();
  },
  { immediate: true },
);
</script>

<template>
  <main class="project-detail-page">
    <a-result
      v-if="failed"
      status="404"
      :title="t('projectManagement.feedback.detailFailed')"
    >
      <template #extra>
        <a-button @click="handleBack">{{ t("common.backToList") }}</a-button>
      </template>
    </a-result>
    <a-spin v-else :spinning="loading">
      <ProjectConfigurationForm
        v-if="detail"
        :key="projectCode"
        mode="view"
        :snapshot="detail"
        @saved="loadDetail"
      >
        <template
          v-if="detail.projectCode === OCC_DEMO_PROJECT_CODE"
          #basic-actions
        >
          <a-button :href="OCC_WORKBENCH_URL" target="_blank" rel="noopener">
            {{ t("annotationTask.actions.workbench") }}
          </a-button>
        </template>
      </ProjectConfigurationForm>
    </a-spin>
  </main>
</template>

<style scoped>
.project-detail-page {
  width: 100%;
  min-width: 0;
  height: 100%;
  overflow: hidden;
}
.project-detail-page :deep(.ant-spin-nested-loading),
.project-detail-page :deep(.ant-spin-container) {
  height: 100%;
  min-width: 0;
  min-height: 0;
}
</style>
