<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { message } from "ant-design-vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import dayjs, { type Dayjs } from "dayjs";
import { useI18n } from "vue-i18n";
import {
  getMemberListApi,
  type MemberRecordDto,
} from "@/api/member-management";
import type {
  ProjectBasicInfoForm,
  ProjectModalMode,
  ProjectStepExpose,
} from "../types";

const props = withDefaults(
  defineProps<{
    mode: ProjectModalMode;
    modelValue: ProjectBasicInfoForm;
    draft: import("../types").ProjectFormDraft;
    section?: "all" | "basic" | "owner";
  }>(),
  { section: "all" },
);
const emit = defineEmits<{
  "update:modelValue": [value: ProjectBasicInfoForm];
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const ownerLoading = ref(false);
const ownerMembers = ref<MemberRecordDto[]>([]);
const ownerReady = ref(false);
const ownerError = ref(false);
let ownerRequest = 0;
const form = reactive({ ...props.modelValue });
// 外层重置时同步快照；输入仅在事件处理器中输出，避免双向监听循环。
watch(
  () => props.modelValue,
  (value) => Object.assign(form, value),
  { deep: true },
);
const showBasic = computed(() => props.section !== "owner");
const showOwner = computed(() => props.section !== "basic");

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
/** 负责人只接受接口候选使用的数字 ID。 */
function handleOwnerChange(value: unknown): void {
  form.ownerUserId = typeof value === "number" ? value : undefined;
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
  ownerUserId: [
    {
      required: true,
      message: t("projectManagement.modal.basic.ownerRequired"),
    },
  ],
  deadline: [
    {
      required: true,
      message: t("projectManagement.modal.basic.deadlineRequired"),
    },
  ],
};
const ownerOptions = computed(() =>
  ownerMembers.value.map((member) => ({
    label: member.userName,
    value: member.id,
  })),
);
/** 新建项目时禁止选择今天之前的日期；查看模式保留详情中的原始截止日期。 */
function disablePastDates(currentDate: Dayjs): boolean {
  return props.mode === "create" && currentDate.isBefore(dayjs(), "day");
}
/** 加载项目经理成员，作为项目负责人候选项。 */
async function loadOwnerOptions(): Promise<void> {
  const request = ++ownerRequest;
  ownerLoading.value = true;
  ownerError.value = false;
  ownerReady.value = false;
  try {
    const result = await getMemberListApi({
      // roleId: 2,
      pageNo: 1,
      pageSize: 1000,
    });
    if (request !== ownerRequest) return;
    ownerMembers.value = result.list ?? [];
    ownerReady.value = true;
  } catch {
    if (request !== ownerRequest) return;
    ownerMembers.value = [];
    ownerError.value = true;
    message.error(t("projectManagement.modal.basic.ownerLoadFailed"));
  } finally {
    if (request === ownerRequest) ownerLoading.value = false;
  }
}
/** 校验基础信息必填字段，查看模式由外层跳过该方法。 */
async function validate(): Promise<void> {
  // 分区实例只校验自己可见的字段，负责人未就绪不能误当作空候选通过。
  if (showOwner.value && !ownerReady.value) {
    throw new Error(t("projectManagement.modal.dependenciesNotReady"));
  }
  await formRef.value?.validate();
  // 确认期间外层会切为只读，提交校验仍须拦截过去日期。
  if (
    showBasic.value &&
    (!dayjs(form.deadline).isValid() ||
      dayjs(form.deadline).isBefore(dayjs(), "day"))
  ) {
    throw new Error(t("projectManagement.modal.basic.deadlineRequired"));
  }
  if (
    showOwner.value &&
    !ownerMembers.value.some((item) => item.id === form.ownerUserId)
  ) {
    throw new Error(t("projectManagement.modal.selectionUnavailable"));
  }
}
/** 返回基础信息快照，避免外层直接修改内部状态。 */
function getForm(): ProjectBasicInfoForm {
  return { ...form };
}
defineExpose<ProjectStepExpose<ProjectBasicInfoForm>>({ validate, getForm });
// 只有实际展示负责人的实例才加载；组件卸载后丢弃未结束响应。
watch(
  showOwner,
  (visible) => {
    if (visible) void loadOwnerOptions();
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  ownerRequest += 1;
});
</script>
<template>
  <a-form
    ref="formRef"
    class="project-basic-info-step"
    :model="form"
    :rules="rules"
    layout="vertical"
    :disabled="mode === 'view'"
  >
    <div v-if="showBasic" class="pbi-row">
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
      v-if="showBasic"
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
    <template v-if="showOwner">
      <a-form-item
        :label="t('projectManagement.modal.basic.owner')"
        name="ownerUserId"
        required
      >
        <a-select
          :value="form.ownerUserId"
          :placeholder="t('projectManagement.modal.basic.ownerPlaceholder')"
          :options="ownerOptions"
          :loading="ownerLoading"
          show-search
          option-filter-prop="label"
          @update:value="handleOwnerChange"
        />
      </a-form-item>
      <a-alert
        v-if="ownerError"
        type="error"
        show-icon
        :message="t('projectManagement.modal.basic.ownerLoadFailed')"
      >
        <template #action
          ><a-button size="small" @click="loadOwnerOptions">{{
            t("projectManagement.modal.retry")
          }}</a-button></template
        >
      </a-alert>
    </template>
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
