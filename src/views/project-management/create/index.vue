<script setup lang="ts">
import { computed, inject, nextTick, onMounted, reactive, ref } from "vue";
import { message } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { createProjectApi } from "@/api/project";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import ProjectBasicInfoStep from "../components/ProjectBasicInfoStep.vue";
import ProjectSceneStep from "../components/ProjectSceneStep.vue";
import ProjectMemberStep from "../components/ProjectMemberStep.vue";
import ProjectDataSourceStep from "../components/ProjectDataSourceStep.vue";
import { createEmptyProjectDraft, toCreateProjectParams } from "../utils";
import type { ProjectModalMode, ProjectStepExpose } from "../types";

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const draft = reactive(createEmptyProjectDraft());
// 从开始校验即锁定确认，阻止多个异步校验流程同时发送创建请求。
const confirming = ref(false);
const basicRef = ref<ProjectStepExpose<unknown>>();
const sceneRef = ref<ProjectStepExpose<unknown>>();
const membersRef = ref<ProjectStepExpose<unknown>>();
const dataRef = ref<ProjectStepExpose<unknown>>();
const iterationRef = ref<ProjectStepExpose<unknown>>();
const pageRef = ref<HTMLElement>();
/** 从校验开始锁定输入，防止已校验字段在后续异步校验期间被修改。 */
const formMode = computed<ProjectModalMode>(() =>
  confirming.value ? "view" : "create",
);

/** 返回仍然挂载的项目列表，由列表在子路由退出时刷新真实数据。 */
function returnToProjects(): void {
  void router.push({ name: "project-management" });
}

/** 取消不发送创建请求，校验或提交中的点击不启动第二次导航。 */
function handleCancel(): void {
  if (!confirming.value) returnToProjects();
}

/** 校验各分区并定位首个错误；依赖未挂载时不能默认为校验成功。 */
async function validateSections(): Promise<boolean> {
  const sections = [
    { key: "basic", control: basicRef.value },
    { key: "scene", control: sceneRef.value },
    { key: "members", control: membersRef.value },
    { key: "data", control: dataRef.value },
    { key: "iteration", control: iterationRef.value },
  ];
  for (const section of sections) {
    try {
      if (!section.control)
        throw new Error(t("projectManagement.create.invalidForm"));
      await section.control.validate();
    } catch (error) {
      // 原生字段校验已有内联错误；依赖状态等业务异常单独给出明确提示。
      if (error instanceof Error) message.error(error.message);
      // 等内联错误渲染后滚动；不以全局提示替代具体字段错误。
      await nextTick();
      const element = pageRef.value?.querySelector<HTMLElement>(
        `[data-section="${section.key}"]`,
      );
      element?.scrollIntoView({ block: "start", behavior: "smooth" });
      element?.focus({ preventScroll: true });
      return false;
    }
  }
  return true;
}

/** 只在全部校验通过且接口明确成功后离开；失败保留本次草稿。 */
async function handleConfirm(): Promise<void> {
  if (confirming.value) return;
  confirming.value = true;
  try {
    if (!(await validateSections())) return;
    const created = await createProjectApi(toCreateProjectParams(draft));
    if (created !== true)
      throw new Error(t("projectManagement.feedback.createFailed"));
    message.success(t("projectManagement.feedback.createSuccess"));
    returnToProjects();
  } catch (error) {
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.feedback.createFailed"),
    );
  } finally {
    confirming.value = false;
  }
}

/** 直达路由和从列表进入都生成一致面包屑，不依赖历史缓存。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    {
      path: "/project-management/create",
      title: t("projectManagement.create.title"),
    },
  ]);
});
</script>

<template>
  <div class="project-create-page">
    <div ref="pageRef" class="pc-scroll">
      <section class="pc-section" data-section="basic" tabindex="-1">
        <h2 class="font-md m-b-24">
          <span class="pc-section-index">1.</span>
          {{ t("projectManagement.create.basic") }}
        </h2>
        <ProjectBasicInfoStep
          ref="basicRef"
          v-model="draft.basic"
          class="pc-form"
          :mode="formMode"
          :draft="draft"
        />
      </section>
      <section class="pc-section" data-section="scene" tabindex="-1">
        <h2 class="font-md m-b-24">
          <span class="pc-section-index">2.</span>
          {{ t("projectManagement.modal.steps.scene") }}
        </h2>
        <ProjectSceneStep
          ref="sceneRef"
          v-model="draft.scene"
          class="pc-form"
          :mode="formMode"
          :draft="draft"
        />
      </section>
      <section class="pc-section" data-section="members" tabindex="-1">
        <h2 class="font-md m-b-24">
          <span class="pc-section-index">3.</span>
          {{ t("projectManagement.modal.steps.members") }}
        </h2>
        <ProjectMemberStep
          ref="membersRef"
          v-model="draft.members"
          v-model:owner-user-id="draft.basic.ownerUserId"
          class="pc-form"
          :mode="formMode"
          :draft="draft"
        />
      </section>
      <section class="pc-section" data-section="data" tabindex="-1">
        <h2 class="font-md m-b-24">
          <span class="pc-section-index">4.</span>
          {{ t("projectManagement.modal.steps.dataSource") }}
        </h2>
        <ProjectDataSourceStep
          ref="dataRef"
          v-model="draft.dataSource"
          class="pc-form"
          section="data"
          :mode="formMode"
          :draft="draft"
        />
      </section>
      <section class="pc-section" data-section="iteration" tabindex="-1">
        <h2 class="font-md m-b-24">
          <span class="pc-section-index">5.</span>
          {{ t("projectManagement.create.iteration") }}
        </h2>
        <ProjectDataSourceStep
          ref="iterationRef"
          v-model="draft.dataSource"
          class="pc-form"
          section="iteration"
          :mode="formMode"
          :draft="draft"
        />
      </section>
    </div>
    <footer class="flex pc-actions">
      <a-button :disabled="confirming" @click="handleCancel">{{
        t("projectManagement.create.cancel")
      }}</a-button>
      <a-button type="primary" :loading="confirming" @click="handleConfirm">{{
        t("projectManagement.create.confirm")
      }}</a-button>
    </footer>
  </div>
</template>

<style scoped>
.project-create-page {
  box-sizing: border-box;
  width: calc(100% - 48px);
  height: calc(100% - 48px);
  min-height: 0;
  margin: 24px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--dm-bg-container);
}
.pc-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: 24px;
}
.pc-section {
  margin: 0;
  padding: 24px;
  background: transparent;
  scroll-margin-top: 16px;
}
.pc-section h2 {
  color: var(--dm-text);
  font-weight: 600;
}
.pc-section-index {
  margin-right: 4px;
}
.pc-section:focus-visible {
  outline: 2px solid var(--dm-primary);
}
.pc-actions {
  flex: 0 0 auto;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid var(--dm-border);
  background: var(--dm-bg-container);
}
/* 桌面保持表单内容左对齐；双列各占模块约 27%，长文本和成员区域占 60%。 */
@media (width > 1200px) {
  .pc-section > .pc-form {
    width: 60%;
  }
  .pc-form :deep(.pbi-row),
  .pc-form :deep(.psc-row),
  .pc-form :deep(.pds-row) {
    column-gap: 10%;
  }
}
@media (width <= 640px) {
  .pc-section {
    padding: 16px;
  }
}
</style>
