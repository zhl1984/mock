<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type { FormInstance } from "ant-design-vue";
import type { RuleObject } from "ant-design-vue/es/form/interface";
import { useI18n } from "vue-i18n";

import type { MemberRecordDto } from "@/api/member-management";
import { MemberRoleCode } from "@/constants/member";
import { useMemberStore } from "@/stores/member";

export type MemberFormMode = "create" | "edit";

export interface MemberFormValues {
  account: string;
  groupId?: number;
  name: string;
  phone: string;
  remark: string;
  roleId?: number;
}

const props = withDefaults(
  defineProps<{
    accountError?: string;
    member?: MemberRecordDto | null;
    mode: MemberFormMode;
    submitting?: boolean;
  }>(),
  { accountError: "", member: null, submitting: false },
);
const emit = defineEmits<{
  cancel: [];
  submit: [values: MemberFormValues];
  "update:accountError": [value: string];
}>();
const { t } = useI18n();
const memberStore = useMemberStore();
const formRef = ref<FormInstance>();
const form = reactive<MemberFormValues>({
  account: "",
  groupId: undefined,
  name: "",
  phone: "",
  remark: "",
  roleId: undefined,
});
const isEdit = computed(() => props.mode === "edit");
/** 系统管理员编辑时必须保持原角色。 */
const roleDisabled = computed(
  () =>
    isEdit.value &&
    props.member?.roleCode === MemberRoleCode.SystemAdministrator,
);
/** 按角色编码识别管理员，新增和编辑时均禁止关联业务分组。 */
const groupDisabled = computed(() => {
  if (!form.roleId) return false;
  const selectedRole = memberStore.roles.find(
    (role) => role.id === form.roleId,
  );
  return (
    selectedRole?.roleCode === MemberRoleCode.SystemAdministrator ||
    (props.member?.roleId === form.roleId &&
      props.member.roleCode === MemberRoleCode.SystemAdministrator)
  );
});
const loadingOptions = computed(() => memberStore.status === "loading");
/** 新增成员不允许选择系统管理员，编辑模式保留完整角色用于稳定回显。 */
const roleOptions = computed(() =>
  memberStore.roles
    .filter(
      (role) =>
        isEdit.value || role.roleCode !== MemberRoleCode.SystemAdministrator,
    )
    .map((role) => ({ label: role.roleName, value: role.id })),
);
const groupOptions = computed(() =>
  memberStore.groups.map((group) => ({
    label: group.groupName,
    value: group.id,
  })),
);
const titleKey = computed(() =>
  isEdit.value
    ? "memberManagement.form.editTitle"
    : "memberManagement.form.createTitle",
);
const descriptionKey = computed(() =>
  isEdit.value
    ? "memberManagement.form.editDescription"
    : "memberManagement.form.createDescription",
);
const submitTextKey = computed(() =>
  isEdit.value ? "memberManagement.form.save" : "memberManagement.form.create",
);

/** 将当前成员快照回显到表单，新增模式则恢复初始值。 */
function resetForm(): void {
  const member = isEdit.value ? props.member : null;
  Object.assign(form, {
    account: member?.loginName ?? "",
    groupId: member?.workGroupId ?? undefined,
    name: member?.userName ?? "",
    phone: member?.phone ?? "",
    remark: member?.jobDescription ?? "",
    roleId: member?.roleId ?? undefined,
  });
  formRef.value?.clearValidate();
}

/** 校验必填字段后提交表单快照，管理员提交时强制移除分组。 */
async function handleSubmit(): Promise<void> {
  if (props.submitting) return;
  await formRef.value?.validate();
  emit("submit", {
    ...form,
    groupId: groupDisabled.value ? undefined : form.groupId,
  });
}

/** 账号重新输入后清除后端唯一性错误。 */
function handleAccountInput(): void {
  if (props.accountError) emit("update:accountError", "");
}

/** 非提交期间允许返回列表。 */
function handleCancel(): void {
  if (!props.submitting) emit("cancel");
}

const rules: Record<string, RuleObject[]> = {
  account: [
    {
      required: true,
      whitespace: true,
      message: t("memberManagement.form.validation.account"),
      trigger: "blur",
    },
  ],
  name: [
    {
      required: true,
      whitespace: true,
      message: t("memberManagement.form.validation.name"),
      trigger: "blur",
    },
  ],
  phone: [
    {
      required: true,
      whitespace: true,
      message: t("memberManagement.form.validation.phone"),
      trigger: "blur",
    },
  ],
  roleId: [
    {
      required: true,
      message: t("memberManagement.form.validation.role"),
      trigger: "change",
    },
  ],
};

watch(
  () => [props.mode, props.member] as const,
  () => resetForm(),
  { immediate: true },
);

watch(
  groupDisabled,
  (disabled) => {
    // 切换到管理员角色时立即清空分组，避免保存不可见的历史关联。
    if (disabled) form.groupId = undefined;
  },
  { immediate: true },
);
</script>

<template>
  <section class="member-form-panel">
    <div class="mfp-scroll">
      <header class="mfp-header">
        <DmAppFormHeader :mode="isEdit ? 'update' : 'create'">
          <template #title>{{ t(titleKey) }}</template>
          <template #subtitle>{{ t(descriptionKey) }}</template>
        </DmAppFormHeader>
      </header>

      <a-form
        ref="formRef"
        class="mfp-form"
        layout="vertical"
        :model="form"
        :rules="rules"
      >
        <a-form-item
          :help="accountError || undefined"
          :label="t('memberManagement.form.fields.account')"
          name="account"
          :validate-status="accountError ? 'error' : undefined"
        >
          <a-input
            v-model:value="form.account"
            :disabled="isEdit"
            :placeholder="t('memberManagement.form.placeholders.account')"
            size="large"
            @input="handleAccountInput"
          />
        </a-form-item>
        <a-form-item
          :label="t('memberManagement.form.fields.role')"
          name="roleId"
        >
          <a-select
            v-model:value="form.roleId"
            :disabled="roleDisabled"
            :loading="loadingOptions"
            :options="roleOptions"
            :placeholder="t('memberManagement.form.placeholders.role')"
            size="large"
          />
        </a-form-item>
        <a-form-item
          :label="t('memberManagement.form.fields.name')"
          name="name"
        >
          <a-input
            v-model:value="form.name"
            :placeholder="t('memberManagement.form.placeholders.name')"
            size="large"
          />
        </a-form-item>
        <a-form-item
          :label="t('memberManagement.form.fields.phone')"
          name="phone"
        >
          <a-input
            v-model:value="form.phone"
            :placeholder="t('memberManagement.form.placeholders.phone')"
            size="large"
          />
        </a-form-item>
        <a-form-item :label="t('memberManagement.form.fields.group')">
          <a-select
            v-model:value="form.groupId"
            allow-clear
            :disabled="groupDisabled"
            :loading="loadingOptions"
            :options="groupOptions"
            :placeholder="t('memberManagement.form.placeholders.group')"
            size="large"
          />
        </a-form-item>
        <a-form-item :label="t('memberManagement.form.fields.remark')">
          <a-textarea
            v-model:value="form.remark"
            :auto-size="{ minRows: 1, maxRows: 3 }"
            :maxlength="500"
            :placeholder="t('memberManagement.form.placeholders.remark')"
            size="large"
          />
        </a-form-item>
      </a-form>
    </div>

    <footer class="mfp-footer">
      <a-button :disabled="submitting" size="large" @click="handleCancel">
        {{ t("memberManagement.form.cancel") }}
      </a-button>
      <a-button
        :loading="submitting"
        size="large"
        type="primary"
        @click="handleSubmit"
      >
        {{ t(submitTextKey) }}
      </a-button>
    </footer>
  </section>
</template>

<style scoped lang="less">
.member-form-panel {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-radius: 8px;
  background: var(--dm-bg-container);
}

.mfp-scroll {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.mfp-header {
  padding-bottom: 8px;
}

.mfp-header :deep(.afh-icon) {
  width: 48px;
  height: 48px;
}

.mfp-form {
  width: min(1236px, 100%);
  padding-top: 12px;
}

.mfp-form :deep(.ant-form-item) {
  margin-bottom: 24px;
}

.mfp-form :deep(.ant-form-item-label > label) {
  font-weight: 500;
}

.mfp-footer {
  display: flex;
  flex: 0 0 auto;
  gap: 12px;
  padding: 20px;
  border-top: 1px solid var(--dm-border-2);
  background: var(--dm-bg-container);
}

.mfp-footer :deep(.ant-btn) {
  min-width: 128px;
}
</style>
