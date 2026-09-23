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
const ownerRef = ref<ProjectStepExpose<unknown>>();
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
    { key: "members", control: ownerRef.value },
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
  <div ref="pageRef" class="project-create-page">
    <h1 class="font-xl m-b-24">{{ t("projectManagement.create.title") }}</h1>
    <section class="pc-section" data-section="basic" tabindex="-1">
      <h2 class="font-md m-b-24">{{ t("projectManagement.create.basic") }}</h2>
      <ProjectBasicInfoStep
        ref="basicRef"
        v-model="draft.basic"
        class="pc-form"
        section="basic"
        :mode="formMode"
        :draft="draft"
      />
    </section>
    <section class="pc-section" data-section="scene" tabindex="-1">
      <h2 class="font-md m-b-24">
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
        {{ t("projectManagement.modal.steps.members") }}
      </h2>
      <ProjectBasicInfoStep
        ref="ownerRef"
        v-model="draft.basic"
        class="pc-form pc-form--owner"
        section="owner"
        :mode="formMode"
        :draft="draft"
      />
      <ProjectMemberStep
        ref="membersRef"
        v-model="draft.members"
        class="pc-form"
        :mode="formMode"
        :draft="draft"
      />
    </section>
    <section class="pc-section" data-section="data" tabindex="-1">
      <h2 class="font-md m-b-24">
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
  width: 84%;
  margin-inline: auto;
  height: 100%;
  overflow-y: auto;
  padding: 0 8px 24px 0;
}
.pc-section {
  margin-bottom: 24px;
  padding: 24px;
  border: 1px solid var(--dm-border);
  border-radius: 8px;
  background: var(--dm-bg-container);
  scroll-margin-top: 16px;
}
.pc-section h2 {
  color: var(--dm-text);
  font-weight: 600;
}
.pc-section:focus-visible {
  outline: 2px solid var(--dm-primary);
}
.pc-actions {
  gap: 12px;
}
/* 桌面按原型保留右侧留白；双列各占卡片约 27%，长文本和成员区域占 60%。 */
@media (width > 1200px) {
  .pc-section > .pc-form {
    width: 60%;
  }
  .pc-section > .pc-form--owner {
    width: 27%;
  }
  .pc-form :deep(.pbi-row),
  .pc-form :deep(.psc-row),
  .pc-form :deep(.pds-row) {
    column-gap: 10%;
  }
}
@media (width <= 640px) {
  .project-create-page {
    width: 100%;
  }
  .pc-section {
    padding: 16px;
  }
}
</style>
