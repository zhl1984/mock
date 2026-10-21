<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import {
  createProjectApi,
  getProjectEditDraftApi,
  updateProjectApi,
} from "@/api/project";
import type { CreateProjectInput, UpdateProjectInput } from "@/api/project";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import BasicConfigSection from "./components/BasicConfigSection.vue";
import DataSourceSection from "./components/DataSourceSection.vue";
import LabelTemplateSection from "./components/LabelTemplateSection.vue";
import ModelServiceSection from "./components/ModelServiceSection.vue";
import QualityPlanSection from "./components/QualityPlanSection.vue";
import TeamMemberSection from "./components/TeamMemberSection.vue";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const setLayoutPath = inject(MAIN_LAYOUT_BREADCRUMB);

// 编辑模式：列表「编辑」入口在 query 携带项目编码；无编码即创建模式。
const editingProjectCode = computed(() => {
  const code = route.query.projectCode;
  return typeof code === "string" && code ? code : undefined;
});
const isEdit = computed(() => editingProjectCode.value !== undefined);

// 页面草稿：六个模块经 v-model 聚合的表单状态，确认时统一校验并组装创建参数；
// 编辑模式在详情加载成功后整体回填。
const form = reactive({
  projectName: "",
  sceneType: undefined as string | undefined,
  annotationTypeId: undefined as number | undefined,
  dateRange: undefined as [string, string] | undefined,
  description: "",
  datasetId: undefined as number | undefined,
  batchSize: undefined as number | undefined,
  labelTemplateId: undefined as string | undefined,
  qualitySchemeId: undefined as number | undefined,
  annotatorUserIds: [] as number[],
  qualityUserIds: {} as Record<string, number[]>,
  prelabelEnabled: false,
  iterationEnabled: false,
  targetAccuracy: undefined as number | undefined,
  maxRounds: undefined as number | undefined,
});

// 编辑详情加载状态：进入编辑模式即视为加载中（初始值按模式确定），避免空表单闪现；
// 失败时整页展示错误与重试，不渲染表单防止残缺数据被误提交。
const detailLoading = ref(isEdit.value);
const detailFailed = ref(false);
// 编辑初始审核员选择：先于草稿回填下发模块 5，供其方案详情首次加载成功后回填勾选。
const editInitialQualityUserIds = ref<Record<string, number[]>>({});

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

/** 加载编辑详情并回填页面草稿；失败时整页展示错误与重试，不渲染表单。 */
async function loadProjectForEdit(): Promise<void> {
  const projectCode = editingProjectCode.value;
  if (!projectCode) return;
  detailLoading.value = true;
  detailFailed.value = false;
  try {
    const draft = await getProjectEditDraftApi(projectCode);
    // 先下发审核员初始选择再回填方案 id：模块 5 在方案详情首次加载成功时读取该初始值。
    editInitialQualityUserIds.value = draft.qualityUserIds;
    Object.assign(form, {
      projectName: draft.projectName,
      sceneType: draft.sceneCode,
      annotationTypeId: draft.annotationTypeId,
      dateRange: draft.dateRange,
      description: draft.projectDesc,
      datasetId: draft.datasetId,
      batchSize: draft.batchSize,
      labelTemplateId: draft.labelTemplateId,
      qualitySchemeId: draft.qualitySchemeId,
      annotatorUserIds: draft.annotatorUserIds,
      qualityUserIds: draft.qualityUserIds,
      prelabelEnabled: draft.prelabelEnabled,
      iterationEnabled: draft.iterationEnabled,
      targetAccuracy: draft.targetAccuracy,
      maxRounds: draft.maxRounds,
    });
  } catch {
    // 详情加载失败保留错误态与重试入口；表单不渲染，避免残缺数据被误提交。
    detailFailed.value = true;
  } finally {
    detailLoading.value = false;
  }
}

/** 编辑模式校验：仅校验可编辑字段（起止时间顺序、标注员、每层审核员），产出编辑接口输入。 */
function validateEditForm(): { errors: string[]; input?: UpdateProjectInput } {
  const errors: string[] = [];
  const { dateRange, description, annotatorUserIds, qualityUserIds } = form;
  // 日期格式为 YYYY-MM-DD，字符串比较即日期先后比较。
  if (!dateRange) {
    errors.push(t("projectManagement.create.validation.dateRange"));
  } else if (dateRange[0] > dateRange[1]) {
    errors.push(t("projectManagement.create.validation.dateRangeOrder"));
  }
  // 团队成员规则与创建流程一致：标注员至少一人，每个审核层级至少一人。
  if (!annotatorUserIds.length)
    errors.push(t("projectManagement.create.validation.annotators"));
  if (
    !Object.keys(qualityUserIds).length ||
    Object.values(qualityUserIds).some((ids) => !ids.length)
  ) {
    errors.push(t("projectManagement.create.validation.reviewers"));
  }
  if (!dateRange) return { errors };
  // 五个参数全部必填：未改动字段沿用草稿中的详情原值。
  return {
    errors,
    input: {
      dateRange,
      projectDesc: description,
      annotatorUserIds: [...annotatorUserIds],
      qualityUserIds: Object.fromEntries(
        Object.entries(qualityUserIds).map(([levelKey, ids]) => [
          levelKey,
          [...ids],
        ]),
      ),
    },
  };
}

/** 确认：按模式分派创建或编辑提交流程；校验失败统一滚动到顶部错误清单。 */
async function handleConfirm(): Promise<void> {
  // 重复点击直接忽略，按钮 loading 仅作视觉反馈。
  if (submitting.value) return;
  await (isEdit.value ? submitEdit() : submitCreate());
}

/** 创建模式提交流程：全量校验后创建项目，成功提示并返回列表。 */
async function submitCreate(): Promise<void> {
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

/** 编辑模式提交流程：仅提交可编辑字段，成功提示并返回列表。 */
async function submitEdit(): Promise<void> {
  const projectCode = editingProjectCode.value;
  if (!projectCode) return;
  const { errors, input } = validateEditForm();
  validationErrors.value = errors;
  if (!input) {
    scrollArea.value?.scrollTo({ top: 0 });
    return;
  }
  submitting.value = true;
  try {
    await updateProjectApi(projectCode, input);
    message.success(t("projectManagement.feedback.updateSuccess"));
    void router.push({ name: "project-management" });
  } catch (error) {
    // API 层已优先携带后端 message；此处兜底无 message 的异常。
    message.error(
      (error instanceof Error && error.message) ||
        t("projectManagement.feedback.updateFailed"),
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

/** 直达路由和从列表进入都生成一致面包屑，不依赖历史缓存；编辑模式面包屑为「编辑项目」。 */
onMounted(() => {
  setLayoutPath?.(() => [
    {
      path: "/project-management",
      title: t("navigation.menus.projectManagement"),
    },
    {
      path: "/project-management/create",
      title: isEdit.value
        ? t("projectManagement.create.editTitle")
        : t("projectManagement.create.title"),
    },
  ]);
  // 编辑模式进入即加载详情回填；创建模式无需请求。
  if (isEdit.value) void loadProjectForEdit();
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
      <!-- 编辑详情加载中：整页占位，避免空表单闪现（创建模式 detailLoading 恒为 false）。 -->
      <div v-if="detailLoading" class="pcp-detail-state">
        <a-spin />
      </div>
      <!-- 编辑详情加载失败：展示错误与重试，不渲染表单防止残缺数据被误提交。 -->
      <a-alert
        v-else-if="detailFailed"
        class="pcp-detail-failed"
        type="error"
        show-icon
        :message="t('projectManagement.create.editLoadFailed')"
      >
        <template #action>
          <a-button size="small" @click="loadProjectForEdit">{{
            t("projectManagement.create.retry")
          }}</a-button>
        </template>
      </a-alert>
      <template v-else>
        <!-- 模块 1：基础配置（v0.8）；项目类型为接口单值，使用组件单选模式；
             编辑模式仅起止时间与描述可编辑。 -->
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
            :mode="isEdit ? 'edit' : 'create'"
          />
        </section>
        <!-- 模块 2：数据来源（v0.8）；编辑模式整体禁用回显。 -->
        <section class="pcp-section">
          <h2 class="pcp-title font-md m-b-24">
            <span class="pcp-index">2.</span
            >{{ t("projectManagement.create.sections.dataSource") }}
          </h2>
          <DataSourceSection
            v-model:dataset-id="form.datasetId"
            v-model:batch-size="form.batchSize"
            :disabled="isEdit"
          />
        </section>
        <!-- 模块 3：标签模版（v0.8）；编辑模式整体禁用回显。 -->
        <section class="pcp-section">
          <h2 class="pcp-title font-md m-b-24">
            <span class="pcp-index">3.</span
            >{{ t("projectManagement.create.sections.labelTemplate") }}
          </h2>
          <LabelTemplateSection
            v-model:label-template-id="form.labelTemplateId"
            :disabled="isEdit"
          />
        </section>
        <!-- 模块 4：质检方案（v0.8）；选中方案 id 下发模块 5 渲染审核层级，编辑模式禁用回显。 -->
        <section class="pcp-section">
          <h2 class="pcp-title font-md m-b-24">
            <span class="pcp-index">4.</span
            >{{ t("projectManagement.create.sections.qualityPlan") }}
          </h2>
          <QualityPlanSection
            v-model:scheme-id="form.qualitySchemeId"
            :disabled="isEdit"
          />
        </section>
        <!-- 模块 5：团队成员（v0.8）；审核员层级随模块 4 选中方案动态渲染，编辑模式可调整成员。 -->
        <section class="pcp-section">
          <h2 class="pcp-title font-md m-b-24">
            <span class="pcp-index">5.</span
            >{{ t("projectManagement.create.sections.members") }}
          </h2>
          <TeamMemberSection
            v-model:annotator-user-ids="form.annotatorUserIds"
            v-model:quality-user-ids="form.qualityUserIds"
            :quality-plan-id="form.qualitySchemeId"
            :initial-quality-user-ids="editInitialQualityUserIds"
          />
        </section>
        <!-- 模块 6：模型服务（v0.8）；SALT 配置项仅在开关开启时必填，编辑模式整体禁用回显。 -->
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
            :disabled="isEdit"
          />
        </section>
      </template>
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

/* 编辑详情加载占位：模块区高度内居中。 */
.pcp-detail-state {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
}

/* 编辑详情加载失败提示：置于滚动区顶部，与模块卡片同宽。 */
.pcp-detail-failed {
  margin: 20px 20px 0;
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
