<script setup lang="ts">
import { useI18n } from "vue-i18n";

import { useUserStore } from "@/stores/user";

const { t } = useI18n();
const userStore = useUserStore();

/** 确认后关闭本次默认密码提示。 */
function handleGoChange() {
  userStore.pwdChangeRequired = false;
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
