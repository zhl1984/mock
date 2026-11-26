<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { Modal } from "ant-design-vue";
import { Modal as ModalView } from "ant-design-vue/es";
import type { FormInstance } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons-vue";

import {
  QUALITY_PLAN_SCOPE_OPTIONS,
  QUALITY_EXECUTION_MODE_OPTIONS,
  QUALITY_ASSIGNMENT_MODE_OPTIONS,
  type QualityPlan,
  type QualityPlanInput,
  type QualityPlanLevel,
} from "@/api/quality-plan";
import utils from "@/utils";
import FormPageFrame from "@/components/Form/FormPageFrame.vue";

type QualityPlanModalMode = "create" | "view" | "edit";

type Props = {
  open: boolean;
  page?: boolean;
  mode: QualityPlanModalMode;
  plan: QualityPlan | null;
  detailLoading: boolean;
  submitting: boolean;
};

const props = defineProps<Props>();

const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: QualityPlanInput): void;
}>();

const { t } = useI18n();
const formRef = ref<FormInstance>();
let draftLevelSequence = 0;

const isReadonly = computed(() => props.mode === "view");
const isWorkflowPage = computed(() => props.page === true);
const formModel = ref<QualityPlanInput>(createDefaultFormModel());
// 页面模式仍用于控制只读状态和底部操作，不再渲染重复标题头。
const pageMode = computed(() =>
  props.mode === "view" ? "read" : props.mode === "edit" ? "update" : "create",
);
const modalTitle = computed(() => {
  if (props.mode === "view") {
    return t("qualityPlan.modal.viewTitle");
  }

  return props.mode === "edit"
    ? t("qualityPlan.modal.editTitle")
    : t("qualityPlan.modal.createTitle");
});
const submitText = computed(() =>
  props.mode === "edit"
    ? t("qualityPlan.actions.save")
    : t("qualityPlan.actions.createSubmit"),
);
// 弹窗标题和底部操作保持可见，仅让超出视口的正文区域滚动。
const modalBodyStyle = {
  maxHeight: "calc(90vh - 220px)",
  overflowX: "hidden",
  overflowY: "auto",
} as const;

/** 创建表单默认层级；首级使用初检，追加层级使用当前顺序名称。 */
function createDefaultLevel(
  name = t("qualityPlan.level.defaultName"),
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
  };
}

/** 创建二级页工作流节点，首个及追加节点统一默认原人复审。 */
function createWorkflowNode(name: string): QualityPlanLevel {
  const node = createDefaultLevel(name);

  return {
    ...node,
    scope: "sample",
    assignmentMode: "original",
  };
}

/** 创建新建模式的最小表单副本，不写入 API Mock 数据。 */
function createDefaultFormModel(): QualityPlanInput {
  return {
    name: "",
    description: "",
    levels: isWorkflowPage.value
      ? [createWorkflowNode(t("qualityPlan.workflow.firstReview"))]
      : [createDefaultLevel()],
  };
}

/** 按当前数组末尾追加节点，页面不提供拖拽排序。 */
function handleAddWorkflowNode() {
  if (isReadonly.value) return;
  const nextIndex = formModel.value.levels.length + 1;
  formModel.value.levels.push(
    createWorkflowNode(
      t("qualityPlan.workflow.appendedNode", { index: nextIndex }),
    ),
  );
  normalizeWorkflowOrder();
}

/** 删除指定节点并至少保留一个节点。 */
function handleRemoveWorkflowNode(index: number) {
  if (isReadonly.value || formModel.value.levels.length <= 1) return;

  formModel.value.levels.splice(index, 1);
  normalizeWorkflowOrder();
}

/** 根据当前展示顺序维护连续序号，新增和删除均不重排现有相对顺序。 */
function normalizeWorkflowOrder() {
  formModel.value.levels.forEach((level, index) => {
    level.levelOrder = index + 1;
  });
}

/** 根据父组件当前模式和详情重置表单，隔离弹窗内的临时编辑状态。 */
function resetFormModel() {
  formModel.value = props.plan
    ? utils.cloneDeep<QualityPlanInput>(props.plan)
    : createDefaultFormModel();

  formRef.value?.clearValidate();
}

/** 弹窗打开或详情切换时回填表单，关闭期间不重复覆盖用户输入。 */
watch(
  () => [props.open, props.mode, props.plan] as const,
  ([open]) => {
    if (open) {
      resetFormModel();
    }
  },
  { deep: true, immediate: true },
);

/** 返回抽检比例校验规则；全量检查不显示比例输入，也不参与校验。 */
function getSampleRateRules(level: QualityPlanLevel): RuleObject[] {
  if (level.scope !== "sample") {
    return [];
  }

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

/** 切换检查范围并同步抽样比例，避免全量模式残留旧比例。 */
function handleScopeChange(index: number, value: unknown) {
  const level = formModel.value.levels[index];

  if (!level || (value !== "full" && value !== "sample")) {
    return;
  }

  level.scope = value;
  level.sampleRate = value === "full" ? 100 : undefined;
  formRef.value?.clearValidate(["levels", index, "sampleRate"]);
}

/** 追加一个默认层级，层级顺序直接由数组位置表达。 */
function handleAddLevel() {
  if (isReadonly.value) {
    return;
  }

  const nextLevel = formModel.value.levels.length + 1;
  formModel.value.levels.push(
    createDefaultLevel(t("qualityPlan.level.title", { level: nextLevel })),
  );
  formModel.value.levels.forEach((level, index) => {
    level.levelOrder = index + 1;
  });
}

/** 删除层级前二次确认，并保证方案始终至少保留一级。 */
function handleRemoveLevel(index: number) {
  if (isReadonly.value || formModel.value.levels.length <= 1) {
    return;
  }

  Modal.confirm({
    title: t("qualityPlan.confirm.removeLevelTitle"),
    content: t("qualityPlan.confirm.removeLevelContent", {
      level: index + 1,
    }),
    okType: "danger",
    okText: t("qualityPlan.actions.confirmDelete"),
    cancelText: t("qualityPlan.actions.cancel"),
    onOk: () => {
      formModel.value.levels.splice(index, 1);
      formModel.value.levels.forEach((level, levelIndex) => {
        level.levelOrder = levelIndex + 1;
      });
    },
  });
}

/** 关闭弹窗；提交期间保留当前表单，避免误触导致数据丢失。 */
function handleCancel() {
  if (props.submitting) {
    return;
  }

  emit("update:open", false);
}

/** 校验并提交表单副本，提交失败由父组件保留并提示当前输入。 */
async function handleSubmit() {
  if (isReadonly.value || props.submitting) {
    return;
  }

  try {
    await formRef.value?.validateFields();
  } catch {
    return;
  }

  emit("submit", utils.cloneDeep(formModel.value));
}
</script>

<template>
  <component
    :is="page ? FormPageFrame : ModalView"
    :open="open"
    :title="modalTitle"
    :mode="pageMode"
    :hide-actions="page && isReadonly"
    :width="920"
    :body-style="modalBodyStyle"
    :mask-closable="!submitting"
    :keyboard="!submitting"
    :closable="!submitting"
    :destroy-on-close="true"
    @cancel="handleCancel"
    @update:open="emit('update:open', $event)"
  >
    <a-spin :spinning="detailLoading">
      <div v-if="!page" class="quality-plan-modal-description m-b-16">
        {{ $t("qualityPlan.modal.description") }}
      </div>
      <a-form
        v-if="!detailLoading"
        ref="formRef"
        class="quality-plan-form"
        :class="{ 'app-form-page-form': page }"
        :model="formModel"
        layout="vertical"
        :disabled="isReadonly"
        :scroll-to-first-error="true"
      >
        <a-row :gutter="16">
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
                :disabled="isReadonly"
                :placeholder="$t('qualityPlan.form.namePlaceholder')"
              />
            </a-form-item>
          </a-col>
        </a-row>

        <a-form-item
          v-if="isWorkflowPage"
          class="quality-plan-workflow-field"
          :label="$t('qualityPlan.form.configuration')"
        >
          <div class="quality-plan-workflow">
            <div class="quality-plan-workflow-header">
              <div>{{ $t("qualityPlan.workflow.nodeName") }}</div>
              <div>{{ $t("qualityPlan.workflow.sampleRate") }}</div>
              <div>{{ $t("qualityPlan.workflow.dataFlow") }}</div>
              <div>{{ $t("qualityPlan.workflow.actions") }}</div>
            </div>
            <div
              v-for="(level, index) in formModel.levels"
              :key="level.draftKey"
              class="quality-plan-workflow-row"
            >
              <div
                class="quality-plan-workflow-cell quality-plan-workflow-name"
              >
                <a-form-item
                  no-style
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
                    allow-clear
                    :maxlength="50"
                    :placeholder="$t('qualityPlan.form.levelNamePlaceholder')"
                  />
                </a-form-item>
              </div>
              <div class="quality-plan-workflow-cell">
                <a-form-item
                  no-style
                  :name="['levels', index, 'sampleRate']"
                  :rules="getSampleRateRules(level)"
                >
                  <a-input-number
                    v-model:value="level.sampleRate"
                    class="w-full"
                    :min="1"
                    :max="100"
                    :precision="0"
                  >
                    <template #addonAfter>%</template>
                  </a-input-number>
                </a-form-item>
              </div>
              <div class="quality-plan-workflow-cell">
                <a-form-item
                  no-style
                  :name="['levels', index, 'assignmentMode']"
                >
                  <a-radio-group
                    v-model:value="level.assignmentMode"
                    :disabled="isReadonly"
                  >
                    <a-radio value="original">
                      {{ $t("qualityPlan.workflow.originalReview") }}
                    </a-radio>
                    <!-- TODO（后端确认）：专家复审的分配字典及执行语义，当前为前端设计选项。 -->
                    <a-radio value="expert">
                      {{ $t("qualityPlan.workflow.expertReview") }}
                    </a-radio>
                    <a-radio value="automatic">
                      {{ $t("qualityPlan.workflow.randomReview") }}
                    </a-radio>
                  </a-radio-group>
                </a-form-item>
              </div>
              <div class="quality-plan-workflow-actions">
                <a-tooltip
                  :title="$t('qualityPlan.actions.removeWorkflowNode')"
                >
                  <a-button
                    v-if="!isReadonly"
                    type="text"
                    danger
                    :disabled="formModel.levels.length <= 1"
                    :aria-label="$t('qualityPlan.actions.removeWorkflowNode')"
                    @click="handleRemoveWorkflowNode(index)"
                  >
                    <template #icon><DeleteOutlined /></template>
                  </a-button>
                </a-tooltip>
              </div>
            </div>
            <a-button
              v-if="!isReadonly"
              block
              class="quality-plan-workflow-add"
              @click="handleAddWorkflowNode"
            >
              <template #icon><PlusOutlined /></template>
              {{ $t("qualityPlan.actions.addWorkflowNode") }}
            </a-button>
          </div>
        </a-form-item>

        <a-row :gutter="16">
          <a-col :span="24">
            <a-form-item
              :label="$t('qualityPlan.form.description')"
              name="description"
            >
              <a-textarea
                v-model:value="formModel.description"
                class="app-description-textarea"
                :disabled="isReadonly"
                :rows="1"
                :maxlength="200"
                :placeholder="$t('qualityPlan.form.descriptionPlaceholder')"
              />
            </a-form-item>
          </a-col>
        </a-row>

        <div
          v-if="!isWorkflowPage"
          class="quality-plan-level-heading flex-between gap-12 m-b-12"
        >
          <div>
            <div class="quality-plan-section-title">
              {{ $t("qualityPlan.form.levelsTitle") }}
            </div>
            <div class="quality-plan-section-description m-t-4">
              {{ $t("qualityPlan.form.levelsDescription") }}
            </div>
          </div>
          <a-button v-if="!isReadonly" @click="handleAddLevel">
            {{ $t("qualityPlan.actions.addLevel") }}
          </a-button>
        </div>

        <template v-if="!isWorkflowPage">
          <a-card
            v-for="(level, index) in formModel.levels"
            :key="level.draftKey"
            size="small"
            class="quality-plan-level-card m-b-12"
          >
            <template #title>
              {{ $t("qualityPlan.level.title", { level: index + 1 }) }}
            </template>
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
              <a-col :span="8">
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
              <a-col :span="8">
                <a-form-item
                  :label="$t('qualityPlan.form.scope')"
                  :name="['levels', index, 'scope']"
                >
                  <a-select
                    v-model:value="level.scope"
                    :disabled="isReadonly"
                    @change="handleScopeChange(index, $event)"
                  >
                    <a-select-option
                      v-for="option in QUALITY_PLAN_SCOPE_OPTIONS"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ $t(option.labelKey) }}
                    </a-select-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8">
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
              <a-col :span="8">
                <a-form-item
                  :label="$t('qualityPlan.form.executionMode')"
                  :name="['levels', index, 'executionMode']"
                >
                  <a-select v-model:value="level.executionMode" disabled>
                    <a-select-option
                      v-for="option in QUALITY_EXECUTION_MODE_OPTIONS"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ $t(option.labelKey) }}
                    </a-select-option>
                  </a-select>
                </a-form-item>
              </a-col>
              <a-col :span="8">
                <a-form-item
                  :label="$t('qualityPlan.form.assignmentMode')"
                  :name="['levels', index, 'assignmentMode']"
                >
                  <a-select v-model:value="level.assignmentMode" disabled>
                    <a-select-option
                      v-for="option in QUALITY_ASSIGNMENT_MODE_OPTIONS"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ $t(option.labelKey) }}
                    </a-select-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
          </a-card>
        </template>
      </a-form>
    </a-spin>

    <template #footer>
      <a-button
        v-if="page && !isReadonly"
        type="primary"
        :loading="submitting"
        :disabled="detailLoading"
        @click="handleSubmit"
      >
        {{ $t("common.confirmAction") }}
      </a-button>
      <a-button v-if="!isReadonly" :disabled="submitting" @click="handleCancel">
        {{ $t(page ? "common.cancel" : "qualityPlan.actions.cancel") }}
      </a-button>
      <a-button
        v-if="!page"
        type="primary"
        :loading="submitting"
        :disabled="detailLoading"
        @click="handleSubmit"
      >
        {{ $t(submitText) }}
      </a-button>
      <a-button
        v-if="isReadonly && !page"
        type="primary"
        :disabled="detailLoading"
        @click="handleCancel"
      >
        {{ $t("qualityPlan.actions.close") }}
      </a-button>
    </template>
  </component>
</template>

<style scoped lang="less">
.quality-plan-level-heading {
  align-items: flex-start;
}

.quality-plan-modal-description {
  color: var(--dm-text-3);
  line-height: 1.5;
}

.quality-plan-section-title {
  color: var(--dm-text);
  font-size: 0.16rem;
  font-weight: 600;
}

.quality-plan-section-description {
  color: var(--dm-text-3);
  line-height: 1.5;
}

.quality-plan-form.app-form-page-form {
  width: min(800px, 100%);
}

.quality-plan-form
  :deep(.quality-plan-workflow-field .ant-form-item-control-input-content) {
  width: 100%;
  max-width: none;
}

.quality-plan-level-card :deep(.ant-card-head-title) {
  color: var(--dm-text);
}

.quality-plan-workflow {
  box-sizing: border-box;
  width: min(800px, 100%);
  max-width: 800px;
  border: 1px solid var(--dm-border);
  border-radius: 6px;
  overflow-x: auto;
}

.quality-plan-workflow-header,
.quality-plan-workflow-row {
  box-sizing: border-box;
  display: grid;
  grid-template-columns:
    minmax(180px, 1.5fr) minmax(140px, 0.9fr) 296px
    32px;
  column-gap: 32px;
  /* 三项流转保持一行；空间不足由列表内部滚动承载。 */
  min-width: 798px;
  padding: 0 16px;
}

.quality-plan-workflow-header {
  align-items: center;
  background: var(--dm-fill-4);
  color: var(--dm-text);
  font-weight: 600;
  min-height: 48px;
}

.quality-plan-workflow-header > div,
.quality-plan-workflow-cell,
.quality-plan-workflow-actions {
  padding: 10px 0;
}

.quality-plan-workflow-row {
  align-items: center;
  border-top: 1px solid var(--dm-border-2);
}

.quality-plan-workflow-cell {
  align-items: center;
  box-sizing: border-box;
  display: flex;
  min-height: 78px;
}

.quality-plan-workflow-cell :deep(.ant-form-item) {
  margin-bottom: 0;
  width: 100%;
}

.quality-plan-workflow-cell :deep(.ant-input-number) {
  height: 38px;
}

.quality-plan-workflow-cell :deep(.ant-input-number-input) {
  height: 36px;
}

.quality-plan-workflow-cell :deep(.ant-radio-group) {
  display: flex;
  gap: 16px;
  white-space: nowrap;
}

.quality-plan-workflow-cell :deep(.ant-radio-wrapper) {
  margin-inline-end: 0;
}

.quality-plan-workflow-actions {
  align-items: center;
  box-sizing: border-box;
  display: flex;
  gap: 4px;
  justify-content: center;
  min-height: 78px;
}

.quality-plan-workflow-add.ant-btn {
  border-color: var(--dm-border);
  border-radius: 0;
  border-style: dashed;
  border-width: 1px 0 0;
  height: 40px;
}

@media (width <= 48rem) {
  .quality-plan-level-heading {
    align-items: stretch;
    flex-direction: column;
  }

  .quality-plan-level-heading :deep(.ant-btn) {
    width: 100%;
  }
}
</style>
