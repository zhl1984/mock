<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import { useUserStore } from "@/stores/user";

import ChangePasswordModal from "./ChangePasswordModal.vue";

const { t } = useI18n();
const userStore = useUserStore();
const changePasswordOpen = ref(false);

/** 关闭默认密码提示，并打开修改密码表单。 */
function handleGoChange() {
  userStore.pwdChangeRequired = false;
  changePasswordOpen.value = true;
}
</script>

<template>
  <a-modal
    :open="userStore.pwdChangeRequired"
    :title="t('login.defaultPassword.title')"
    :closable="false"
    :keyboard="false"
    :mask-closable="false"
    :mask-style="{ backgroundColor: 'var(--dm-bg-mask)' }"
    :footer="null"
    centered
  >
    <p class="default-password-modal__content">
      {{ t("login.defaultPassword.content") }}
    </p>
    <div class="default-password-modal__footer">
      <a-button type="primary" @click="handleGoChange">
        {{ t("login.defaultPassword.action") }}
      </a-button>
    </div>
  </a-modal>
  <ChangePasswordModal
    v-model:open="changePasswordOpen"
    :sub-title="t('login.changePassword.adminSubtitle')"
    :cancelable="false"
  />
</template>

<style scoped lang="less">
.default-password-modal__content {
  margin: 0;
  color: var(--dm-text);
  line-height: 1.6;
}

.default-password-modal__footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 24px;
}
</style>
