<script setup lang="ts">
import { inject, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { message } from "ant-design-vue";
import { createProjectApi } from "@/api/project";
import type { CreateProjectInput } from "@/api/project";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import BasicConfigSection from "./components/BasicConfigSection.vue";
import DataSourceSection from "./components/DataSourceSection.vue";
import LabelTemplateSection from "./components/LabelTemplateSection.vue";
import ModelServiceSection from "./components/ModelServiceSection.vue";
import QualityPlanSection from "./components/QualityPlanSection.vue";
import TeamMemberSection from "./components/TeamMemberSection.vue";

const { t } = useI18n();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

// 页面草稿：六个模块经 v-model 聚合的表单状态，确认时统一校验并组装创建参数。
const form = reactive({
  projectName: "",
  sceneType: undefined as string | undefined,
  annotationTypeId: undefined as number | undefined,
  dateRange: undefined as [string, string] | undefined,
  description: "",
  datasetId: undefined as number | undefined,
  batchSize: 100 as number | undefined,
  labelTemplateId: undefined as string | undefined,
  qualitySchemeId: undefined as number | undefined,
  annotatorUserIds: [] as number[],
  qualityUserIds: {} as Record<string, number[]>,
  prelabelEnabled: false,
  iterationEnabled: false,
  targetAccuracy: undefined as number | undefined,
  maxRounds: undefined as number | undefined,
});

// 提交校验错误文案清单：仅在点击确认后展示，任何字段变化即清空避免过期提示。
const validationErrors = ref<string[]>([]);
const submitting = ref(false);
// 滚动容器引用：校验失败时把错误提示滚动到可视区顶部。
const scrollArea = ref<HTMLElement>();

/** 校验页面草稿；通过时同时产出创建接口输入，调用方无需再做非空断言。 */
function validateForm(): { errors: string[]; input?: CreateProjectInput } {
  const errors: string[] = [];
  const {
    projectName,
    sceneType,
    annotationTypeId,
    dateRange,
    description,
    datasetId,
    batchSize,
    labelTemplateId,
    qualitySchemeId,
    annotatorUserIds,
    qualityUserIds,
    prelabelEnabled,
    iterationEnabled,
    targetAccuracy,
    maxRounds,
  } = form;
  // 标签模版候选 id 为字符串（模板模块契约），创建接口需要数字；先转换再校验。
  const labelTemplateIdNum = Number(labelTemplateId);

  // 按模块顺序收集必填与规则错误，提示顺序与页面模块一致便于自上而下补全。
  if (!projectName.trim())
    errors.push(t("projectManagement.create.validation.projectName"));
  if (!sceneType)
    errors.push(t("projectManagement.create.validation.sceneType"));
  if (annotationTypeId === undefined)
    errors.push(t("projectManagement.create.validation.projectType"));
  // 日期格式为 YYYY-MM-DD，字符串比较即日期先后比较。
  if (!dateRange)
    errors.push(t("projectManagement.create.validation.dateRange"));
  else if (dateRange[0] > dateRange[1])
    errors.push(t("projectManagement.create.validation.dateRangeOrder"));
  if (datasetId === undefined)
    errors.push(t("projectManagement.create.validation.dataset"));
  if (batchSize === undefined || !Number.isInteger(batchSize) || batchSize < 1)
    errors.push(t("projectManagement.create.validation.batchSize"));
  if (!labelTemplateId || !Number.isSafeInteger(labelTemplateIdNum))
    errors.push(t("projectManagement.create.validation.labelTemplate"));
  if (qualitySchemeId === undefined)
    errors.push(t("projectManagement.create.validation.qualityPlan"));
  // 成员模块：标注员至少一人；层级 key 集合由模块在方案详情加载后初始化，逐层至少一人。
  if (!annotatorUserIds.length)
    errors.push(t("projectManagement.create.validation.annotators"));
  if (
    !Object.keys(qualityUserIds).length ||
    Object.values(qualityUserIds).some((ids) => !ids.length)
  )
    errors.push(t("projectManagement.create.validation.reviewers"));
  // 自迭代配置仅在开关开启时必填，范围与控件限定一致。
  if (
    iterationEnabled &&
    (targetAccuracy === undefined ||
      !Number.isInteger(targetAccuracy) ||
      targetAccuracy < 1 ||
      targetAccuracy > 100)
  )
    errors.push(t("projectManagement.create.validation.targetAccuracy"));
  if (
    iterationEnabled &&
    (maxRounds === undefined || !Number.isInteger(maxRounds) || maxRounds < 1)
  )
    errors.push(t("projectManagement.create.validation.maxRounds"));

  // 逐项提示已收集；此处集中收窄必填字段，供下方安全组装接口输入。
  if (
    !sceneType ||
    annotationTypeId === undefined ||
    !dateRange ||
    datasetId === undefined ||
    batchSize === undefined ||
    !Number.isInteger(batchSize) ||
    !labelTemplateId ||
    !Number.isSafeInteger(labelTemplateIdNum) ||
    qualitySchemeId === undefined
  ) {
    return { errors };
  }
  return {
    errors,
    input: {
      projectName,
      sceneCode: sceneType,
      annotationTypeId,
      dateRange,
      projectDesc: description,
      datasetId,
      batchSize,
      labelTemplateId: labelTemplateIdNum,
      qualitySchemeId,
      annotatorUserIds: [...annotatorUserIds],
      qualityUserIds: Object.fromEntries(
        Object.entries(qualityUserIds).map(([levelKey, ids]) => [
          levelKey,
          [...ids],
        ]),
      ),
      prelabelEnabled,
      iterationEnabled,
      targetAccuracy,
      maxRounds,
    },
  };
}

/** 取消返回项目列表；提交中禁用避免误触中断创建。 */
function handleCancel(): void {
  if (submitting.value) return;
  void router.push({ name: "project-management" });
}

/** 确认：先校验并滚动到错误提示，通过后创建项目，成功提示并返回列表。 */
async function handleConfirm(): Promise<void> {
  // 重复点击直接忽略，按钮 loading 仅作视觉反馈。
  if (submitting.value) return;
  const { errors, input } = validateForm();
  validationErrors.value = errors;
  if (!input) {
    // 校验失败不发起请求，滚动让顶部错误清单进入可视区。
    scrollArea.value?.scrollTo({ top: 0 });
    return;
  }
  submitting.value = true;
  try {
    await createProjectApi(input);
    message.success(t("projectManagement.feedback.createSuccess"));
    void router.push({ name: "project-management" });
  } catch (error) {
    // API 层已优先携带后端 message；此处兜底无 message 的异常。
    message.error(
      (error instanceof Error && error.message) ||
        t("projectManagement.feedback.createFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

// 任何字段变化都让上一轮校验提示过期，下次确认时重新校验。
watch(
  form,
  () => {
    validationErrors.value = [];
  },
  { deep: true },
);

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
  <div class="project-create-page secondary-form-page">
    <div ref="scrollArea" class="pcp-scroll">
      <!-- 提交校验失败时在模块区顶部汇总缺失项，随字段修改自动消失。 -->
      <a-alert
        v-if="validationErrors.length"
        class="pcp-validation"
        type="error"
        show-icon
        :message="t('projectManagement.create.invalidForm')"
      >
        <template #description>
          <ul class="pcp-validation-list">
            <li v-for="item in validationErrors" :key="item">{{ item }}</li>
          </ul>
        </template>
      </a-alert>
      <!-- 模块 1：基础配置（v0.8）；项目类型为接口单值，使用组件单选模式。 -->
      <section class="pcp-section secondary-form-body">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">1.</span
          >{{ t("projectManagement.create.sections.basic") }}
        </h2>
        <BasicConfigSection
          v-model:project-name="form.projectName"
          v-model:scene-code="form.sceneType"
          v-model:annotation-type-id="form.annotationTypeId"
          v-model:date-range="form.dateRange"
          v-model:description="form.description"
        />
      </section>
      <!-- 模块 2：数据来源（v0.8）。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">2.</span
          >{{ t("projectManagement.create.sections.dataSource") }}
        </h2>
        <DataSourceSection
          v-model:dataset-id="form.datasetId"
          v-model:batch-size="form.batchSize"
        />
      </section>
      <!-- 模块 3：标签模版（v0.8）。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">3.</span
          >{{ t("projectManagement.create.sections.labelTemplate") }}
        </h2>
        <LabelTemplateSection
          v-model:label-template-id="form.labelTemplateId"
        />
      </section>
      <!-- 模块 4：质检方案（v0.8）；选中方案 id 下发模块 5 渲染审核层级。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">4.</span
          >{{ t("projectManagement.create.sections.qualityPlan") }}
        </h2>
        <QualityPlanSection v-model:scheme-id="form.qualitySchemeId" />
      </section>
      <!-- 模块 5：团队成员（v0.8）；审核员层级随模块 4 选中方案动态渲染。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">5.</span
          >{{ t("projectManagement.create.sections.members") }}
        </h2>
        <TeamMemberSection
          v-model:annotator-user-ids="form.annotatorUserIds"
          v-model:quality-user-ids="form.qualityUserIds"
          :quality-plan-id="form.qualitySchemeId"
        />
      </section>
      <!-- 模块 6：模型服务（v0.8）；SALT 配置项仅在开关开启时必填。 -->
      <section class="pcp-section">
        <h2 class="pcp-title font-md m-b-24">
          <span class="pcp-index">6.</span
          >{{ t("projectManagement.create.sections.modelService") }}
        </h2>
        <ModelServiceSection
          v-model:prelabel-enabled="form.prelabelEnabled"
          v-model:iteration-enabled="form.iterationEnabled"
          v-model:target-accuracy="form.targetAccuracy"
          v-model:max-rounds="form.maxRounds"
        />
      </section>
    </div>
    <!-- 底部操作栏：确认触发统一校验与创建提交，失败提示保留在页内。 -->
    <footer class="pcp-actions secondary-form-footer">
      <a-button type="primary" :loading="submitting" @click="handleConfirm">{{
        t("projectManagement.create.confirm")
      }}</a-button>
      <a-button :disabled="submitting" @click="handleCancel">{{
        t("projectManagement.create.cancel")
      }}</a-button>
    </footer>
  </div>
</template>

<style scoped>
/* v0.8 新建页：灰色内容区上纵向堆叠白色模块卡片，底部固定操作栏。 */
.project-create-page {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-bg-layout);
}

.pcp-scroll {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0;
  min-height: 0;
  padding-bottom: 24px;
  overflow-y: auto;
  background: var(--dm-bg-container);
}

/* 模块卡片样式与新版项目详情页的总览卡片保持一致。 */
.pcp-section {
  box-sizing: border-box;
  flex: 0 0 auto;
  margin-right: 20px;
  margin-left: 20px;
  padding: 20px 4px;
  border-bottom: 1px solid #f0f0f0;
  background: var(--dm-bg-container);
}

.pcp-section:last-child {
  border-bottom: 0;
}

.pcp-title {
  color: var(--dm-text);
  font-weight: 600;
}

.pcp-index {
  margin-right: 4px;
}

/* 校验错误清单：置于滚动区顶部，与模块卡片同宽。 */
.pcp-validation {
  margin: 20px 20px 0;
}

.pcp-validation-list {
  margin: 0;
  padding-left: 18px;
}

.pcp-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid #f0f0f0;
  border-radius: 0 0 8px 8px;
  background: var(--dm-bg-container);
}

.project-create-page :deep(.ant-form-item) {
  width: 400px;
  max-width: 100%;
}

.project-create-page :deep(.ant-form-item-control-input-content > *) {
  width: 100%;
}

.project-create-page :deep(.ant-form-item-label > label) {
  color: #1f1f1f;
  font-weight: 600;
}

.project-create-page :deep(.ant-select-selector),
.project-create-page :deep(.ant-picker),
.project-create-page :deep(.ant-input-number),
.project-create-page :deep(.ant-input),
.project-create-page :deep(.ant-input-affix-wrapper) {
  min-height: 32px;
}
</style>
