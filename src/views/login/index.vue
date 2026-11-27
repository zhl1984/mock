<template>
  <main class="login-page">
    <LoginParticleBackground />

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
              inputmode="numeric"
              :aria-label="t('login.phonePlaceholder')"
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
              inputmode="numeric"
              :aria-label="t('login.verificationCodePlaceholder')"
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
              :aria-label="t('login.accountLabel')"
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
              :aria-label="t('login.passwordLabel')"
              :placeholder="t('login.passwordPlaceholder')"
            >
              <template #prefix>
                <LockOutlined />
              </template>
            </a-input-password>
          </a-form-item>
        </template>

        <div v-if="error" class="error-message" role="alert">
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
    <footer class="login-copyright">{{ t("login.copyright") }}</footer>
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

import {
  loginApi,
  loginWithVerificationCodeApi,
  requestVerificationCodeApi,
} from "@/api/auth";
import { useUserStore } from "@/stores/user";
import { getPublicImageUrl } from "@/utils/common";
import LoginParticleBackground from "./LoginParticleBackground.vue";

type LoginMode = "verification" | "password";

const logoSrc = getPublicImageUrl("logo/Logo512.png");
const router = useRouter();
const route = useRoute();
const { t } = useI18n();
const userStore = useUserStore();
const isAdmin = route.name === "admin-login";

// UI 设计入口默认提供可用账号，无需手动输入。
const loginMode = ref<LoginMode>("password");
const loginForm = reactive({
  account: "admin",
  password: "demo123456",
  phone: "13800138000",
  verificationCode: "999999",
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

/** 模拟获取验证码，只有演示账号对应的手机号进入倒计时。 */
async function requestVerificationCode() {
  if (!canRequestVerificationCode.value) return;

  try {
    await requestVerificationCodeApi(loginForm.phone);
    error.value = "";
  } catch (cause) {
    error.value = getLoginErrorMessage(cause);
    return;
  }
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
  if (submitting.value) return;
  if (loginMode.value === "verification") {
    if (!loginForm.phone.trim() || !loginForm.verificationCode.trim()) {
      error.value = t("login.validation.verificationRequired");
      return;
    }
  } else if (!loginForm.account.trim() || !loginForm.password.trim()) {
    error.value = t("login.validation.credentialsRequired");
    return;
  }

  error.value = "";
  submitting.value = true;

  try {
    const platform = isAdmin ? 2 : 1;
    const result =
      loginMode.value === "verification"
        ? await loginWithVerificationCodeApi(
            loginForm.phone,
            loginForm.verificationCode,
            platform,
          )
        : await loginApi({
            loginName: loginForm.account.trim(),
            loginPassword: loginForm.password,
            platform,
          });

    message.success(t("login.feedback.success"));
    if (result.user) userStore.setUser(result.user);
    // 路由模块加载失败不能撤销已成功建立的登录会话。
    try {
      await router.replace(getRedirectPath(route.query.redirect));
    } catch (navigationError) {
      error.value = getLoginErrorMessage(navigationError);
    }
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
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 56px 24px 40px;
  overflow: hidden;
  color: #18181b;
  background:
    radial-gradient(
      ellipse 62% 62% at 8% 12%,
      rgb(214 229 253 / 72%),
      transparent 68%
    ),
    radial-gradient(
      ellipse 58% 58% at 92% 16%,
      rgb(200 236 236 / 90%),
      transparent 68%
    ),
    radial-gradient(
      ellipse 60% 56% at 92% 88%,
      rgb(205 240 233 / 88%),
      transparent 70%
    ),
    radial-gradient(
      ellipse 54% 50% at 6% 90%,
      rgb(222 235 255 / 68%),
      transparent 70%
    ),
    linear-gradient(135deg, #eaf1ff 0%, #f6faff 50%, #eef9f7 100%);
  font-family:
    -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
    "Microsoft YaHei", sans-serif;
}

.form-panel {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  width: min(420px, 100%);
  padding: 42px 40px 34px;
  border: 1px solid rgb(226 232 240 / 90%);
  border-radius: 16px;
  background: #fff;
  box-shadow:
    0 24px 60px rgb(30 58 138 / 14%),
    0 6px 18px rgb(30 58 138 / 7%);
}

.card-brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.card-logo {
  display: block;
  width: 64px;
  height: 64px;
  margin-bottom: 20px;
  object-fit: contain;
}

.card-title {
  margin: 0;
  font-size: 0.21rem;
  font-weight: 700;
  line-height: 1.45;
}

.card-subtitle {
  margin: 9px 0 0;
  color: #94a3b8;
  font-size: 0.13rem;
  font-weight: 400;
}

.login-mode-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 30px;
  border-bottom: 1px solid #e4e4e7;
}

.login-mode-tab {
  position: relative;
  padding: 12px 0 13px;
  color: #71717a;
  font: inherit;
  font-size: 0.14rem;
  text-align: center;
  background: transparent;
  border: 0;
  border-radius: 0;
  cursor: pointer;
  transition: color 0.25s ease;
}

.login-mode-tab::after {
  position: absolute;
  right: 24%;
  bottom: -1px;
  left: 24%;
  height: 2px;
  content: "";
  background: transparent;
  border-radius: 2px;
}

.login-mode-tab:hover,
.login-mode-tab.is-active {
  color: #2563eb;
}

.login-mode-tab.is-active {
  font-weight: 600;
}

.login-mode-tab.is-active::after {
  background: linear-gradient(90deg, #1d4ed8, #3b82f6);
}

.login-mode-tab:focus-visible {
  outline: 2px solid #93c5fd;
  outline-offset: -2px;
}

.login-form {
  padding-top: 24px;
}

.login-form :deep(.ant-form-item) {
  margin-bottom: 14px;
}

.login-form :deep(.login-input.ant-input-affix-wrapper) {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  padding: 0 14px;
  font-size: 0.16rem;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.login-form :deep(.login-input.ant-input-affix-wrapper:hover),
.login-form :deep(.login-input.ant-input-affix-wrapper-focused) {
  border-color: #3b82f6;
  box-shadow: 0 0 0 3px rgb(59 130 246 / 10%);
}

.login-form :deep(.ant-input-prefix) {
  margin-right: 0;
}

.login-form :deep(.ant-input-prefix .anticon),
.login-form :deep(.ant-input-suffix .anticon) {
  color: #94a3b8;
}

.login-form :deep(.ant-input-suffix .anticon) {
  font-size: 0.17rem;
}

.login-form :deep(.login-input .ant-input) {
  width: 100%;
  min-width: 0;
  padding: 0;
  color: #18181b;
  font-size: 0.13rem;
  background: transparent;
  border: 0;
  outline: 0;
}

.login-form :deep(.login-input .ant-input::placeholder) {
  color: #a1a1aa;
}

.login-form :deep(.ant-input-password-icon:hover) {
  color: #2563eb;
}

.verification-code-button {
  padding: 4px 2px;
  color: #2563eb;
  font: inherit;
  font-size: 0.13rem;
  line-height: 28px;
  white-space: nowrap;
  background: transparent;
  border: 0;
  cursor: pointer;
}

.verification-code-button:disabled {
  color: #94a3b8;
  cursor: not-allowed;
}

.verification-code-button:focus-visible {
  outline: 2px solid #93c5fd;
  outline-offset: 2px;
}

.error-message {
  margin: -4px 0 2px 2px;
  color: #ef4444;
  font-size: 0.12rem;
  line-height: 18px;
}

.login-form :deep(.submit-item) {
  margin-top: 24px;
  margin-bottom: 0;
}

.submit-button {
  width: 100%;
  height: 44px;
  color: #fff;
  font-size: 0.15rem;
  font-weight: 600;
  background: linear-gradient(90deg, #1d4ed8, #2563eb 55%, #3b82f6);
  border: 0;
  border-radius: 8px;
  box-shadow: 0 10px 24px rgb(37 99 235 / 26%);
  transition:
    transform 0.2s ease,
    filter 0.2s ease,
    box-shadow 0.2s ease;
}

.submit-button:not(:disabled):hover {
  background: linear-gradient(90deg, #1d4ed8, #2563eb 55%, #3b82f6);
  transform: translateY(-2px);
  filter: brightness(1.06);
  box-shadow: 0 14px 30px rgb(37 99 235 / 34%);
}

.submit-button:not(:disabled):active {
  transform: translateY(0);
}

.login-copyright {
  position: relative;
  margin-top: 28px;
  color: #94a3b8;
  font-size: 0.12rem;
  text-align: center;
  pointer-events: none;
}

@media (max-width: 480px) {
  .login-page {
    padding: 40px 18px 30px;
  }

  .form-panel {
    padding: 34px 24px 28px;
  }

  .card-title {
    font-size: 0.18rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-mode-tab,
  .login-form :deep(.login-input.ant-input-affix-wrapper),
  .submit-button {
    transition: none;
  }
  .submit-button:not(:disabled):hover {
    transform: none;
  }
}
</style>
