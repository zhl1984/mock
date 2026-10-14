<script setup lang="ts">
import { inject, nextTick, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import dayjs from "dayjs";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import ProjectFormSection from "../components/ProjectFormSection.vue";
import ProjectBasicInfoStep from "../components/ProjectBasicInfoStep.vue";
import ProjectMemberStep from "../components/ProjectMemberStep.vue";
import ProjectDataSourceStep from "../components/ProjectDataSourceStep.vue";
import ProjectLabelTemplateStep from "../components/ProjectLabelTemplateStep.vue";
import ProjectQualityPlanStep from "../components/ProjectQualityPlanStep.vue";
import ProjectIterationStep from "../components/ProjectIterationStep.vue";
import type { ProjectFormDraft } from "../types";

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);
const basicRef = ref<InstanceType<typeof ProjectBasicInfoStep>>();
const membersRef = ref<InstanceType<typeof ProjectMemberStep>>();
const dataRef = ref<InstanceType<typeof ProjectDataSourceStep>>();
const labelTemplateRef = ref<InstanceType<typeof ProjectLabelTemplateStep>>();
const qualityPlanRef = ref<InstanceType<typeof ProjectQualityPlanStep>>();
const iterationRef = ref<InstanceType<typeof ProjectIterationStep>>();
const contentRef = ref<HTMLElement>();
const submitting = ref(false);
const draft = reactive<ProjectFormDraft>({
  basic: {
    projectName: "",
    sceneType: undefined,
    projectDesc: "",
    dateRange: [dayjs().format("YYYY-MM-DD"), dayjs().format("YYYY-MM-DD")],
    projectTypeCategory: "image",
    projectType: undefined,
  },
  members: {
    memberUserIds: [],
    annotatorUserId: undefined,
    reviewerUserIds: [undefined],
  },
  qualityPlan: { qualityPlanId: undefined },
  dataSource: {
    datasetId: undefined,
    dataType: "",
    batchSize: 100,
  },
  labelTemplate: { labelTemplateId: undefined },
  iteration: {
    preAnnotationEnabled: false,
    iterationEnabled: false,
    iterationConfig: { targetAccuracy: 90, maxRounds: 5 },
  },
});

/** 独立路由始终保留列表返回入口，并激活原项目管理菜单。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    {
      path: "/project-management/create",
      title: t("projectManagement.createPage.title"),
    },
  ]);
});

/** 取消或创建成功后返回列表，重新挂载时刷新列表与统计。 */
function handleBack(): void {
  void router.push({ name: "project-management" });
}

/** 按显示顺序校验全部区域；首个失败区域进入视口并保留所有输入。 */
async function handleCreate(): Promise<void> {
  if (submitting.value) return;
  submitting.value = true;
  const sections = [
    basicRef.value,
    dataRef.value,
    labelTemplateRef.value,
    qualityPlanRef.value,
    membersRef.value,
    iterationRef.value,
  ];
  try {
    for (let index = 0; index < sections.length; index += 1) {
      try {
        await sections[index]?.validate();
      } catch {
        // 子表单负责显示错误，这里只负责滚动定位，不发送创建请求。
        await nextTick();
        const failedField = contentRef.value?.querySelector<HTMLElement>(
          ".ant-form-item-has-error, .pmc-error",
        );
        const failedSection =
          failedField?.closest<HTMLElement>(".project-form-section") ??
          contentRef.value?.querySelectorAll<HTMLElement>(
            ".project-form-section",
          )[index];
        failedSection?.scrollIntoView({ block: "start", behavior: "smooth" });
        return;
      }
    }
    // 组件始终挂载，统一收集最新快照后复用既有 API 转换边界。
    draft.basic = basicRef.value!.getForm();
    draft.dataSource = dataRef.value!.getForm();
    draft.labelTemplate = labelTemplateRef.value!.getForm();
    draft.qualityPlan = qualityPlanRef.value!.getForm();
    draft.members = membersRef.value!.getForm();
    draft.iteration = iterationRef.value!.getForm();
    message.success(t("projectManagement.feedback.createSuccess"));
    handleBack();
  } catch (error: unknown) {
    // 服务端失败时留在原页，用户可修改后重新提交。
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
  <DmAppFormPageShell class="project-create-page">
    <div
      ref="contentRef"
      class="pc-sections app-form-page-form"
      :inert="submitting"
      :aria-busy="submitting"
    >
      <ProjectFormSection :title="t('projectManagement.createPage.basic')">
        <ProjectBasicInfoStep
          ref="basicRef"
          mode="create"
          :model-value="draft.basic"
          :draft="draft"
        />
      </ProjectFormSection>
      <ProjectFormSection :title="t('projectManagement.createPage.dataSource')">
        <ProjectDataSourceStep
          ref="dataRef"
          mode="create"
          :model-value="draft.dataSource"
          :draft="draft"
        />
      </ProjectFormSection>
      <ProjectFormSection
        :title="t('projectManagement.createPage.labelTemplate')"
      >
        <ProjectLabelTemplateStep
          ref="labelTemplateRef"
          mode="create"
          :model-value="draft.labelTemplate"
          :draft="draft"
        />
      </ProjectFormSection>
      <ProjectFormSection
        :title="t('projectManagement.createPage.qualityPlan')"
      >
        <ProjectQualityPlanStep
          ref="qualityPlanRef"
          mode="create"
          :model-value="draft.qualityPlan"
          :draft="draft"
          @update:model-value="draft.qualityPlan = $event"
        />
      </ProjectFormSection>
      <ProjectFormSection :title="t('projectManagement.createPage.members')">
        <ProjectMemberStep
          ref="membersRef"
          mode="create"
          :model-value="draft.members"
          :draft="draft"
        />
      </ProjectFormSection>
      <ProjectIterationStep
        ref="iterationRef"
        mode="create"
        :model-value="draft.iteration"
        :draft="draft"
      />
    </div>
    <template #actions>
      <a-button type="primary" :loading="submitting" @click="handleCreate">{{
        t("common.confirmAction")
      }}</a-button>
      <a-button :disabled="submitting" @click="handleBack">{{
        t("projectManagement.createPage.cancel")
      }}</a-button>
    </template>
  </DmAppFormPageShell>
</template>

<style scoped>
/* 保留公共壳的单一滚动区和固定操作栏，所有步骤共享同一张内容卡片。 */
.project-create-page :deep(.afp-card) {
  background: var(--dm-bg-container);
}
.project-create-page :deep(.project-form-section) {
  padding: 20px 0;
}
.pc-sections > .project-form-section:first-child {
  padding-top: 0;
}
.pc-sections > :last-child :deep(.project-form-section) {
  padding-bottom: 0;
}
.project-create-page :deep(.app-form-page-form) {
  width: 100%;
}
.project-create-page {
  --project-control-width: 400px;
}
.pc-sections {
  display: flex;
  flex-direction: column;
}
.project-create-page :deep(.ant-form-item) {
  margin-bottom: 18px;
}
.project-create-page :deep(.ant-form-item:last-child) {
  margin-bottom: 0;
}
/* 成对字段保持标准列宽，空间不足时由 Flex 自动换行并收缩至容器宽度。 */
.project-create-page :deep(.pc-field-row) {
  margin-bottom: 18px;
}
.project-create-page :deep(.pc-field-row:last-child) {
  margin-bottom: 0;
}
.project-create-page :deep(.pc-field-row > .ant-form-item) {
  flex: 0 1 var(--project-control-width);
  min-width: 0;
  max-width: 100%;
  margin-bottom: 0;
}
.project-create-page :deep(.pc-field-row .ant-form-item-control-input-content) {
  flex-basis: auto;
  width: 100%;
}
.project-create-page :deep(.ant-form-item-label) {
  padding-bottom: 6px;
}
.project-create-page :deep(.ant-form-item-control-input-content) {
  flex: 0 0 var(--project-control-width);
  max-width: var(--project-control-width);
  width: var(--project-control-width);
}
.project-create-page
  :deep(.project-type-form-item .ant-form-item-control-input-content) {
  flex: 0 0 100%;
  max-width: 100%;
  width: 100%;
}
.project-create-page :deep(.pmc-tree) {
  width: calc(var(--project-control-width) / 2);
}
.project-create-page :deep(.ant-input),
.project-create-page :deep(.ant-picker),
.project-create-page :deep(.ant-select-selector),
.project-create-page :deep(.ant-input-number) {
  min-height: 40px;
  border-radius: 8px;
}
.project-create-page :deep(.ant-input-number-input) {
  height: 38px;
}
.project-create-page :deep(.ant-select-single .ant-select-selection-item),
.project-create-page
  :deep(.ant-select-single .ant-select-selection-placeholder) {
  line-height: 38px;
}
.project-create-page :deep(textarea.ant-input) {
  min-height: 40px;
  padding: 8px 12px;
}
@media (width <= 640px) {
  .project-create-page :deep(.ant-form-item-control-input-content) {
    flex-basis: 100%;
    max-width: 100%;
    width: 100%;
  }
  .project-create-page :deep(.pmc-tree) {
    width: 100%;
  }
}
</style>
