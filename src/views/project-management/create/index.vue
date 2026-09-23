<script setup lang="ts">
import { inject, reactive, ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { createProjectApi } from "@/api/project";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbSetter,
} from "@/constants/inject";
import ProjectBasicInfoStep from "../components/ProjectBasicInfoStep.vue";
import ProjectSceneStep from "../components/ProjectSceneStep.vue";
import ProjectMemberStep from "../components/ProjectMemberStep.vue";
import ProjectDataSourceStep from "../components/ProjectDataSourceStep.vue";
import { toCreateProjectParams } from "../utils";
import type { ProjectFormDraft, ProjectStepExpose } from "../types";

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject<MainLayoutBreadcrumbSetter>(
  MAIN_LAYOUT_BREADCRUMB,
);
setLayoutPath?.(() => [
  {
    path: "/project-management",
    title: t("navigation.menus.projectManagement"),
  },
  {
    path: "/project-management/create",
    title: t("projectManagement.actions.create"),
  },
]);

const draft = reactive<ProjectFormDraft>({
  basic: {
    projectName: "",
    projectDesc: "",
    ownerUserId: undefined,
    deadline: "",
  },
  scene: { annotationTypeId: undefined, sceneId: undefined },
  members: { annotatorUserIds: [], qualityUserIds: {} },
  dataSource: {
    datasetId: undefined,
    dataType: "",
    batchSize: undefined,
    iterationEnabled: false,
    iterationConfig: { targetAccuracy: undefined, maxRounds: undefined },
  },
});
const basicRef = ref<ProjectStepExpose<unknown> | null>(null);
const sceneRef = ref<ProjectStepExpose<unknown> | null>(null);
const membersRef = ref<ProjectStepExpose<unknown> | null>(null);
const dataSourceRef = ref<ProjectStepExpose<unknown> | null>(null);
const submitting = ref(false);

/** 返回项目列表，清理未提交的创建表单。 */
function handleBack(): void {
  void router.push({ name: "project-management" });
}

/** 依次校验四个分区并提交完整项目参数。 */
async function handleSubmit(): Promise<void> {
  if (submitting.value) return;
  const steps = [basicRef, sceneRef, membersRef, dataSourceRef];
  try {
    for (const step of steps) await step.value?.validate();
  } catch {
    return;
  }
  const params = toCreateProjectParams(draft);
  submitting.value = true;
  try {
    await createProjectApi(params);
    message.success(t("projectManagement.feedback.createSuccess"));
    handleBack();
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.feedback.createFailed"),
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="project-create-page">
    <a-button class="project-create-page__back" type="link" @click="handleBack">
      {{ t("projectManagement.actions.back") }}
    </a-button>
    <section class="project-create-card">
      <div class="project-create-card__section">
        <h2>1. {{ t("projectManagement.modal.steps.basic") }}</h2>
        <ProjectBasicInfoStep
          ref="basicRef"
          v-model="draft.basic"
          mode="create"
          :draft="draft"
        />
      </div>
      <div class="project-create-card__section">
        <h2>2. {{ t("projectManagement.modal.steps.scene") }}</h2>
        <ProjectSceneStep
          ref="sceneRef"
          v-model="draft.scene"
          mode="create"
          :draft="draft"
        />
      </div>
      <div class="project-create-card__section">
        <h2>3. {{ t("projectManagement.modal.steps.members") }}</h2>
        <ProjectMemberStep
          ref="membersRef"
          v-model="draft.members"
          mode="create"
          :draft="draft"
        />
      </div>
      <div class="project-create-card__section">
        <h2>4. {{ t("projectManagement.modal.steps.dataSource") }}</h2>
        <ProjectDataSourceStep
          ref="dataSourceRef"
          v-model="draft.dataSource"
          mode="create"
          :draft="draft"
        />
      </div>
      <footer class="project-create-card__footer">
        <a-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ t("projectManagement.modal.actions.create") }}
        </a-button>
        <a-button :disabled="submitting" @click="handleBack">
          {{ t("projectManagement.modal.actions.cancel") }}
        </a-button>
      </footer>
    </section>
  </main>
</template>

<style scoped lang="less">
.project-create-page {
  min-height: 100%;
  padding: 16px 24px 24px;
  background: var(--dm-bg-layout);
}
.project-create-page__back {
  margin-bottom: 8px;
  padding-inline: 0;
}
.project-create-card {
  width: min(1440px, 100%);
  margin: 0 auto;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 8px rgb(0 0 0 / 4%);
}
.project-create-card__section {
  padding: 24px;
  border-bottom: 1px solid var(--dm-border-2);
}
.project-create-card__section h2 {
  margin: 0 0 20px;
  color: var(--dm-text);
  font-size: 0.16rem;
  font-weight: 600;
}
.project-create-card__footer {
  display: flex;
  gap: 8px;
  padding: 16px 24px;
}
.project-create-card__section:nth-child(1) :deep(.ant-form),
.project-create-card__section:nth-child(2) :deep(.ant-form) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}
.project-create-card__section:nth-child(1) :deep(.ant-form-item:nth-child(4)),
.project-create-card__section:nth-child(2) :deep(.scene-detail) {
  grid-column: 1 / -1;
}
@media (width <= 768px) {
  .project-create-page {
    padding-inline: 16px;
  }
  .project-create-card__section:nth-child(1) :deep(.ant-form),
  .project-create-card__section:nth-child(2) :deep(.ant-form) {
    display: block;
  }
}
</style>
