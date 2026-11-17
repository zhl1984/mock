<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message, Modal } from "ant-design-vue";
import { Modal as ModalView } from "ant-design-vue/es";
import FormPageFrame from "@/components/Form/FormPageFrame.vue";
import {
  createRuleApi,
  updateRuleApi,
  type Rule,
  type RuleConditionGroup,
  type RuleInput,
  type RuleType,
  type RuleValue,
} from "@/api/rule";
import type { LabelAttribute } from "@/api/label";
import {
  validGenericProperties,
  validGenericGroup,
} from "@/api/generic-rule-validation";
import AttributeEditor from "@/components/AttributeEditor/AttributeEditor.vue";
import type { LabelEditorAttribute } from "@/components/AttributeEditor/types";
import {
  loadRuleProperties,
  toAttributeEditor,
  fromAttributeEditor,
  reconcileRuleProperties,
} from "./generic-rule-form";
import RuleConditionPanel from "./RuleConditionPanel.vue";
import {
  createConditionGroup,
  createConditionGroupFromRule,
  isConditionGroupValid,
  type ConditionFormGroup,
  type ConditionValueModel,
} from "./rule-condition-panel";

export type RuleModalMode = "create" | "view" | "edit";
const props = defineProps<{
  open: boolean;
  page?: boolean;
  mode: RuleModalMode;
  rule?: Rule;
  loading?: boolean;
}>();
const emit = defineEmits<{
  "update:open": [value: boolean];
  saved: [];
}>();
const { t } = useI18n();
const propertiesInvalid = ref(false);
const propertiesFailed = ref(false);
const propertiesLoading = ref(false);
let loadRequest = 0;
const properties = ref<LabelAttribute[]>([]);
const expandedPropertyId = ref<string | null>(null);
const editorProperties = computed(() => toAttributeEditor(properties.value));
/** 业务转换在共享控件之外，IF/THEN仍只处理规则模型。 */
function handleEditorProperties(value: LabelEditorAttribute[]): void {
  handleProperties(fromAttributeEditor(value, properties.value));
}
/** 属性删除保留原有规则引用确认，不让共享组件承担业务删除。 */
function handleEditorRemove(id: string): void {
  handleRemoveProperty(Number(id));
}
const whileGroup = ref<ConditionFormGroup>(createConditionGroup());
const thenGroup = ref<ConditionFormGroup>(createConditionGroup());
const whileInvalid = ref(false);
const thenInvalid = ref(false);
const submitting = ref(false);
const formRef = ref();
const form = reactive({
  ruleName: "",
  ruleType: "WHILE_THEN" as RuleType,
  ruleDescription: "",
});
const readonly = computed(() => props.mode === "view");
const submitDisabled = computed(
  () =>
    Boolean(props.loading) ||
    submitting.value ||
    propertiesLoading.value ||
    propertiesFailed.value,
);
const title = computed(() => t(`ruleCenter.modal.${props.mode}.title`));
// 页面标题图标与只读底部操作保持一致，弹窗仍使用既有模式。
const pageMode = computed(() =>
  props.mode === "view" ? "read" : props.mode === "edit" ? "update" : "create",
);
/** 读取通用属性及兼容旧规则，异步失败保留原条件并禁用保存。 */
async function resetForm(): Promise<void> {
  const request = ++loadRequest;
  form.ruleName = props.rule?.ruleName ?? "";
  form.ruleType = props.rule?.ruleType ?? "WHILE_THEN";
  form.ruleDescription = props.rule?.ruleDescription ?? "";
  whileInvalid.value = false;
  thenInvalid.value = false;
  propertiesInvalid.value = false;
  expandedPropertyId.value = null;
  propertiesFailed.value = false;
  propertiesLoading.value = true;
  try {
    const next = props.rule ? await loadRuleProperties(props.rule) : [];
    if (request !== loadRequest) return;
    properties.value = next;
    thenGroup.value = props.rule
      ? createConditionGroupFromRule(props.rule.ruleContent.then, next)
      : createConditionGroup();
    whileGroup.value =
      props.rule?.ruleType === "WHILE_THEN" && props.rule.ruleContent.while
        ? createConditionGroupFromRule(props.rule.ruleContent.while, next)
        : createConditionGroup();
  } catch {
    if (request === loadRequest) propertiesFailed.value = true;
  } finally {
    if (request === loadRequest) propertiesLoading.value = false;
  }
}

/** 属性变化只重置失效条件值，名称变化不改变稳定ID引用。 */
function handleProperties(next: LabelAttribute[]): void {
  if (readonly.value) return;
  whileGroup.value = reconcileRuleProperties(
    whileGroup.value,
    properties.value,
    next,
  );
  thenGroup.value = reconcileRuleProperties(
    thenGroup.value,
    properties.value,
    next,
  );
  properties.value = next;
}

/** 使用中的属性先确认，再清空对应条件引用，取消保持所有输入。 */
function handleRemoveProperty(id: number): void {
  if (readonly.value) return;
  const remove = () =>
    handleProperties(properties.value.filter((property) => property.id !== id));
  if (
    [...whileGroup.value.conditions, ...thenGroup.value.conditions].some(
      (condition) => condition.labelAttributeId === id,
    )
  ) {
    Modal.confirm({
      title: t("genericRules.deleteTitle"),
      content: t("genericRules.deleteContent"),
      okText: t("genericRules.confirm"),
      cancelText: t("genericRules.cancel"),
      onOk: remove,
    });
  } else remove();
}

/** 关闭表单；提交中保留输入。 */
function handleCancel(): void {
  if (submitting.value) return;
  emit("update:open", false);
}

/** 保存前校验可见面板至少存在一条完整条件。 */
function toApiConditionGroup(group: ConditionFormGroup): RuleConditionGroup {
  return {
    logic: group.logic,
    conditions: group.conditions.map((item) => ({
      labelAttributeId: Number(item.labelAttributeId),
      operator: item.operator,
      value: normalizeSubmitValue(item.valueModel),
    })),
  };
}

/** 将表单控件值还原为后端条件值，布尔字符串必须转换为布尔类型。 */
function normalizeSubmitValue(model?: ConditionValueModel): RuleValue {
  const value = model?.value;
  // 文本及枚举中的true仍是字符串，仅布尔控件转换类型。
  if (model?.kind !== "boolean") return value as RuleValue;
  if (Array.isArray(value)) {
    return value.map((item) =>
      item === "true" ? true : item === "false" ? false : item,
    );
  }
  if (value === "true") return true;
  if (value === "false") return false;
  return value as string | number | boolean;
}

/** 校验并提交新增或编辑规则，成功后通知页面刷新列表。 */
async function handleSubmit(): Promise<void> {
  if (submitDisabled.value || readonly.value) return;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  propertiesInvalid.value = !validGenericProperties(properties.value);
  whileInvalid.value =
    form.ruleType === "WHILE_THEN" && !isConditionGroupValid(whileGroup.value);
  thenInvalid.value = !isConditionGroupValid(thenGroup.value);
  if (whileInvalid.value || thenInvalid.value || propertiesInvalid.value)
    return;

  const input: RuleInput = {
    ruleName: form.ruleName.trim(),
    ruleType: form.ruleType,
    genericProperties: properties.value.map((property) => ({
      ...property,
      attributeName: property.attributeName.trim(),
      config: {
        ...property.config,
        constraint: {
          ...property.config.constraint,
          options: property.config.constraint.options?.map((option) => ({
            ...option,
          })),
        },
      },
      toolBindings: property.toolBindings.map((binding) => ({ ...binding })),
    })),
    ruleDescription: form.ruleDescription.trim() || null,
    ruleContent: {
      then: toApiConditionGroup(thenGroup.value),
      ...(form.ruleType === "WHILE_THEN"
        ? { while: toApiConditionGroup(whileGroup.value) }
        : {}),
    },
  };
  if (
    !validGenericGroup(input.ruleContent.then, properties.value) ||
    (form.ruleType === "WHILE_THEN" &&
      !validGenericGroup(input.ruleContent.while, properties.value))
  ) {
    message.error(t("genericRules.invalid"));
    return;
  }
  submitting.value = true;
  try {
    if (props.mode === "edit" && props.rule) {
      const response = await updateRuleApi(props.rule.id, input);
      if (response.code !== "0") throw new Error(response.message);
    } else {
      const response = await createRuleApi(input);
      if (response.code !== "0") throw new Error(response.message);
    }
    emit("saved");
    emit("update:open", false);
  } catch (error: unknown) {
    message.error(
      error instanceof Error
        ? error.message
        : t("ruleCenter.feedback.saveFailed"),
    );
  } finally {
    submitting.value = false;
  }
}

watch(
  [() => props.open, () => props.rule],
  ([open]) => {
    if (open) void resetForm();
  },
  { immediate: true },
);
</script>

<template>
  <component
    :is="page ? FormPageFrame : ModalView"
    :title="title"
    :mode="pageMode"
    :open="open"
    :width="1040"
    :footer="readonly ? null : undefined"
    :confirm-loading="submitting"
    :ok-button-props="{ disabled: submitDisabled }"
    :cancel-text="
      t(
        readonly && page
          ? 'common.backToList'
          : 'ruleCenter.modal.actions.cancel',
      )
    "
    :ok-text="t('ruleCenter.modal.actions.save')"
    wrap-class-name="rule-center-modal"
    @cancel="handleCancel"
    @ok="handleSubmit"
  >
    <template #title>
      <div class="rcm-title">{{ title }}</div>
    </template>
    <a-spin :spinning="loading || propertiesLoading">
      <p v-if="!page" class="rcm-description">
        {{ t("ruleCenter.modal.description") }}
      </p>

      <a-form
        ref="formRef"
        :model="form"
        layout="vertical"
        class="rcm-form"
        :class="{ 'app-form-page-form': page }"
      >
        <a-form-item
          :label="t('ruleCenter.modal.fields.name')"
          name="ruleName"
          :rules="[
            {
              required: true,
              whitespace: true,
              message: t('ruleCenter.modal.validation.name'),
            },
          ]"
        >
          <a-input
            v-model:value="form.ruleName"
            :disabled="readonly"
            :placeholder="t('ruleCenter.modal.placeholders.name')"
          />
        </a-form-item>

        <a-form-item :label="t('ruleCenter.modal.fields.type')" required>
          <a-select
            v-model:value="form.ruleType"
            :disabled="readonly"
            :placeholder="t('ruleCenter.modal.placeholders.type')"
          >
            <a-select-option value="WHILE_THEN">{{
              t("ruleCenter.modal.types.while")
            }}</a-select-option>
            <a-select-option value="THEN">{{
              t("ruleCenter.modal.types.then")
            }}</a-select-option>
          </a-select>
        </a-form-item>

        <a-form-item
          class="rcm-description-field"
          :label="
            t(
              page
                ? 'ruleCenter.modal.fields.pageDescription'
                : 'ruleCenter.modal.fields.description',
            )
          "
        >
          <a-textarea
            v-model:value="form.ruleDescription"
            class="app-description-textarea"
            :disabled="readonly"
            :rows="page ? 1 : 4"
            :placeholder="
              t(
                page
                  ? 'ruleCenter.modal.placeholders.pageDescription'
                  : 'ruleCenter.modal.placeholders.description',
              )
            "
          />
        </a-form-item>

        <a-alert
          v-if="propertiesFailed"
          type="error"
          :message="t('genericRules.loadFailed')"
          class="m-b-16"
          ><template #action
            ><a-button @click="resetForm">{{
              t("genericRules.retry")
            }}</a-button></template
          ></a-alert
        >
        <section v-if="!propertiesFailed" class="rcm-properties m-b-24">
          <strong class="font-base">{{ t("genericRules.title") }}</strong>
          <AttributeEditor
            v-model:expanded-id="expandedPropertyId"
            class="m-t-8"
            :model-value="editorProperties"
            :readonly="readonly || propertiesLoading"
            @update:model-value="handleEditorProperties"
            @remove="handleEditorRemove"
          />
          <p v-if="propertiesInvalid" role="alert" class="rcm-properties-error">
            {{ t("genericRules.invalid") }}
          </p>
        </section>
        <div class="rcm-condition-config">
          <div class="rcm-condition-label">
            {{ t("ruleCenter.modal.fields.conditionConfig") }}
          </div>
        </div>
        <div class="rcm-rule-placeholder">
          <RuleConditionPanel
            v-if="form.ruleType === 'WHILE_THEN'"
            v-model="whileGroup"
            variant="while"
            :properties="properties"
            :disabled="readonly"
            :invalid="whileInvalid"
          />
          <RuleConditionPanel
            v-model="thenGroup"
            variant="then"
            :properties="properties"
            :disabled="readonly"
            :invalid="thenInvalid"
          />
        </div>
      </a-form>
    </a-spin>
  </component>
</template>

<style scoped lang="less">
.rcm-title {
  color: var(--dm-text);
  font-size: 20px;
  font-weight: 600;
}
.rcm-description {
  color: var(--dm-text-3);
}
.rcm-form.app-form-page-form {
  width: min(1024px, 100%);
}
.rcm-form > :deep(.ant-form-item) {
  width: min(400px, 100%);
}
/* 共享属性区沿用模板的32px基线，隔离二级表单壳的38px覆盖。 */
.rcm-form.app-form-page-form :deep(.attribute-editor .ant-input),
.rcm-form.app-form-page-form :deep(.attribute-editor .ant-input-number),
.rcm-form.app-form-page-form :deep(.attribute-editor .ant-picker),
.rcm-form.app-form-page-form :deep(.attribute-editor .ant-select-selector) {
  height: 32px;
  min-height: 32px;
}
.rcm-form.app-form-page-form :deep(.attribute-editor .ant-input-number-input) {
  height: 30px;
}
.rcm-form.app-form-page-form
  :deep(
    .attribute-editor
      .ant-select-single
      .ant-select-selector
      .ant-select-selection-item
  ),
.rcm-form.app-form-page-form
  :deep(
    .attribute-editor
      .ant-select-single
      .ant-select-selector
      .ant-select-selection-placeholder
  ) {
  line-height: 30px;
}
.rcm-properties-error {
  color: var(--dm-error);
}
/* 属性列表与 IF/THEN 条件列表等宽，不改变共享编辑器的列配置。 */
.rcm-properties {
  width: min(816px, 100%);
}
.rcm-description-field {
  width: min(400px, 100%);
}
.rcm-condition-config {
  margin-top: 2px;
  margin-bottom: 5px;
}
.rcm-condition-label {
  color: #1f1f1f;
  font-size: 0.14rem;
  font-weight: 600;
  line-height: 22px;
}
.rcm-rule-placeholder {
  display: grid;
  grid-template-columns: minmax(0, 816px);
  width: min(816px, 100%);
  /* 移除箭头后保留原箭头行及两侧间距的总距离。 */
  gap: 28px;
  align-items: center;
  justify-content: start;
  margin-top: 0;
}
:global(.rule-center-modal .ant-modal-body) {
  max-height: calc(100vh - 158px);
  overflow-y: auto;
}
:global(.rule-center-modal .ant-modal) {
  top: 24px;
  padding-bottom: 24px;
}
@media (width <= 48rem) {
  .rcm-rule-placeholder {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
