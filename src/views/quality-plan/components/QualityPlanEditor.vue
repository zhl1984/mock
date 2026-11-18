<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { DeleteOutlined } from "@ant-design/icons-vue";
import { Modal } from "ant-design-vue";
import type { FormInstance, RuleObject } from "ant-design-vue";

import {
  QUALITY_ASSIGNMENT_MODE_OPTIONS,
  QUALITY_EXECUTION_MODE_OPTIONS,
  QUALITY_PLAN_SCOPE_OPTIONS,
  type QualityPlan,
  type QualityPlanInput,
  type QualityPlanLevel,
} from "@/api/quality-plan";
import utils from "@/utils";

export type QualityPlanEditorMode = "create" | "view" | "edit";

const props = withDefaults(
  defineProps<{
    detailLoading?: boolean;
    mode: QualityPlanEditorMode;
    plan?: QualityPlan | null;
    submitting?: boolean;
  }>(),
  { detailLoading: false, plan: null, submitting: false },
);
const emit = defineEmits<{
  cancel: [];
  submit: [value: QualityPlanInput];
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
let draftLevelSequence = 0;
const formModel = ref<QualityPlanInput>(createDefaultFormModel());
const isReadonly = computed(() => props.mode === "view");
const isCreate = computed(() => props.mode === "create");
const submitText = computed(() =>
  props.mode === "edit"
    ? t("qualityPlan.actions.save")
    : t("qualityPlan.actions.createSubmit"),
);

/** 创建表单层级，并使用独立草稿键避免增删时复用错误的表单节点。 */
function createDefaultLevel(
  name = props.mode === "create"
    ? t("qualityPlan.level.createDefaultName")
    : t("qualityPlan.level.defaultName"),
): QualityPlanLevel {
  draftLevelSequence += 1;
  return {
    draftKey: `quality-plan-draft-level-${Date.now()}-${draftLevelSequence}`,
    name,
    levelOrder: 1,
    scope: "full",
    sampleRate: 100,
    executionMode: "single",
    assignmentMode: "automatic",
    dataFlow: "selfReview",
  };
}

/** 创建新建模式的最小表单副本。 */
function createDefaultFormModel(): QualityPlanInput {
  return { name: "", description: "", levels: [createDefaultLevel()] };
}

/** 根据模式和详情重置表单，隔离编辑状态与接口返回对象。 */
function resetFormModel(): void {
  const nextModel = props.plan
    ? utils.cloneDeep<QualityPlanInput>(props.plan)
    : createDefaultFormModel();
  // v0.8 当前仅支持原人复审，缺失值按接口唯一合法枚举回显。
  nextModel.levels.forEach((level) => {
    level.dataFlow ??= "selfReview";
  });
  formModel.value = nextModel;
  formRef.value?.clearValidate();
}

/** 仅按比例抽检时校验 1 至 100 的整数比例。 */
function getSampleRateRules(level: QualityPlanLevel): RuleObject[] {
  if (level.scope !== "sample") return [];
  return [
    {
      required: true,
      validator: (_rule, value) => {
        if (
          typeof value !== "number" ||
          !Number.isInteger(value) ||
          value < 1 ||
          value > 100
        ) {
          return Promise.reject(t("qualityPlan.validation.sampleRate"));
        }
        return Promise.resolve();
      },
    },
  ];
}

/** 兼容旧层级表单的检查范围联动，旧结构保留到设计验收完成后清理。 */
function handleScopeChange(index: number, value: unknown): void {
  const level = formModel.value.levels[index];
  if (!level || (value !== "full" && value !== "sample")) return;
  level.scope = value;
  level.sampleRate = value === "full" ? 100 : undefined;
}

/** 在末尾追加默认层级并重排连续层级序号。 */
function handleAddLevel(): void {
  if (isReadonly.value) return;
  const nextLevel = formModel.value.levels.length + 1;
  const nextName = t("qualityPlan.level.reviewName", { level: nextLevel });
  formModel.value.levels.push(createDefaultLevel(nextName));
  formModel.value.levels.forEach((level, index) => {
    level.levelOrder = index + 1;
  });
}

/** 工作流设计只展示抽样比例，通过比例同步既有接口需要的检查范围。 */
function handleSampleRateChange(index: number, value: number | null): void {
  const level = formModel.value.levels[index];
  if (!level) return;
  level.sampleRate = value ?? undefined;
  level.scope = value === 100 ? "full" : "sample";
}

/** 二次确认后删除层级，并保证方案至少保留一级。 */
function handleRemoveLevel(index: number): void {
  if (isReadonly.value || formModel.value.levels.length <= 1) return;
  Modal.confirm({
    class: "app-delete-confirm",
    okButtonProps: { danger: true },
    okType: "primary",
    title: t("qualityPlan.confirm.removeLevelTitle"),
    content: t("qualityPlan.confirm.removeLevelContent", { level: index + 1 }),
    okText: t("common.confirmAction"),
    cancelText: t("common.cancel"),
    onOk: () => {
      formModel.value.levels.splice(index, 1);
      formModel.value.levels.forEach((level, levelIndex) => {
        level.levelOrder = levelIndex + 1;
      });
    },
  });
}

/** 非提交状态下通知容器取消当前操作。 */
function handleCancel(): void {
  if (!props.submitting) emit("cancel");
}

/** 校验表单后提交深拷贝，防止父级请求期间污染输入状态。 */
async function handleSubmit(): Promise<void> {
  if (isReadonly.value || props.submitting) return;
  try {
    await formRef.value?.validateFields();
  } catch {
    return;
  }
  emit("submit", utils.cloneDeep(formModel.value));
}

watch(
  () => [props.mode, props.plan] as const,
  () => resetFormModel(),
  { deep: true, immediate: true },
);
</script>

<template>
  <section class="quality-plan-editor secondary-form-page">
    <div class="qpe-scroll secondary-form-body">
      <a-spin :spinning="detailLoading">
        <a-form
          v-if="!detailLoading"
          ref="formRef"
          :model="formModel"
          layout="vertical"
          :disabled="isReadonly"
          :scroll-to-first-error="true"
          size="middle"
        >
          <a-row class="qpe-basic-fields" :gutter="16">
            <a-col :span="24">
              <a-form-item
                :label="$t('qualityPlan.form.name')"
                name="name"
                :rules="[
                  {
                    required: true,
                    whitespace: true,
                    message: $t('qualityPlan.validation.name'),
                  },
                ]"
              >
                <a-input
                  v-model:value="formModel.name"
                  :maxlength="50"
                  :placeholder="$t('qualityPlan.form.namePlaceholder')"
                />
              </a-form-item>
            </a-col>
          </a-row>

          <div class="qpe-workflow-label">
            {{ $t("qualityPlan.form.qualityConfig") }}
          </div>
          <div class="qpe-workflow">
            <div class="qpe-workflow-header">
              <span>{{ $t("qualityPlan.form.nodeName") }}</span>
              <span>{{ $t("qualityPlan.form.sampleRate") }}</span>
              <span>{{ $t("qualityPlan.form.dataFlow") }}</span>
              <span>{{ $t("qualityPlan.form.actions") }}</span>
            </div>
            <div
              v-for="(level, index) in formModel.levels"
              :key="level.draftKey"
              class="qpe-workflow-row"
            >
              <a-form-item
                :name="['levels', index, 'name']"
                :rules="[
                  {
                    required: true,
                    whitespace: true,
                    message: $t('qualityPlan.validation.levelName'),
                  },
                ]"
              >
                <a-input
                  v-model:value="level.name"
                  :maxlength="50"
                  allow-clear
                  :placeholder="$t('qualityPlan.form.levelNamePlaceholder')"
                />
              </a-form-item>
              <a-form-item
                :name="['levels', index, 'sampleRate']"
                :rules="getSampleRateRules(level)"
              >
                <a-input-number
                  :value="level.sampleRate"
                  class="w-full"
                  :min="1"
                  :max="100"
                  :precision="0"
                  @change="handleSampleRateChange(index, $event)"
                >
                  <template #addonAfter>%</template>
                </a-input-number>
              </a-form-item>
              <a-form-item>
                <a-radio-group v-model:value="level.dataFlow">
                  <a-radio value="teamReview" disabled>{{
                    $t("qualityPlan.dataFlow.teamReview")
                  }}</a-radio>
                  <a-radio value="selfReview">{{
                    $t("qualityPlan.dataFlow.selfReview")
                  }}</a-radio>
                </a-radio-group>
              </a-form-item>
              <a-tooltip
                v-if="!isReadonly"
                :title="$t('qualityPlan.actions.removeLevel')"
              >
                <a-button
                  type="text"
                  danger
                  :disabled="formModel.levels.length <= 1"
                  :aria-label="$t('qualityPlan.actions.removeLevel')"
                  @click="handleRemoveLevel(index)"
                >
                  <template #icon><DeleteOutlined /></template>
                </a-button>
              </a-tooltip>
            </div>
            <button
              v-if="!isReadonly"
              class="qpe-add-node"
              type="button"
              @click="handleAddLevel"
            >
              <span aria-hidden="true">＋</span>
              {{ $t("qualityPlan.actions.addWorkflowNode") }}
            </button>
          </div>

          <a-form-item
            :label="$t('qualityPlan.form.createDescription')"
            name="description"
            class="qpe-description-field"
          >
            <a-textarea
              v-model:value="formModel.description"
              :maxlength="200"
              :rows="1"
              :placeholder="$t('qualityPlan.form.descriptionPlaceholder')"
            />
          </a-form-item>

          <template v-if="false">
            <div class="qpe-heading flex-between gap-12 m-b-12">
              <div>
                <div class="qpe-section-title">
                  {{ $t("qualityPlan.form.levelsTitle") }}
                </div>
                <div class="qpe-section-description m-t-4">
                  {{ $t("qualityPlan.form.levelsDescription") }}
                </div>
              </div>
              <a-button v-if="!isReadonly" @click="handleAddLevel">{{
                $t("qualityPlan.actions.addLevel")
              }}</a-button>
            </div>

            <a-card
              v-for="(level, index) in formModel.levels"
              :key="level.draftKey"
              size="small"
              class="qpe-level-card m-b-12"
            >
              <template #title>{{
                $t("qualityPlan.level.title", { level: index + 1 })
              }}</template>
              <template #extra>
                <a-tooltip
                  v-if="!isReadonly"
                  :title="$t('qualityPlan.actions.removeLevel')"
                >
                  <a-button
                    type="text"
                    danger
                    :disabled="formModel.levels.length <= 1"
                    :aria-label="$t('qualityPlan.actions.removeLevel')"
                    @click="handleRemoveLevel(index)"
                  >
                    <template #icon><DeleteOutlined /></template>
                  </a-button>
                </a-tooltip>
              </template>

              <a-row :gutter="16">
                <a-col :xs="24" :md="8">
                  <a-form-item
                    :label="$t('qualityPlan.form.levelName')"
                    :name="['levels', index, 'name']"
                    :rules="[
                      {
                        required: true,
                        whitespace: true,
                        message: $t('qualityPlan.validation.levelName'),
                      },
                    ]"
                  >
                    <a-input
                      v-model:value="level.name"
                      :maxlength="50"
                      :placeholder="$t('qualityPlan.form.levelNamePlaceholder')"
                    />
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="8">
                  <a-form-item
                    :label="$t('qualityPlan.form.scope')"
                    :name="['levels', index, 'scope']"
                  >
                    <a-select
                      v-model:value="level.scope"
                      @change="handleScopeChange(index, $event)"
                    >
                      <a-select-option
                        v-for="option in QUALITY_PLAN_SCOPE_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                        >{{ $t(option.labelKey) }}</a-select-option
                      >
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="8">
                  <a-form-item
                    :label="$t('qualityPlan.form.sampleRate')"
                    :name="['levels', index, 'sampleRate']"
                    :rules="getSampleRateRules(level)"
                  >
                    <a-input-number
                      v-model:value="level.sampleRate"
                      class="w-full"
                      :min="1"
                      :max="100"
                      :precision="0"
                      :disabled="isReadonly || level.scope === 'full'"
                    >
                      <template #addonAfter>%</template>
                    </a-input-number>
                  </a-form-item>
                </a-col>
              </a-row>

              <a-row :gutter="16">
                <a-col :xs="24" :md="8">
                  <a-form-item
                    :label="$t('qualityPlan.form.executionMode')"
                    :name="['levels', index, 'executionMode']"
                  >
                    <a-select v-model:value="level.executionMode" disabled>
                      <a-select-option
                        v-for="option in QUALITY_EXECUTION_MODE_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                        >{{ $t(option.labelKey) }}</a-select-option
                      >
                    </a-select>
                  </a-form-item>
                </a-col>
                <a-col :xs="24" :md="8">
                  <a-form-item
                    :label="$t('qualityPlan.form.assignmentMode')"
                    :name="['levels', index, 'assignmentMode']"
                  >
                    <a-select v-model:value="level.assignmentMode" disabled>
                      <a-select-option
                        v-for="option in QUALITY_ASSIGNMENT_MODE_OPTIONS"
                        :key="option.value"
                        :value="option.value"
                        >{{ $t(option.labelKey) }}</a-select-option
                      >
                    </a-select>
                  </a-form-item>
                </a-col>
              </a-row>
            </a-card>
          </template>
        </a-form>
      </a-spin>
    </div>

    <footer class="qpe-footer secondary-form-footer">
      <a-button
        v-if="!isReadonly"
        type="primary"
        size="large"
        :loading="submitting"
        :disabled="detailLoading"
        @click="handleSubmit"
      >
        {{ isCreate ? $t("qualityPlan.actions.confirm") : submitText }}
      </a-button>
      <a-button
        v-if="!isReadonly"
        size="large"
        :disabled="submitting"
        @click="handleCancel"
        >{{ $t("qualityPlan.actions.cancel") }}</a-button
      >
      <a-button
        v-if="isReadonly"
        type="primary"
        size="large"
        :loading="submitting"
        :disabled="detailLoading"
        @click="isReadonly ? handleCancel() : handleSubmit()"
      >
        {{ isReadonly ? $t("qualityPlan.actions.close") : submitText }}
      </a-button>
    </footer>
  </section>
</template>

<style scoped lang="less">
.quality-plan-editor {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--dm-bg-container);
}
.qpe-scroll {
  flex: 1;
  min-height: 0;
  padding: 20px 24px;
  overflow-y: auto;
}
.qpe-basic-fields {
  width: min(100%, 400px);
}
.qpe-workflow {
  width: min(100%, 816px);
  margin-top: 4px;
  overflow: hidden;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
}
.qpe-workflow-label {
  margin: 4px 0 8px;
  color: #1f1f1f;
  font-weight: 600;
}
.qpe-description-field {
  width: 400px;
  max-width: 100%;
  margin-top: 24px;
}
.qpe-workflow-header,
.qpe-workflow-row {
  display: grid;
  grid-template-columns:
    minmax(160px, 1.35fr) minmax(130px, 0.8fr) minmax(260px, 1.5fr)
    64px;
  column-gap: 16px;
  align-items: center;
  padding: 12px 16px;
}
.qpe-workflow-header {
  color: var(--dm-text-2);
  background: var(--dm-bg-layout);
  border-bottom: 1px solid var(--dm-border-2);
  font-weight: 500;
}
.qpe-workflow-row :deep(.ant-form-item) {
  margin-bottom: 0;
}
.qpe-add-node {
  width: 100%;
  padding: 12px 16px;
  color: var(--dm-primary);
  cursor: pointer;
  border: 0;
  border-top: 1px dashed var(--dm-border);
  background: transparent;
}
.qpe-add-node:hover {
  background: var(--dm-bg-layout);
}
.qpe-description,
.qpe-section-description {
  color: var(--dm-text-3);
  line-height: 1.5;
}
.qpe-heading {
  align-items: flex-start;
}
.qpe-section-title {
  color: var(--dm-text);
  font-size: 0.16rem;
  font-weight: 600;
}
.qpe-level-card :deep(.ant-card-head-title) {
  color: var(--dm-text);
}
.qpe-footer {
  display: flex;
  flex: none;
  justify-content: flex-start;
  gap: 8px;
  padding: 16px 24px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}
@media (width <= 48rem) {
  .qpe-heading {
    align-items: stretch;
    flex-direction: column;
  }
  .qpe-heading :deep(.ant-btn) {
    width: 100%;
  }
  .qpe-workflow {
    overflow-x: auto;
  }
  .qpe-workflow-header,
  .qpe-workflow-row {
    min-width: 760px;
  }
}
</style>
