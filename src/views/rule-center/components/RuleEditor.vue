<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message, type FormInstance } from "ant-design-vue";
import {
  createRuleApi,
  updateRuleApi,
  type Rule,
  type RuleInput,
  type RuleType,
} from "@/api/rule";
import { getLabelDetailApi, type LabelAttribute } from "@/api/label";
import { useLabelStore } from "@/stores/label";
import { deepMap } from "@/utils/tree";
import RuleConditionPanel from "./RuleConditionPanel.vue";
import {
  createConditionGroup,
  createConditionGroupFromRule,
  isConditionGroupValid,
  type ConditionFormGroup,
} from "./rule-condition-panel";

export type RuleEditorMode = "create" | "view" | "edit";
const props = defineProps<{
  mode: RuleEditorMode;
  rule?: Rule;
  loading?: boolean;
}>();
const emit = defineEmits<{
  cancel: [];
  saved: [];
}>();
const { t } = useI18n();
const labelStore = useLabelStore();
const properties = ref<LabelAttribute[]>([]);
const whileGroup = ref<ConditionFormGroup>(createConditionGroup());
const thenGroup = ref<ConditionFormGroup>(createConditionGroup());
const whileInvalid = ref(false);
const thenInvalid = ref(false);
const submitting = ref(false);
const formRef = ref<FormInstance>();
// 原型表单控件采用 38px 高度，仅覆盖本编辑器主体，不改变公共控件或 footer。
const formTheme = {
  token: { controlHeight: 38 },
  components: {
    Form: { marginLG: 20, paddingXS: 5 },
  },
};
const labelTreeRenderKey = ref(0);
const defaultExpandedLabelKeys = ref<Array<string | number>>([]);
const form = reactive({
  ruleName: "",
  ruleType: "WHILE_THEN" as RuleType,
  ruleDescription: "",
  labelId: undefined as string | number | undefined,
});
// 查看模式统一禁用表单及条件面板；路由模式变化时同步更新。
const readonly = computed(() => props.mode === "view");
// 仅映射树形下拉所需字段，保留真实标签 ID；分组可展开但不能作为规则标签。
const treeData = computed(() =>
  deepMap(labelStore.tree, (node) => ({
    ...node,
    key: node.id,
    value: node.id,
    title: node.nodeName,
    selectable: node.nodeType === "LABEL",
    disabled: node.nodeType === "GROUP",
  })),
);

/** 进入新建或详情模式时恢复表单，按已选标签展开父级并回显条件。 */
async function resetForm(): Promise<void> {
  form.ruleName = props.rule?.ruleName ?? "";
  form.ruleType = props.rule?.ruleType ?? "WHILE_THEN";
  form.ruleDescription = props.rule?.ruleDescription ?? "";
  form.labelId = props.rule?.labelId;
  labelTreeRenderKey.value += 1;
  whileInvalid.value = false;
  thenInvalid.value = false;

  if (!props.rule) {
    defaultExpandedLabelKeys.value = [];
    properties.value = [];
    whileGroup.value = createConditionGroup();
    thenGroup.value = createConditionGroup();
    return;
  }

  const labelPath = labelStore.mapping.get(props.rule.labelId)?.path ?? [];
  defaultExpandedLabelKeys.value = labelPath.slice(0, -1);
  properties.value = (await getLabelDetailApi(props.rule.labelId)).attributes;
  thenGroup.value = createConditionGroupFromRule(
    props.rule.ruleContent.then,
    properties.value,
  );
  whileGroup.value =
    props.rule.ruleType === "WHILE_THEN" && props.rule.ruleContent.while
      ? createConditionGroupFromRule(
          props.rule.ruleContent.while,
          properties.value,
        )
      : createConditionGroup();
}

/** 提交期间不离开当前表单，其余状态沿用页面返回事件。 */
function handleCancel(): void {
  if (!submitting.value) emit("cancel");
}

/** 下拉事件只接受可选标签，避免控件值形态或分组节点触发属性重置。 */
function handleLabelSelect(value: unknown): void {
  if (
    readonly.value ||
    (typeof value !== "string" && typeof value !== "number")
  )
    return;
  if (labelStore.mapping.get(value)?.nodeType !== "LABEL") return;
  void handleLabelChange(value);
}

/** 切换标签后重新加载属性并重置条件与约束。 */
async function handleLabelChange(labelId?: string | number): Promise<void> {
  form.labelId = labelId;
  whileGroup.value = createConditionGroup();
  thenGroup.value = createConditionGroup();
  if (labelId === undefined) {
    properties.value = [];
    return;
  }
  properties.value = (await getLabelDetailApi(Number(labelId))).attributes;
}

/** 保存前校验可见面板至少存在一条完整条件。 */
function toApiConditionGroup(group: ConditionFormGroup) {
  return {
    logic: group.logic,
    conditions: group.conditions.map((item) => ({
      labelAttributeId: Number(item.labelAttributeId),
      operator: item.operator,
      value: normalizeSubmitValue(item.valueModel?.value),
    })),
  };
}

/** 将表单控件值还原为后端条件值，布尔字符串必须转换为布尔类型。 */
function normalizeSubmitValue(
  value: unknown,
): string | number | boolean | Array<string | number | boolean> {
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
  if (readonly.value || props.loading || submitting.value) return;
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }
  whileInvalid.value =
    form.ruleType === "WHILE_THEN" && !isConditionGroupValid(whileGroup.value);
  thenInvalid.value = !isConditionGroupValid(thenGroup.value);
  if (whileInvalid.value || thenInvalid.value || form.labelId === undefined)
    return;

  const input: RuleInput = {
    ruleName: form.ruleName.trim(),
    ruleType: form.ruleType,
    labelId: Number(form.labelId),
    ruleDescription: form.ruleDescription.trim() || null,
    ruleContent: {
      then: toApiConditionGroup(thenGroup.value),
      ...(form.ruleType === "WHILE_THEN"
        ? { while: toApiConditionGroup(whileGroup.value) }
        : {}),
    },
  };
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

// 初次进入和详情切换时回显；组件卸载后 Vue 自动停止此侦听。
watch([() => props.mode, () => props.rule], () => void resetForm(), {
  immediate: true,
});
</script>

<template>
  <section class="rule-editor secondary-form-page flex-column">
    <div class="rcm-scroll secondary-form-body flex-1 pd-y-20">
      <a-config-provider :theme="formTheme">
        <a-spin :spinning="loading">
          <a-form
            ref="formRef"
            :model="form"
            layout="vertical"
            size="middle"
            class="secondary-form-field"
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
            <a-form-item :label="t('ruleCenter.modal.label.title')" required>
              <a-tree-select
                :key="labelTreeRenderKey"
                :value="form.labelId"
                :tree-data="treeData"
                :tree-default-expanded-keys="defaultExpandedLabelKeys"
                :disabled="readonly"
                :placeholder="t('ruleCenter.modal.placeholders.label')"
                @change="handleLabelSelect"
              />
            </a-form-item>
            <a-form-item :label="t('ruleCenter.modal.fields.description')">
              <a-textarea
                v-model:value="form.ruleDescription"
                class="rcm-description"
                :disabled="readonly"
                :rows="1"
                :placeholder="t('ruleCenter.modal.placeholders.description')"
              />
            </a-form-item>
          </a-form>
          <div class="secondary-form-field--double">
            <h3 class="rcm-section-title font-base font-bold">
              {{ t("ruleCenter.modal.conditionTitle") }}
            </h3>
            <div class="rcm-conditions flex-column">
              <RuleConditionPanel
                v-show="form.ruleType === 'WHILE_THEN'"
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
          </div>
        </a-spin>
      </a-config-provider>
    </div>
    <footer
      class="rcm-footer secondary-form-footer items-center gap-12 pd-y-12"
    >
      <a-button
        v-if="!readonly"
        size="large"
        :disabled="loading"
        :loading="submitting"
        type="primary"
        @click="handleSubmit"
        >{{ t("ruleCenter.modal.actions.save") }}</a-button
      >
      <a-button size="large" :disabled="submitting" @click="handleCancel">{{
        t(
          readonly
            ? "ruleCenter.modal.actions.back"
            : "ruleCenter.modal.actions.cancel",
        )
      }}</a-button>
    </footer>
  </section>
</template>

<style scoped lang="less">
.rule-editor {
  width: 100%;
  height: 100%;
  min-height: 0;
}
.rule-editor .rcm-scroll {
  padding-right: 20px;
  padding-left: 20px;
  overflow-y: auto;
}
.rcm-scroll :deep(.ant-form-item-label > label) {
  color: var(--dm-text);
}
.rcm-description {
  min-height: 40px;
}
.rcm-section-title {
  margin: 0 0 8px;
  color: var(--dm-text);
}
.rcm-conditions {
  gap: 28px;
}
.rcm-footer {
  flex-shrink: 0;
  flex-wrap: wrap;
  border-top: 1px solid var(--dm-border);
  background: var(--dm-bg-container);
}
.rcm-footer .ant-btn {
  min-width: 88px;
}
</style>
