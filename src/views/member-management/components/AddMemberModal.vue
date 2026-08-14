<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { FormInstance } from "ant-design-vue";
import { memberGroups, roles, type RoleKey } from "../data";

export interface AddMemberForm {
  account: string;
  email: string;
  group: string;
  name: string;
  password: string;
  phone: string;
  role: RoleKey;
  responsibility: string;
}

const props = defineProps<{ open: boolean; defaultRole: RoleKey }>();
const emit = defineEmits<{
  (event: "update:open", value: boolean): void;
  (event: "submit", value: AddMemberForm): void;
}>();
const { t } = useI18n();
const formRef = ref<FormInstance>();
const form = reactive<AddMemberForm>({
  name: "",
  account: "",
  phone: "",
  email: "",
  password: "",
  group: "",
  role: props.defaultRole,
  responsibility: "",
});
const roleOptions = computed(() =>
  roles.map((role) => ({
    value: role.key,
    label: t(`memberManagement.roles.${role.key}.name`),
  })),
);
const groupOptions = memberGroups.map((group) => ({
  value: group,
  label: group,
}));

/** 将当前角色同步为新增成员的默认角色，避免打开弹窗时沿用旧值。 */
watch(
  () => props.defaultRole,
  (role) => {
    form.role = role;
  },
);

/** 重置弹窗表单，确保每次打开均从空白录入状态开始。 */
watch(
  () => props.open,
  (open) => {
    if (!open) return;
    Object.assign(form, {
      name: "",
      account: "",
      phone: "",
      email: "",
      password: "",
      group: "",
      role: props.defaultRole,
      responsibility: "",
    });
  },
);

/** 校验并向页面提交表单，实际持久化由后续 API 接入负责。 */
async function handleSubmit(): Promise<void> {
  await formRef.value?.validate();
  emit("submit", { ...form });
  emit("update:open", false);
}

/** 关闭弹窗而不提交当前输入。 */
function handleCancel(): void {
  emit("update:open", false);
}
</script>

<template>
  <a-modal
    :open="props.open"
    :title="t('memberManagement.modal.title')"
    :ok-text="t('memberManagement.modal.confirm')"
    :cancel-text="t('memberManagement.modal.cancel')"
    width="760px"
    centered
    destroy-on-close
    class="add-member-modal"
    @ok="handleSubmit"
    @cancel="handleCancel"
  >
    <p class="modal-description">
      {{ t("memberManagement.modal.description") }}
    </p>
    <a-form ref="formRef" layout="vertical" :model="form" class="member-form">
      <a-form-item
        :label="t('memberManagement.modal.name')"
        name="name"
        :rules="[
          { required: true, message: t('memberManagement.modal.requiredName') },
        ]"
        ><a-input
          v-model:value="form.name"
          size="large"
          :placeholder="t('memberManagement.modal.namePlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.account')"
        name="account"
        :rules="[
          {
            required: true,
            message: t('memberManagement.modal.requiredAccount'),
          },
        ]"
        ><a-input
          v-model:value="form.account"
          size="large"
          :placeholder="t('memberManagement.modal.accountPlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.phone')"
        name="phone"
        :rules="[
          {
            required: true,
            message: t('memberManagement.modal.requiredPhone'),
          },
        ]"
        ><a-input
          v-model:value="form.phone"
          size="large"
          :placeholder="t('memberManagement.modal.phonePlaceholder')"
      /></a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.email')"
        name="email"
        :rules="[
          {
            required: true,
            type: 'email',
            message: t('memberManagement.modal.requiredEmail'),
          },
        ]"
        ><a-input
          v-model:value="form.email"
          size="large"
          placeholder="name@example.com"
      /></a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.password')"
        name="password"
        :rules="[
          {
            required: true,
            min: 8,
            message: t('memberManagement.modal.requiredPassword'),
          },
        ]"
        ><a-input-password
          v-model:value="form.password"
          autocomplete="new-password"
          size="large"
          :placeholder="t('memberManagement.modal.passwordPlaceholder')"
      /></a-form-item>
      <a-form-item :label="t('memberManagement.modal.group')"
        ><a-select
          v-model:value="form.group"
          allow-clear
          size="large"
          :placeholder="t('memberManagement.modal.groupPlaceholder')"
          class="full-width"
          :options="groupOptions"
      /></a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.role')"
        name="role"
        :rules="[
          { required: true, message: t('memberManagement.modal.requiredRole') },
        ]"
        class="form-full"
        ><a-select
          v-model:value="form.role"
          size="large"
          :options="roleOptions"
          class="full-width"
      /></a-form-item>
      <a-form-item
        :label="t('memberManagement.modal.responsibility')"
        class="form-full"
        ><a-textarea
          v-model:value="form.responsibility"
          :rows="4"
          :placeholder="t('memberManagement.modal.responsibilityPlaceholder')"
      /></a-form-item>
    </a-form>
  </a-modal>
</template>

<style scoped lang="less">
.modal-description {
  margin: 0 0 14px;
  color: var(--dm-text-2);
}
.member-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}
.form-full {
  grid-column: 1 / -1;
}
.full-width {
  width: 100%;
}
.member-form :deep(.ant-form-item) {
  margin-bottom: 16px;
}
@media (max-width: 720px) {
  .member-form {
    grid-template-columns: 1fr;
  }
  .form-full {
    grid-column: auto;
  }
}
</style>
