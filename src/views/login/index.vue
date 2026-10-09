<template>
  <main class="login-page">
    <div class="login-bg"></div>
    <div class="login-grid"></div>

    <section class="form-panel">
      <div class="card-brand">
        <img class="card-logo" :src="logoSrc" alt="" />
        <h1 class="card-title">{{ t("login.platformName") }}</h1>
        <p class="card-subtitle">
          {{ isAdmin ? t("login.adminSubtitle") : t("login.subtitle") }}
        </p>
      </div>

      <div class="login-mode-tabs" role="tablist">
        <button
          class="login-mode-tab"
          :class="{ 'is-active': loginMode === 'verification' }"
          type="button"
          role="tab"
          :aria-selected="loginMode === 'verification'"
          @click="switchLoginMode('verification')"
        >
          {{ t("login.verificationLogin") }}
        </button>
        <button
          class="login-mode-tab"
          :class="{ 'is-active': loginMode === 'password' }"
          type="button"
          role="tab"
          :aria-selected="loginMode === 'password'"
          @click="switchLoginMode('password')"
        >
          {{ t("login.passwordLogin") }}
        </button>
      </div>

      <a-form
        class="login-form"
        :model="loginForm"
        layout="vertical"
        @finish="submit"
      >
        <template v-if="loginMode === 'verification'">
          <a-form-item class="form-field" name="phone">
            <a-input
              v-model:value="loginForm.phone"
              class="login-input"
              :maxlength="11"
              autocomplete="tel"
              :placeholder="t('login.phonePlaceholder')"
            >
              <template #prefix>
                <MobileOutlined />
              </template>
            </a-input>
          </a-form-item>

          <a-form-item class="form-field" name="verificationCode">
            <a-input
              v-model:value="loginForm.verificationCode"
              class="login-input verification-input"
              :maxlength="6"
              autocomplete="one-time-code"
              :placeholder="t('login.verificationCodePlaceholder')"
            >
              <template #prefix>
                <SafetyCertificateOutlined />
              </template>
              <template #suffix>
                <button
                  class="verification-code-button"
                  type="button"
                  :disabled="!canRequestVerificationCode"
                  @click="requestVerificationCode"
                >
                  {{ verificationCodeButtonText }}
                </button>
              </template>
            </a-input>
          </a-form-item>
        </template>

        <template v-else>
          <a-form-item class="form-field" name="account">
            <a-input
              v-model:value="loginForm.account"
              class="login-input"
              :maxlength="100"
              autocomplete="username"
              :placeholder="t('login.accountPlaceholder')"
            >
              <template #prefix>
                <MailOutlined />
              </template>
            </a-input>
          </a-form-item>

          <a-form-item class="form-field" name="password">
            <a-input-password
              v-model:value="loginForm.password"
              class="login-input"
              :maxlength="32"
              autocomplete="current-password"
              :placeholder="t('login.passwordPlaceholder')"
            >
              <template #prefix>
                <LockOutlined />
              </template>
            </a-input-password>
          </a-form-item>
        </template>

        <div :class="['error-message', { 'is-visible': error }]">
          {{ error }}
        </div>

        <a-form-item class="submit-item">
          <a-button
            class="submit-button"
            type="primary"
            html-type="submit"
            block
            :loading="submitting"
          >
            <span>{{ t("login.submit") }}</span>
          </a-button>
        </a-form-item>
      </a-form>
    </section>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import {
  LockOutlined,
  MailOutlined,
  MobileOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons-vue";

import { loginApi } from "@/api/auth";
import { useUserStore } from "@/stores/user";
import { getPublicImageUrl } from "@/utils/common";

type LoginMode = "verification" | "password";

const logoSrc = getPublicImageUrl("logo/Logo512.png");
const router = useRouter();
const route = useRoute();
const { t } = useI18n();
const userStore = useUserStore();
const isAdmin = route.name === "admin-login";

const loginMode = ref<LoginMode>("verification");
const loginForm = reactive({
  account: "",
  password: "",
  phone: "",
  verificationCode: "",
});
const error = ref("");
const submitting = ref(false);
const verificationCodeCountdown = ref(0);
let countdownTimer: ReturnType<typeof setInterval> | undefined;

const hasValidPhone = computed(() => /^1\d{10}$/.test(loginForm.phone.trim()));
const canRequestVerificationCode = computed(
  () => hasValidPhone.value && verificationCodeCountdown.value === 0,
);
const verificationCodeButtonText = computed(() =>
  verificationCodeCountdown.value > 0
    ? t("login.verificationCodeCountdown", {
        seconds: verificationCodeCountdown.value,
      })
    : t("login.getVerificationCode"),
);

/** 从未知异常中提取适合登录页展示的错误信息。 */
function getLoginErrorMessage(err: unknown) {
  if (typeof err === "object" && err !== null) {
    const data = err as { msg?: string; message?: string };
    return data.msg || data.message || t("login.errors.default");
  }

  return t("login.errors.default");
}

/** 校验并返回安全的站内登录后跳转地址。 */
function getRedirectPath(value: unknown) {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
    ? value
    : "/";
}

function switchLoginMode(mode: LoginMode) {
  loginMode.value = mode;
  error.value = "";
}

function requestVerificationCode() {
  if (!canRequestVerificationCode.value) return;

  verificationCodeCountdown.value = 60;
  message.success(t("login.feedback.verificationCodeSent"));
  countdownTimer = setInterval(() => {
    verificationCodeCountdown.value -= 1;
    if (verificationCodeCountdown.value === 0 && countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = undefined;
    }
  }, 1000);
}

/** 提交登录表单，保存用户会话并进入目标业务页面。 */
async function submit() {
  if (loginMode.value === "verification") {
    if (!loginForm.phone.trim() || !loginForm.verificationCode.trim()) {
      error.value = t("login.validation.verificationRequired");
      return;
    }

    if (!import.meta.env.DEV) {
      error.value = t("login.errors.verificationUnavailable");
      return;
    }
  } else if (!loginForm.account.trim() || !loginForm.password.trim()) {
    error.value = t("login.validation.credentialsRequired");
    return;
  }

  error.value = "";
  submitting.value = true;

  try {
    await loginApi({
      loginName: loginForm.account.trim(),
      loginPassword: loginForm.password,
      platform: isAdmin ? 2 : 1,
    });

    message.success(t("login.feedback.success"));
    userStore.setLocalDesignAdmin();
    await router.replace(getRedirectPath(route.query.redirect));
  } catch (err) {
    userStore.clearSession();
    error.value = getLoginErrorMessage(err);
  } finally {
    submitting.value = false;
  }
}

onBeforeUnmount(() => {
  if (countdownTimer) clearInterval(countdownTimer);
});
</script>

<style scoped lang="less">
.login-page {
  position: relative;
  display: grid;
  min-height: 100vh;
  padding: 48px 24px;
  overflow: hidden;
  place-items: center;
  color: #0f172a;
  background: #f3f7ff;
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    "PingFang SC",
    "Microsoft YaHei",
    sans-serif;
}

.login-bg,
.login-grid {
  position: absolute;
  inset: 0;
}

.login-bg {
  background:
    radial-gradient(circle at 4% 6%, rgb(87 130 238 / 16%), transparent 37%),
    radial-gradient(circle at 97% 8%, rgb(53 194 215 / 14%), transparent 34%),
    radial-gradient(
      circle at 50% 100%,
      rgb(113 111 241 / 14%),
      transparent 36%
    ),
    linear-gradient(135deg, #eef4ff 0%, #f2f8ff 52%, #f7faff 100%);
}

.login-grid {
  opacity: 0.55;
  background-image:
    linear-gradient(rgb(96 165 250 / 12%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(96 165 250 / 12%) 1px, transparent 1px);
  background-size: 52px 52px;
}

.form-panel {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(450px, 100%);
  min-height: 548px;
  border: 1px solid rgb(255 255 255 / 70%);
  border-radius: 11px;
  background: rgb(255 255 255 / 88%);
  box-shadow: 0 20px 50px rgb(54 97 191 / 15%);
  backdrop-filter: blur(28px);
}

.card-brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin-top: 38px;
}

.card-logo {
  display: block;
  width: 74px;
  height: 74px;
}

.card-title {
  margin: 18px 0 0;
  font-size: 28px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0;
}

.card-subtitle {
  margin: 10px 0 0;
  padding: 8px;
  color: #94a3b8;
  font-size: 14px;
  font-weight: 400;
  line-height: 1;
}

.login-mode-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 3px 40px 0;
  border-bottom: 1px solid #e2e8f0;
}

.login-mode-tab {
  position: relative;
  height: 51px;
  padding: 0;
  color: #94a3b8;
  font: inherit;
  font-size: 16px;
  font-weight: 600;
  line-height: 51px;
  text-align: center;
  background: transparent;
  border: 0;
  border-radius: 0;
  cursor: pointer;
}

.login-mode-tab::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  content: "";
  background: transparent;
}

.login-mode-tab.is-active {
  color: #2563eb;
}

.login-mode-tab.is-active::after {
  background: #2563eb;
}

.login-mode-tab:focus-visible {
  outline: 2px solid #93c5fd;
  outline-offset: -2px;
}

.login-form {
  padding: 24px 40px 42px;
}

.login-form :deep(.ant-form-item) {
  margin-bottom: 16px;
}

.login-form :deep(.login-input.ant-input-affix-wrapper) {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 52px;
  padding: 10px 12px 10px 18px;
  font-size: 16px;
  background: rgb(255 255 255 / 72%);
  border: 1px solid #cfe1ff;
  border-radius: 8px;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.login-form :deep(.login-input.ant-input-affix-wrapper:hover),
.login-form :deep(.login-input.ant-input-affix-wrapper-focused) {
  border-color: #60a5fa;
  box-shadow: 0 0 0 2px rgb(37 99 235 / 8%);
}

.login-form :deep(.ant-input-prefix) {
  margin-right: 4px;
}

.login-form :deep(.ant-input-prefix .anticon),
.login-form :deep(.ant-input-suffix .anticon) {
  color: #2875f5;
}

.login-form :deep(.ant-input-suffix .anticon) {
  font-size: 18px;
}

.login-form :deep(.login-input .ant-input) {
  width: 100%;
  min-width: 0;
  padding: 0;
  color: #0f172a;
  font-size: 14px;
  background: transparent;
  border: 0;
  outline: 0;
}

.login-form :deep(.login-input .ant-input::placeholder) {
  color: #94a3b8;
}

.login-form :deep(.ant-input-password-icon:hover) {
  color: #2563eb;
}

.verification-code-button {
  min-width: 86px;
  padding: 0 0 0 12px;
  color: #2563eb;
  font: inherit;
  font-size: 14px;
  line-height: 28px;
  white-space: nowrap;
  background: transparent;
  border: 0;
  cursor: pointer;
}

.verification-code-button:disabled {
  color: #2563eb;
  cursor: not-allowed;
}

.verification-code-button:focus-visible {
  outline: 2px solid #93c5fd;
  outline-offset: 2px;
}

.error-message {
  min-height: 18px;
  margin: -4px 0 2px 2px;
  color: #ef4444;
  font-size: 12px;
  line-height: 18px;
  visibility: hidden;
}

.error-message.is-visible {
  visibility: visible;
}

.login-form :deep(.submit-item) {
  margin-top: 20px;
  margin-bottom: 0;
}

.submit-button {
  width: 100%;
  height: 50px;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  background: linear-gradient(90deg, #2863ed 0%, #4c7bf0 100%);
  border: 0;
  border-radius: 8px;
  box-shadow: 0 18px 42px rgb(37 99 235 / 25%);
}

.submit-button:hover,
.submit-button:focus {
  background: linear-gradient(90deg, #1d55dc 0%, #3e6ee3 100%);
}

@media (max-width: 520px) {
  .login-page {
    padding: 24px 16px;
    overflow-y: auto;
  }

  .form-panel {
    min-height: 0;
  }

  .card-brand {
    margin-top: 32px;
  }

  .card-logo {
    width: 64px;
    height: 64px;
  }

  .card-title {
    font-size: 24px;
  }

  .login-mode-tabs {
    margin-right: 24px;
    margin-left: 24px;
  }

  .login-form {
    padding: 24px;
  }
}
</style>
