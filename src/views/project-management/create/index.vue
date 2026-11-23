<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import type { FormInstance } from "ant-design-vue";
import type { Rule } from "ant-design-vue/es/form";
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

// 页面草稿：六个模块经 v-model 聚合的表单状态，确认时经 a-form 行内规则校验并组装参数；
// 编辑模式在详情加载成功后整体回填。
const form = reactive({
  projectName: "",
  businessSceneId: undefined as number | undefined,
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

// 行内校验表单实例：确认时整体校验并滚动到首个出错字段。
const formRef = ref<FormInstance>();
// 滚动容器引用：行内校验失败时手动计算首个出错字段的位置并平滑滚动定位。
const scrollArea = ref<HTMLElement>();

// 编辑详情加载状态：进入编辑模式即视为加载中（初始值按模式确定），避免空表单闪现；
// 失败时整页展示错误与重试，不渲染表单防止残缺数据被误提交。
const detailLoading = ref(isEdit.value);
const detailFailed = ref(false);
// 编辑初始审核员选择：先于草稿回填下发模块 5，供其方案详情首次加载成功后回填勾选。
const editInitialQualityUserIds = ref<Record<string, number[]>>({});

const submitting = ref(false);

/**
 * 页面行内校验规则：错误文案显示在对应字段下方（ant-design-vue 行内提示）。
 * 编辑模式仅校验可编辑字段（起止时间、标注员、各审核层级），其余字段禁用回显不参与校验。
 */
const rules = computed<Record<string, Rule[]>>(() => {
  // 起止时间：YYYY-MM-DD 字符串比较即日期先后比较，开始不得晚于截止。
  const editableRules: Record<string, Rule[]> = {
    dateRange: [
      {
        required: true,
        message: t("projectManagement.create.validation.dateRange"),
      },
      {
        validator: (_rule: Rule, value: [string, string] | undefined) =>
          !value || value[0] <= value[1]
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.dateRangeOrder"),
              ),
      },
    ],
    // 用单 validator 而非 required+min 组合：空数组会同时触发两个约束，导致同一文案显示两行。
    annotatorUserIds: [
      {
        validator: (_rule: Rule, value: number[]) =>
          value.length >= 1
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.annotators"),
              ),
      },
    ],
    qualityUserIds: [
      {
        validator: (_rule: Rule, value: Record<string, number[]>) =>
          Object.keys(value).length &&
          Object.values(value).every((ids) => ids.length)
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.reviewers"),
              ),
      },
    ],
  };
  if (isEdit.value) return editableRules;
  // 注意：字段 form-item 均带 required 标记，antd 会在规则缺少 required 时自动追加一条，
  // 与 validator 空值时的错误叠加成两行。因此必填统一由 required 规则承担（管非空），
  // validator 仅校验格式并在值为空时放行，保证任何情况只显示一行错误。
  return {
    ...editableRules,
    projectName: [
      {
        required: true,
        message: t("projectManagement.create.validation.projectName"),
      },
      {
        validator: (_rule: Rule, value: string) =>
          !value || value.trim()
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.projectName"),
              ),
      },
    ],
    businessSceneId: [
      {
        required: true,
        message: t("projectManagement.create.validation.sceneType"),
      },
    ],
    annotationTypeId: [
      {
        required: true,
        message: t("projectManagement.create.validation.projectType"),
      },
    ],
    datasetId: [
      {
        required: true,
        message: t("projectManagement.create.validation.dataset"),
      },
    ],
    batchSize: [
      {
        required: true,
        message: t("projectManagement.create.validation.batchSize"),
      },
      {
        validator: (_rule: Rule, value: number | undefined) =>
          value === undefined || (Number.isInteger(value) && value >= 1)
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.batchSize"),
              ),
      },
    ],
    // 标签模版候选 id 为字符串（模板模块契约），创建接口需要数字，此处校验可安全转换。
    labelTemplateId: [
      {
        required: true,
        message: t("projectManagement.create.validation.labelTemplate"),
      },
      {
        validator: (_rule: Rule, value: string | undefined) =>
          !value || Number.isSafeInteger(Number(value))
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.labelTemplate"),
              ),
      },
    ],
    qualitySchemeId: [
      {
        required: true,
        message: t("projectManagement.create.validation.qualityPlan"),
      },
    ],
    // SALT 配置仅在开关开启时渲染（关闭时表单项不存在、不参与校验），
    // required 承担非空，validator 仅校验范围且空值放行，避免双行错误。
    targetAccuracy: [
      {
        required: true,
        message: t("projectManagement.create.validation.targetAccuracy"),
      },
      {
        validator: (_rule: Rule, value: number | undefined) =>
          value === undefined ||
          (Number.isInteger(value) && value >= 1 && value <= 100)
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.targetAccuracy"),
              ),
      },
    ],
    maxRounds: [
      {
        required: true,
        message: t("projectManagement.create.validation.maxRounds"),
      },
      {
        validator: (_rule: Rule, value: number | undefined) =>
          value === undefined || (Number.isInteger(value) && value >= 1)
            ? Promise.resolve()
            : Promise.reject(
                t("projectManagement.create.validation.maxRounds"),
              ),
      },
    ],
  };
});

/**
 * 自定义控件字段的滚动定位选择器：antd 自带表单控件（输入框、下拉、数字输入、日期等）
 * 会自动把 form_item_<字段名> 的 id 注入控件根节点，可直接按 id 查找；自定义控件
 * （项目类型卡片选择器、成员树、审核员校验占位）不消费表单项 context、DOM 上没有该 id，
 * 改为按稳定的 DOM 特征定位（label 的 for 属性即 antd 的 fieldId；成员树两项用专属类名）。
 */
const FIELD_SCROLL_SELECTORS: Record<string, string> = {
  annotationTypeId: 'label[for="form_item_annotationTypeId"]',
  annotatorUserIds: ".ant-form-item.tms-field-item:not(.tms-field-item--ghost)",
  qualityUserIds: ".ant-form-item.tms-field-item--ghost",
};

/** 行内校验页面草稿；失败时平滑滚动到首个出错字段并返回 false，不发起请求。 */
async function validateDraft(): Promise<boolean> {
  try {
    await formRef.value?.validate();
    return true;
  } catch (error) {
    // antd 校验失败抛出 { values, errorFields, outOfDate }；字段按挂载顺序注册，
    // errorFields[0] 即页面最上方的出错字段。
    const errorFields = (
      error as { errorFields?: Array<{ name?: PropertyKey[] }> }
    )?.errorFields;
    const firstField = errorFields?.[0]?.name?.[0];
    if (typeof firstField === "string" || typeof firstField === "number") {
      // 不使用 antd scrollToField / 原生 scrollIntoView：两者在本页「overflow:hidden 外壳 +
      // overflow:auto 滚动区」的嵌套布局下对部分字段不产生滚动。按 antd 表单项 id 规则或
      // FIELD_SCROLL_SELECTORS 取到出错字段节点后，用节点与滚动容器的 getBoundingClientRect
      // 差值直接算出容器目标 scrollTop 并手动平滑滚动，对所有字段行为一致。
      const customSelector = FIELD_SCROLL_SELECTORS[firstField];
      const fieldNode = customSelector
        ? document.querySelector(customSelector)?.closest(".ant-form-item")
        : document.getElementById(`form_item_${firstField}`);
      const container = scrollArea.value;
      if (fieldNode && container) {
        // 节点相对容器可视区顶部的偏移 + 容器已滚动距离 = 节点在内容流中的位置；
        // 再上移约 1/3 容器高度，让出错字段偏上展示、行内错误提示完整可见。
        const targetTop =
          fieldNode.getBoundingClientRect().top -
          container.getBoundingClientRect().top +
          container.scrollTop -
          container.clientHeight / 3;
        container.scrollTo({ top: Math.max(targetTop, 0), behavior: "smooth" });
      }
    }
    return false;
  }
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
      businessSceneId: draft.businessSceneId,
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

/**
 * 组装创建接口输入：行内校验通过后调用；此处保留字段收窄，防御性兜底异常数据。
 * 标签模版候选 id 为字符串（模板模块契约），创建接口需要数字，提交前转换。
 */
function buildCreateInput(): CreateProjectInput | undefined {
  const {
    projectName,
    businessSceneId,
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
  const labelTemplateIdNum = Number(labelTemplateId);
  // 校验通过后字段必然合法；此处收窄仅作 TS 类型保障，失败视为异常直接中止提交。
  if (
    !businessSceneId ||
    annotationTypeId === undefined ||
    !dateRange ||
    datasetId === undefined ||
    batchSize === undefined ||
    !Number.isInteger(batchSize) ||
    !labelTemplateId ||
    !Number.isSafeInteger(labelTemplateIdNum) ||
    qualitySchemeId === undefined
  ) {
    return undefined;
  }
  return {
    projectName,
    businessSceneId,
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
  };
}

/** 组装编辑接口输入：五个参数全部必填，未改动字段沿用草稿中的详情原值。 */
function buildEditInput(): UpdateProjectInput | undefined {
  const { dateRange, description, annotatorUserIds, qualityUserIds } = form;
  if (!dateRange) return undefined;
  return {
    dateRange,
    projectDesc: description,
    annotatorUserIds: [...annotatorUserIds],
    qualityUserIds: Object.fromEntries(
      Object.entries(qualityUserIds).map(([levelKey, ids]) => [
        levelKey,
        [...ids],
      ]),
    ),
  };
}

/** 确认：按模式分派创建或编辑提交流程。 */
async function handleConfirm(): Promise<void> {
  // 重复点击直接忽略，按钮 loading 仅作视觉反馈。
  if (submitting.value) return;
  await (isEdit.value ? submitEdit() : submitCreate());
}

/** 创建模式提交流程：行内校验通过后创建项目，成功提示并返回列表。 */
async function submitCreate(): Promise<void> {
  if (!(await validateDraft())) return;
  const input = buildCreateInput();
  // 行内校验已保证字段合法；组装失败属异常防御，直接中止避免提交残缺数据。
  if (!input) return;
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

/** 编辑模式提交流程：仅校验并提交可编辑字段，成功提示并返回列表。 */
async function submitEdit(): Promise<void> {
  const projectCode = editingProjectCode.value;
  if (!projectCode) return;
  if (!(await validateDraft())) return;
  const input = buildEditInput();
  if (!input) return;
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
      <!-- 六模块统一包裹在页面级 a-form 内：行内校验规则按字段 name 关联，错误显示在字段下方。 -->
      <a-form
        v-else
        ref="formRef"
        class="pcp-form"
        layout="vertical"
        :model="form"
        :rules="rules"
      >
        <!-- 模块 1：基础配置（v0.8）；项目类型为接口单值，使用组件单选模式；
             编辑模式仅起止时间与描述可编辑。 -->
        <section class="pcp-section secondary-form-body">
          <h2 class="pcp-title font-md m-b-24">
            <span class="pcp-index">1.</span
            >{{ t("projectManagement.create.sections.basic") }}
          </h2>
          <BasicConfigSection
            v-model:project-name="form.projectName"
            v-model:business-scene-id="form.businessSceneId"
            v-model:annotation-type-id="form.annotationTypeId"
            v-model:date-range="form.dateRange"
            v-model:description="form.description"
            :mode="isEdit ? 'edit' : 'create'"
          />
        </section>
        <!-- 模块 2：数据来源（v0.8）；候选按所选项目类型的输入格式过滤，编辑模式整体禁用回显。 -->
        <section class="pcp-section">
          <h2 class="pcp-title font-md m-b-24">
            <span class="pcp-index">2.</span
            >{{ t("projectManagement.create.sections.dataSource") }}
          </h2>
          <DataSourceSection
            v-model:dataset-id="form.datasetId"
            v-model:batch-size="form.batchSize"
            :annotation-type-id="form.annotationTypeId"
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
            :annotation-type-id="form.annotationTypeId"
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
      </a-form>
    </div>
    <!-- 底部操作栏：确认触发统一校验与创建提交，失败提示保留在页内。 -->
    <footer class="pcp-actions secondary-form-footer">
      <a-button
        type="primary"
        size="large"
        :loading="submitting"
        @click="handleConfirm"
        >{{ t("projectManagement.create.confirm") }}</a-button
      >
      <a-button size="large" :disabled="submitting" @click="handleCancel">{{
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

/* 页面级校验表单：纵向布局与各模块原 a-form 一致，消除 form 元素默认边距。 */
.pcp-form {
  display: flex;
  flex-direction: column;
  margin: 0;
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

/* 团队成员模块的标注员校验项承载成员卡片，铺满所在网格列，与审核员卡片对齐。 */
.project-create-page :deep(.ant-form-item.tms-field-item) {
  width: 100%;
}

.project-create-page :deep(.ant-form-item-control-input-content > *) {
  width: 100%;
}

.project-create-page :deep(.ant-form-item-label > label) {
  color: #1f1f1f;
  font-weight: 600;
}

/* 单行控件固定 32px；textarea 沿用公共样式的 32px 最小高度，不在这里重复设置。 */
.project-create-page :deep(.ant-select-selector),
.project-create-page :deep(.ant-picker),
.project-create-page :deep(.ant-input-number),
.project-create-page :deep(.ant-input:not(textarea)),
.project-create-page :deep(.ant-input-affix-wrapper) {
  min-height: 32px;
}
</style>
