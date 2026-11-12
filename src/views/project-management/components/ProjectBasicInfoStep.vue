<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import dayjs, { type Dayjs } from "dayjs";
import { useI18n } from "vue-i18n";
import type {
  ProjectBasicInfoForm,
  ProjectFormDraft,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = defineProps<{
  mode: ProjectModalMode;
  modelValue: ProjectBasicInfoForm;
  draft: ProjectFormDraft;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: ProjectBasicInfoForm];
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive({ ...props.modelValue });
// 外层重置时同步快照；输入仅在事件处理器中输出，避免双向监听循环。
watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);

/** 更新名称并实时输出当前基础配置。 */
function handleNameChange(value: string): void {
  form.projectName = value;
  emit("update:modelValue", getForm());
}
/** 更新说明；保留空文本作为真实用户输入。 */
function handleDescriptionChange(value: string): void {
  form.projectDesc = value;
  emit("update:modelValue", getForm());
}
/** 日期控件清空时转换为空字符串，交由必填校验拦截。 */
function handleDeadlineChange(value: unknown): void {
  form.deadline = typeof value === "string" ? value : "";
  emit("update:modelValue", getForm());
}
const rules: Record<string, Rule[]> = {
  projectName: [
    {
      required: true,
      whitespace: true,
      message: t("projectManagement.modal.basic.nameRequired"),
    },
  ],
  deadline: [
    {
      required: true,
      message: t("projectManagement.modal.basic.deadlineRequired"),
    },
  ],
};
/** 新建项目时禁止选择今天之前的日期；查看模式保留详情中的原始截止日期。 */
function disablePastDates(currentDate: Dayjs): boolean {
  return props.mode === "create" && currentDate.isBefore(dayjs(), "day");
}
/** 校验基础信息必填字段，查看模式由外层跳过该方法。 */
async function validate(): Promise<void> {
  await formRef.value?.validate();
  // 确认期间外层会切为只读，提交校验仍须拦截过去日期。
  if (
    !dayjs(form.deadline).isValid() ||
    dayjs(form.deadline).isBefore(dayjs(), "day")
  ) {
    throw new Error(t("projectManagement.modal.basic.deadlineRequired"));
  }
}
/** 返回基础信息快照，避免外层直接修改内部状态。 */
function getForm(): ProjectBasicInfoForm {
  // 负责人由成员区维护，基础字段更新保留父草稿中的最新选择。
  return { ...form, ownerUserId: props.modelValue.ownerUserId };
}
defineExpose<ProjectStepExpose<ProjectBasicInfoForm>>({ validate, getForm });
</script>
<template>
  <a-form
    ref="formRef"
    class="project-basic-info-step"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
    size="middle"
  >
    <div class="pbi-row">
      <a-form-item
        :label="t('projectManagement.modal.basic.name')"
        name="projectName"
        required
      >
        <a-input
          :value="form.projectName"
          :placeholder="t('projectManagement.modal.basic.namePlaceholder')"
          @update:value="handleNameChange"
        />
      </a-form-item>
      <a-form-item
        :label="t('projectManagement.modal.basic.deadline')"
        name="deadline"
        required
      >
        <a-date-picker
          :value="form.deadline"
          value-format="YYYY-MM-DD"
          class="w-full"
          :disabled-date="disablePastDates"
          :placeholder="t('projectManagement.modal.basic.deadlinePlaceholder')"
          @update:value="handleDeadlineChange"
        />
      </a-form-item>
    </div>
    <a-form-item
      :label="t('projectManagement.modal.basic.description')"
      name="projectDesc"
    >
      <a-textarea
        :value="form.projectDesc"
        :placeholder="t('projectManagement.modal.basic.descriptionPlaceholder')"
        :auto-size="{ minRows: 3, maxRows: 6 }"
        @update:value="handleDescriptionChange"
      />
    </a-form-item>
  </a-form>
</template>
<style scoped>
.pbi-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}
@media (max-width: 640px) {
  .pbi-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }
}
</style>
