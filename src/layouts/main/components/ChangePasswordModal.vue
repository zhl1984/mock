<script setup lang="ts">
import { reactive, ref, watch } from "vue";
import { LockOutlined } from "@ant-design/icons-vue";
import { message } from "ant-design-vue";
import type { FormInstance, Rule } from "ant-design-vue/es/form";
import { useI18n } from "vue-i18n";

import { changeOwnPasswordApi } from "@/api/auth";
import { toLogin } from "@/router";
import { useUserStore } from "@/stores/user";
import { getPasswordFormatResult } from "@/utils/verify";

const open = defineModel<boolean>("open", { required: true });
const props = withDefaults(
  defineProps<{
    subTitle?: string;
    cancelable?: boolean;
  }>(),
  {
    subTitle: "更新当前账号的登录密码",
    cancelable: true,
  },
);

const { t } = useI18n();
const userStore = useUserStore();
const formRef = ref<FormInstance>();
const submitting = ref(false);
const form = reactive({
  oldPassword: "",
  newPassword: "",
  confirmPassword: "",
});

const rules: Record<string, Rule[]> = {
  oldPassword: [
    {
      required: true,
      message: t("login.changePassword.validation.oldPassword.required"),
    },
  ],
  newPassword: [
    {
      required: true,
      message: t("login.changePassword.validation.newPassword.required"),
    },
    {
      validator: async (_rule, value: string) => {
        if (!value) {
          return;
        }
        const reason = getPasswordFormatResult(value);
        if (reason) {
          throw new Error(
            t(`login.changePassword.validation.newPassword.${reason}`),
          );
        }
      },
    },
  ],
  confirmPassword: [
    {
      required: true,
      message: t("login.changePassword.validation.confirmPassword.required"),
    },
    {
      validator: async (_rule, value: string) => {
        if (!value || value === form.newPassword) {
          return;
        }
        throw new Error(
          t("login.changePassword.validation.confirmPassword.mismatch"),
        );
      },
    },
  ],
};

/** 打开弹窗时清空上一次填写的密码。 */
function resetForm() {
  form.oldPassword = "";
  form.newPassword = "";
  form.confirmPassword = "";
  formRef.value?.clearValidate();
}

watch(open, (visible) => {
  if (visible) {
    resetForm();
  }
});

/** 新密码变化后，已填写的确认密码需要重新比对。 */
watch(
  () => form.newPassword,
  () => {
    if (form.confirmPassword) {
      void formRef.value?.validateFields(["confirmPassword"]);
    }
  },
);

function close() {
  if (!props.cancelable) {
    return;
  }
  open.value = false;
}

/** 校验通过后提交改密；成功后服务端会清除登录态，需要回到登录页。 */
async function submit() {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  submitting.value = true;
  try {
    await changeOwnPasswordApi({
      oldPassword: form.oldPassword,
      newPassword: form.newPassword,
      confirmPassword: form.confirmPassword,
    });
    userStore.clearSession();
    message.success(t("login.changePassword.success"));
    open.value = false;
    await toLogin();
  } catch (error) {
    message.error(
      error instanceof Error ? error.message : t("login.changePassword.failed"),
    );
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <a-modal
    :open="open"
    class="form-modal"
    centered
    :closable="props.cancelable"
    :keyboard="props.cancelable"
    :confirm-loading="submitting"
    :ok-text="t('login.changePassword.submit')"
    :cancel-text="t('common.cancel')"
    :cancel-button-props="
      props.cancelable ? undefined : { style: { display: 'none' } }
    "
    :mask-closable="false"
    :mask-style="{ backgroundColor: 'var(--dm-bg-mask)' }"
    @ok="submit"
    @cancel="close"
  >
    <template #title>
      <DmAppFormHeader mode="update">
        <template #icon>
          <LockOutlined />
        </template>
        <template #title>{{ t("login.changePassword.title") }}</template>
        <template #subtitle>{{ props.subTitle }}</template>
      </DmAppFormHeader>
    </template>
    <a-form
      ref="formRef"
      :model="form"
      :rules="rules"
      layout="vertical"
      autocomplete="off"
    >
      <a-form-item
        name="oldPassword"
        :label="t('login.changePassword.oldPassword')"
      >
        <a-input-password
          v-model:value="form.oldPassword"
          autocomplete="current-password"
          :placeholder="t('login.changePassword.oldPasswordPlaceholder')"
        />
      </a-form-item>
      <a-form-item
        name="newPassword"
        :label="t('login.changePassword.newPassword')"
      >
        <a-input-password
          v-model:value="form.newPassword"
          autocomplete="new-password"
          :maxlength="32"
          :placeholder="t('login.changePassword.newPasswordPlaceholder')"
        />
      </a-form-item>
      <a-form-item
        name="confirmPassword"
        :label="t('login.changePassword.confirmPassword')"
      >
        <a-input-password
          v-model:value="form.confirmPassword"
          autocomplete="new-password"
          :maxlength="32"
          :placeholder="t('login.changePassword.confirmPasswordPlaceholder')"
        />
      </a-form-item>
    </a-form>
  </a-modal>
</template>
