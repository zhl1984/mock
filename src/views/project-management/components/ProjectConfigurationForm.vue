<script setup lang="ts">
import {
  computed,
  inject,
  nextTick,
  onMounted,
  reactive,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import { createProjectDesign } from "@/api/project-design";
import {
  assertWorkflowDataset,
  listProjectWorkflowReleases,
  type ProjectWorkflowRelease,
} from "@/api/project-workflow";
import { createDefaultLlmConfig, getLlmProject } from "@/api/llm-image-project";
import { getDatasetSamplesApi } from "@/api/dataset";
import { readWorkflowImageSize } from "@/api/workflow-resources";
import { getQualityPlanDetailApi } from "@/api/quality-plan";
import type {
  LlmImageConfig,
  LlmInputSample,
} from "@/api/llm-image-project/types";
import llmImageForm from "@/locales/messages/llm-image-form";
import LlmImageSettings from "./LlmImageSettings.vue";
import { saveProjectDetailDesignChanges } from "@/api/project-detail-design";
import dayjs from "dayjs";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import DmAppFormPageShell from "@/components/Form/FormPageShell.vue";
import ProjectFormSection from "@/views/project-management/components/ProjectFormSection.vue";
import ProjectBasicInfoStep from "@/views/project-management/components/ProjectBasicInfoStep.vue";
import ProjectMemberStep from "@/views/project-management/components/ProjectMemberStep.vue";
import ProjectDataSourceStep from "@/views/project-management/components/ProjectDataSourceStep.vue";
import ProjectLabelTemplateStep from "@/views/project-management/components/ProjectLabelTemplateStep.vue";
import ProjectQualityPlanStep from "@/views/project-management/components/ProjectQualityPlanStep.vue";
import ProjectIterationStep from "@/views/project-management/components/ProjectIterationStep.vue";
import type {
  ProjectDetailDisplay,
  ProjectFormDraft,
  ProjectModalMode,
} from "@/views/project-management/types";
import {
  PROJECT_REVIEWER_KEYS,
  fromProjectDetail,
} from "@/views/project-management/utils";

const props = defineProps<{
  mode: ProjectModalMode;
  snapshot?: ProjectDetailDisplay;
}>();
const emit = defineEmits<{ (event: "saved"): void }>();

const { t } = useI18n({
  useScope: "local",
  messages: { "zh-CN": { llmImageForm } },
});
const llmSettingsRef = ref<InstanceType<typeof LlmImageSettings>>();
const llmTrialRef = ref<InstanceType<typeof LlmImageSettings>>();
const llmPromptRef = ref<InstanceType<typeof LlmImageSettings>>();
// 已有项目回显提示词快照；新建项目留空，避免把范例当成用户输入。
const llmConfig = ref<LlmImageConfig>(
  props.snapshot?.llmImage
    ? JSON.parse(JSON.stringify(props.snapshot.llmImage))
    : { ...createDefaultLlmConfig(), prompt: "" },
);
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
// 两份快照分别落盘；任务初始化重试只使用已保存项目编号，防止重复创建。
const pendingProjectCode = ref<string>();
// 详情在项目切换时按 key 重新挂载，避免旧项目表单状态遗留。
const draft = reactive<ProjectFormDraft>(
  props.snapshot
    ? fromProjectDetail(props.snapshot)
    : {
        basic: {
          projectName: "",
          sceneType: undefined,
          projectDesc: "",
          dateRange: [
            dayjs().format("YYYY-MM-DD"),
            dayjs().format("YYYY-MM-DD"),
          ],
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
      },
);

// 即时类型由基础表单事件同步，避免用户选择后仍显示传统 SALT 配置。
const isLlmImage = computed(
  () => draft.basic.projectType === "llm-image-annotation",
);
const isCreatingLlmImage = computed(
  () => props.mode === "create" && isLlmImage.value,
);
const plans = shallowRef<ProjectWorkflowRelease[]>([]);
const planKey = ref<string>();
const planError = ref("");
const selectedPlan = computed(() =>
  plans.value.find((plan) => releaseKey(plan) === planKey.value),
);
const planPromptConfig = computed(() => ({
  ...llmConfig.value,
  ...selectedPlan.value?.generation,
}));
const planOptions = computed(() =>
  plans.value.map((plan) => ({
    value: releaseKey(plan),
    label: t("opsWorkflows.platform.projectPlanLabel", {
      name: plan.name,
      version: plan.version,
    }),
  })),
);
const planSnapshot = computed(() => {
  const plan = selectedPlan.value;
  return (
    plan && {
      labelTemplate: plan.labelTemplate,
      qualityPlan: {
        name: plan.qualityPlan.name,
        levelCount: plan.qualityPlan.reviewPercents.length,
      },
    }
  );
});

/** The choice identifies an immutable release rather than the mutable canvas draft. */
function releaseKey(plan: ProjectWorkflowRelease) {
  return plan.id + "@" + plan.version;
}
watch(isLlmImage, async (enabled, _, cleanup) => {
  planKey.value = undefined;
  planError.value = "";
  if (!enabled || props.mode !== "create") return;
  let current = true;
  cleanup(() => {
    current = false;
  });
  try {
    const records = await listProjectWorkflowReleases();
    if (current) plans.value = [...records].reverse();
  } catch (cause) {
    if (current)
      planError.value =
        cause instanceof Error ? cause.message : t("opsWorkflows.loadFailed");
  }
});
watch(selectedPlan, (plan) => {
  if (plan) {
    draft.labelTemplate = { labelTemplateId: plan.labelTemplate.id };
    draft.qualityPlan = { qualityPlanId: plan.qualityPlan.id };
  }
});

// 新类型不进入共用类型目录；历史详情转换后仅在本表单恢复正确分类。
if (props.snapshot && isLlmImage.value)
  draft.basic.projectTypeCategory = "large-model";

/** 分页冻结所选数据集的实际成员与尺寸，禁止借用其他设计素材补足数量。 */
async function collectLlmConfig(
  plan?: ProjectWorkflowRelease,
): Promise<LlmImageConfig> {
  if (plan) await assertWorkflowDataset(plan, draft.dataSource.datasetId!);
  const config: LlmImageConfig = plan
    ? {
        ...createDefaultLlmConfig(),
        ...plan.generation,
        workflow: {
          id: plan.id,
          name: plan.name,
          version: plan.version,
          designer: plan.designer,
          workbenches: plan.workbenches,
        },
      }
    : {
        ...llmSettingsRef.value!.getForm(),
        ...llmPromptRef.value!.getPromptSnapshot(),
      };
  // 新建项目统一使用本次表单的必做试标数量，包括本地试点方案。
  config.trialEnabled = true;
  config.trialCount = llmTrialRef.value!.getForm().trialCount;
  const samples: LlmInputSample[] = [];
  const ids = new Set<string>();
  // 数据集类型决定输入方式，忽略旧项目表单中的手动选择。
  config.inputMode =
    draft.dataSource.dataType.toUpperCase() === "VIDEO" ? "video" : "image";
  let total: number | undefined;
  let received = 0;
  for (let page = 1; ; page += 1) {
    const result = await getDatasetSamplesApi({
      datasetId: draft.dataSource.datasetId!,
      page,
      pageSize: 200,
    });
    if (
      !Number.isSafeInteger(result.total) ||
      result.total < 0 ||
      (total !== undefined && total !== result.total) ||
      (!result.list.length && received < result.total)
    )
      throw new Error(t("llmImageForm.samplesChanged"));
    total = result.total;
    received += result.list.length;
    for (const item of result.list) {
      // 缺少图片引用的成员不是有效输入；重复成员只保留第一次出现。
      if (
        !item.imagePath ||
        !Number.isSafeInteger(item.id) ||
        ids.has(String(item.id))
      )
        continue;
      ids.add(String(item.id));
      let { width, height } = item;
      // Older dataset endpoints only return the image reference.
      if (plan && (!width || !height))
        ({ width, height } = await readWorkflowImageSize({
          ...item,
          imagePath: item.imagePath,
        }));
      if (
        !width ||
        !height ||
        !Number.isFinite(width) ||
        !Number.isFinite(height) ||
        width <= 0 ||
        height <= 0
      )
        throw new Error(
          t("llmImageForm.sampleDimensions", { name: item.name ?? item.id }),
        );
      const sample: LlmInputSample = {
        id: String(item.id),
        name: item.name ?? String(item.id),
        imageUrl: item.imagePath,
        imageWidth: width,
        imageHeight: height,
      };
      if (config.inputMode === "video") {
        // 仅消费带真实来源的已有帧；普通图片不能冒充视频抽样结果。
        const frame = item;
        if (
          !frame.sourceVideo ||
          typeof frame.timestamp !== "number" ||
          !Number.isFinite(frame.timestamp) ||
          frame.timestamp < 0
        )
          throw new Error(t("llmImageForm.videoMetadata"));
        sample.sourceVideo = frame.sourceVideo;
        sample.timestamp = frame.timestamp;
      }
      samples.push(sample);
    }
    if (received >= total) break;
  }
  if (received !== total) throw new Error(t("llmImageForm.samplesChanged"));
  if (!samples.length) throw new Error(t("llmImageForm.samplesEmpty"));
  if (plan && config.inputMode !== "image")
    throw new Error(t("opsWorkflows.platform.projectDataScope"));
  if (plan)
    return {
      ...config,
      samples,
      levelCount: plan.qualityPlan.reviewPercents.length,
      reviewPercent: plan.qualityPlan.reviewPercents[0]!,
      reviewPercents: [...plan.qualityPlan.reviewPercents],
    };
  const quality = await getQualityPlanDetailApi(
    draft.qualityPlan.qualityPlanId!,
  );
  const levels = [...quality.levels].sort(
    (a, b) => a.levelOrder - b.levelOrder,
  );
  // 每级保留自己的抽检比例；试标一级全量规则由任务域单独执行。
  const reviewPercents = levels.map((level) =>
    level.scope === "full" ? 100 : (level.sampleRate ?? 0),
  );
  const reviewPercent = reviewPercents[0] ?? 0;
  if (
    !levels.length ||
    levels.length > 3 ||
    reviewPercents.some(
      (percent) => !Number.isInteger(percent) || percent < 1 || percent > 100,
    )
  )
    throw new Error(t("llmImageForm.qualityMissing"));
  if (config.trialEnabled && samples.length < config.trialCount)
    message.info(t("llmImageForm.samplesFew", { count: samples.length }));
  return {
    ...config,
    templateMappings: draft.labelTemplate.labelTemplateId
      ? config.templateMappings
      : {},
    samples,
    levelCount: levels.length,
    reviewPercent,
    reviewPercents,
  };
}

/** 独立路由始终保留列表返回入口，并激活原项目管理菜单。 */
onMounted(() => {
  // 详情由路由页维护自己的面包屑，不覆盖为新建项目。
  if (props.mode === "view") return;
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

/** 详情只校验并保存允许修改的区域，其余配置不进入更新参数。 */
async function handleSave(): Promise<void> {
  if (submitting.value || !props.snapshot) return;
  submitting.value = true;
  try {
    // 校验失败由字段原位提示，先保留输入并定位错误，不显示保存成功。
    try {
      await basicRef.value?.validate();
      await membersRef.value?.validate();
    } catch {
      await nextTick();
      contentRef.value
        ?.querySelector(".ant-form-item-has-error, .pmc-error")
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const basic = basicRef.value!.getForm();
    const [startDate, deadline] = basic.dateRange;
    if (!startDate || !deadline) return;
    await saveProjectDetailDesignChanges(props.snapshot.projectCode, {
      startDate,
      deadline,
      projectDesc: basic.projectDesc,
      ...membersRef.value!.getAssignments(),
    });
    emit("saved");
    message.success(t("projectManagement.detail.edit.saveSuccess"));
  } catch (error: unknown) {
    // 存储不可用时保留草稿，允许用户再次确认。
    message.error(
      error instanceof Error
        ? error.message
        : t("projectManagement.detail.edit.saveFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

/** 按显示顺序校验全部区域；首个失败区域进入视口并保留所有输入。 */
async function handleCreate(): Promise<void> {
  // 只读模式同时阻断提交入口，不能仅依赖按钮隐藏。
  if (props.mode === "view" || submitting.value) return;
  submitting.value = true;
  // 再读一次基础类型，确保事件尚未刷新时也能挂载正确的模型服务。
  draft.basic = basicRef.value!.getForm();
  await nextTick();
  const plan = selectedPlan.value;
  const sections = pendingProjectCode.value
    ? []
    : [
        basicRef.value,
        dataRef.value,
        ...(plan
          ? []
          : [
              isLlmImage.value ? llmPromptRef.value : labelTemplateRef.value,
              qualityPlanRef.value,
            ]),
        membersRef.value,
        ...(isLlmImage.value
          ? [llmTrialRef.value, ...(plan ? [] : [llmSettingsRef.value])]
          : [iterationRef.value]),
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
    // 项目已经创建时只重试任务初始化，固定已提交配置，不再分配第二个项目编号。
    if (pendingProjectCode.value) {
      await getLlmProject(pendingProjectCode.value);
      message.success(t("projectManagement.feedback.createSuccess"));
      handleBack();
      return;
    }
    // 组件始终挂载，统一收集最新快照后复用既有 API 转换边界。
    draft.basic = basicRef.value!.getForm();
    draft.dataSource = dataRef.value!.getForm();
    if (!plan) {
      if (!isLlmImage.value)
        draft.labelTemplate = labelTemplateRef.value!.getForm();
      draft.qualityPlan = qualityPlanRef.value!.getForm();
    }
    draft.members = membersRef.value!.getForm();
    if (!isLlmImage.value) draft.iteration = iterationRef.value!.getForm();
    const llmImage = isLlmImage.value
      ? await collectLlmConfig(plan)
      : undefined;
    // 仅保存用户已确认的 mock 配置；写入失败由现有错误分支保留表单。
    const categoryIds = {
      image: 1,
      "point-cloud": 2,
      text: 3,
      "large-model": 4,
      "audio-video": 5,
      collection: 6,
    };
    const created = await createProjectDesign({
      projectName: draft.basic.projectName,
      projectDesc: draft.basic.projectDesc,
      projectType: draft.basic.projectType,
      startDate: draft.basic.dateRange[0] ?? undefined,
      deadline: draft.basic.dateRange[1] ?? "",
      annotationTypeId: categoryIds[draft.basic.projectTypeCategory],
      sceneId: 0,
      sceneName: draft.basic.sceneType,
      ownerUserId: -1,
      datasetId: draft.dataSource.datasetId!,
      dataType: draft.dataSource.dataType,
      batchSize: draft.dataSource.batchSize!,
      dataCount: 0,
      annotatorUserIds:
        draft.members.annotatorUserId === undefined
          ? []
          : [draft.members.annotatorUserId],
      qualityUserIds: Object.fromEntries(
        draft.members.reviewerUserIds.map((id, index) => [
          PROJECT_REVIEWER_KEYS[index],
          id === undefined ? [] : [id],
        ]),
      ),
      memberNames: membersRef.value!.getAssignments?.().memberNames ?? {},
      llmImage,
      preAnnotationEnabled:
        isLlmImage.value || draft.iteration.preAnnotationEnabled,
      iterationEnabled: !isLlmImage.value && draft.iteration.iterationEnabled,
      iterationConfig:
        !isLlmImage.value && draft.iteration.iterationEnabled
          ? {
              targetAccuracy: draft.iteration.iterationConfig.targetAccuracy!,
              maxRounds: draft.iteration.iterationConfig.maxRounds!,
            }
          : null,
      ...dataRef.value!.getSnapshot?.(),
      ...(planSnapshot.value ?? {
        ...labelTemplateRef.value?.getSnapshot?.(),
        ...qualityPlanRef.value!.getSnapshot?.(),
      }),
    });
    // 项目落盘后立即创建关联任务并执行试标，不延迟到用户打开任务列表。
    if (llmImage) {
      pendingProjectCode.value = created.projectCode;
      await getLlmProject(created.projectCode);
    }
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
  <DmAppFormPageShell
    class="project-create-page"
    :class="{ 'project-config-page--view': mode === 'view' }"
  >
    <div
      ref="contentRef"
      class="pc-sections app-form-page-form"
      :inert="submitting || Boolean(pendingProjectCode)"
      :aria-busy="submitting"
    >
      <ProjectFormSection :title="t('projectManagement.createPage.basic')">
        <template v-if="$slots['basic-actions']" #header>
          <slot name="basic-actions" />
        </template>
        <ProjectBasicInfoStep
          ref="basicRef"
          :mode="mode"
          :model-value="draft.basic"
          :draft="draft"
          :editable="mode === 'view'"
          @update:model-value="draft.basic = $event"
        >
          <template v-if="isLlmImage" #llm-prompt>
            <a-form-item
              v-if="mode === 'create' && (planOptions.length || planError)"
              :label="t('opsWorkflows.platform.projectPlan')"
            >
              <a-select
                v-model:value="planKey"
                :disabled="submitting"
                allow-clear
                :placeholder="t('opsWorkflows.platform.projectExisting')"
                :options="planOptions"
              />
              <a-alert v-if="planError" type="error" :message="planError" />
            </a-form-item>
            <a-form-item
              v-if="selectedPlan || snapshot?.llmImage?.workflow"
              :label="t('opsWorkflows.platform.projectPlan')"
            >
              <a-input
                :value="
                  selectedPlan?.name ?? snapshot?.llmImage?.workflow?.name
                "
                disabled
              />
            </a-form-item>
            <LlmImageSettings
              v-if="mode === 'view' && !selectedPlan"
              ref="llmPromptRef"
              v-model="llmConfig"
              :mode="mode"
              section="prompt"
            />
          </template>
        </ProjectBasicInfoStep>
      </ProjectFormSection>
      <ProjectFormSection :title="t('projectManagement.createPage.dataSource')">
        <ProjectDataSourceStep
          ref="dataRef"
          :mode="mode"
          :model-value="draft.dataSource"
          :draft="draft"
          :snapshot="snapshot"
          @update:model-value="draft.dataSource = $event"
        />
      </ProjectFormSection>
      <ProjectFormSection
        v-if="isCreatingLlmImage"
        :title="t('llmImageForm.promptTemplateSection')"
      >
        <LlmImageSettings
          v-if="selectedPlan"
          :model-value="planPromptConfig"
          mode="view"
          section="prompt"
        />
        <LlmImageSettings
          v-else
          ref="llmPromptRef"
          v-model="llmConfig"
          mode="create"
          section="prompt"
        />
      </ProjectFormSection>
      <ProjectFormSection
        v-else
        :title="t('projectManagement.createPage.labelTemplate')"
      >
        <ProjectLabelTemplateStep
          ref="labelTemplateRef"
          :mode="selectedPlan ? 'view' : mode"
          :model-value="draft.labelTemplate"
          :draft="draft"
          :snapshot="planSnapshot ?? snapshot"
          @update:model-value="draft.labelTemplate = $event"
        />
      </ProjectFormSection>
      <ProjectFormSection
        :title="t('projectManagement.createPage.qualityPlan')"
      >
        <ProjectQualityPlanStep
          ref="qualityPlanRef"
          :mode="selectedPlan ? 'view' : mode"
          :model-value="draft.qualityPlan"
          :draft="draft"
          :snapshot="planSnapshot ?? snapshot"
          @update:model-value="draft.qualityPlan = $event"
        />
      </ProjectFormSection>
      <ProjectFormSection :title="t('projectManagement.createPage.members')">
        <ProjectMemberStep
          ref="membersRef"
          :mode="mode"
          :model-value="draft.members"
          :draft="draft"
          :snapshot="snapshot"
          :workflow-reviewer-count="
            selectedPlan?.qualityPlan.reviewPercents.length
          "
          :editable="mode === 'view'"
        />
      </ProjectFormSection>
      <ProjectFormSection
        v-if="isCreatingLlmImage"
        :title="t('projectManagement.createPage.iteration')"
      >
        <LlmImageSettings
          ref="llmTrialRef"
          v-model="llmConfig"
          mode="create"
          section="trial"
        />
        <LlmImageSettings
          v-if="!selectedPlan"
          ref="llmSettingsRef"
          v-model="llmConfig"
          mode="create"
          section="model"
        />
      </ProjectFormSection>
      <ProjectIterationStep
        v-else
        ref="iterationRef"
        :mode="mode"
        :model-value="draft.iteration"
        :draft="draft"
        :snapshot="snapshot"
      >
        <template v-if="isLlmImage && !selectedPlan" #after-pre-annotation>
          <LlmImageSettings v-model="llmConfig" :mode="mode" section="trial" />
        </template>
        <template v-if="isLlmImage && !selectedPlan" #model-settings>
          <LlmImageSettings
            ref="llmSettingsRef"
            v-model="llmConfig"
            :mode="mode"
            section="model"
          />
        </template>
      </ProjectIterationStep>
    </div>
    <template v-if="mode === 'create'" #actions>
      <a-button type="primary" :loading="submitting" @click="handleCreate">{{
        t(
          pendingProjectCode
            ? "llmImageForm.retryInitialization"
            : "common.confirmAction",
        )
      }}</a-button>
      <a-button :disabled="submitting" @click="handleBack">{{
        t("projectManagement.createPage.cancel")
      }}</a-button>
    </template>
    <template v-else #actions>
      <a-button type="primary" :loading="submitting" @click="handleSave">{{
        t("common.confirmAction")
      }}</a-button>
      <a-button :disabled="submitting" @click="handleBack">{{
        t("common.cancel")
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
/* 两侧内容共享同一高度，清除左侧额外表单间距避免上下边界错位。 */
.project-create-page :deep(.lis-prompt-layout > .lis-prompt) {
  margin-bottom: 0;
}
/* 提示词跨两列（400 + 16 + 400），只在空间不足时收缩。 */
.project-create-page :deep(.lis-prompt .ant-form-item-control-input-content) {
  flex: 0 1 816px;
  max-width: 100%;
  width: 816px;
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
