<template>
  <main class="login-page">
    <LoginCloudBackground />
    <LoginParticleBackground />

    <section class="form-panel">
      <button
        class="lp-mode-switch"
        type="button"
        :aria-label="switchModeLabel"
        :disabled="submitting"
        @click="handleSwitchMode"
      >
        <component :is="switchModeIcon" class="lp-mode-icon" />
      </button>
      <div class="card-brand">
        <img class="card-logo" :src="logoSrc" alt="" />
        <h1 class="card-title">{{ t("login.platformName") }}</h1>
        <p class="card-subtitle">
          {{ isAdmin ? t("login.adminSubtitle") : t("login.subtitle") }}
        </p>
      </div>
      <div class="login-form-viewport">
        <div
          class="login-form-track"
          :class="{ 'is-password': loginMode === 'password' }"
        >
          <a-form
            class="login-form"
            :inert="loginMode !== 'verification' || undefined"
            :model="loginForm"
            layout="vertical"
            @finish="submit"
          >
            <a-form-item name="phone">
              <a-input
                v-model:value="loginForm.phone"
                class="login-input"
                type="text"
                inputmode="numeric"
                autocomplete="tel"
                :maxlength="11"
                :placeholder="t('login.phonePlaceholder')"
              >
                <template #prefix>
                  <MobileOutlined />
                </template>
              </a-input>
            </a-form-item>

            <a-form-item name="verificationCode">
              <a-input
                v-model:value="loginForm.verificationCode"
                class="login-input"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                :maxlength="6"
                :placeholder="t('login.verificationCodePlaceholder')"
              >
                <template #prefix>
                  <SafetyCertificateOutlined />
                </template>
                <template #suffix>
                  <a-button
                    class="code-button"
                    type="link"
                    html-type="button"
                    :disabled="!canRequestVerificationCode"
                    @click="requestVerificationCode"
                  >
                    {{ verificationCodeButtonText }}
                  </a-button>
                </template>
              </a-input>
            </a-form-item>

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
                <span class="button-shine"></span>
                <span>{{ t("login.submit") }}</span>
              </a-button>
            </a-form-item>
          </a-form>

          <a-form
            class="login-form"
            :inert="loginMode !== 'password' || undefined"
            :model="loginForm"
            layout="vertical"
            @finish="submit"
          >
            <a-form-item
              class="form-field"
              :label="t('login.accountLabel')"
              name="account"
            >
              <a-input
                v-model:value="loginForm.account"
                autocomplete="username"
                class="login-input"
                :maxlength="100"
                :placeholder="t('login.accountPlaceholder')"
              >
                <template #prefix>
                  <UserOutlined />
                </template>
              </a-input>
            </a-form-item>

            <a-form-item
              class="form-field"
              :label="t('login.passwordLabel')"
              name="password"
            >
              <a-input-password
                v-model:value="loginForm.password"
                autocomplete="current-password"
                class="login-input"
                :maxlength="32"
                :placeholder="t('login.passwordPlaceholder')"
              >
                <template #prefix>
                  <LockOutlined />
                </template>
              </a-input-password>
            </a-form-item>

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
                <span class="button-shine"></span>
                <span>{{ t("login.submit") }}</span>
              </a-button>
            </a-form-item>
          </a-form>
        </div>
      </div>
    </section>
    <footer class="login-footer">
      <div>{{ t("login.copyright") }}</div>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import {
  LockOutlined,
  MobileOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";

import LoginCloudBackground from "./components/LoginCloudBackground.vue";
import LoginParticleBackground from "./components/LoginParticleBackground.vue";

import {
  loginApi,
  loginWithVerificationCodeApi,
  requestVerificationCodeApi,
} from "@/api/auth";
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
const switchModeLabel = computed(() =>
  t(
    loginMode.value === "verification"
      ? "login.switchToPassword"
      : "login.switchToSms",
  ),
);
const switchModeIcon = computed(() =>
  loginMode.value === "verification" ? LockOutlined : MobileOutlined,
);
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

/** 切换登录方式，保留输入和验证码倒计时。 */
function handleSwitchMode() {
  if (submitting.value) return;
  loginMode.value =
    loginMode.value === "verification" ? "password" : "verification";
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
  min-height: 100vh;
  overflow: hidden;
  color: #0f172a;
  background: #f3f8ff;
  font-family:
    Inter,
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    "PingFang SC",
    "Microsoft YaHei",
    sans-serif;
}

.form-panel {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  width: min(450px, calc(100% - 32px));
  // height: 480px;
  border-radius: 10px;
  background: rgb(255 255 255 / 82%);
  box-shadow: 0 18px 48px rgb(37 99 235 / 14%);
  backdrop-filter: blur(40px);
}

.login-footer {
  position: absolute;
  right: 0;
  bottom: 24px;
  left: 0;
  z-index: 20;
  font-size: 12px;
  color: #64748b;
  text-align: center;
}

.card-brand {
  margin-top: 38px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  // text-align: center;
}

.card-logo {
  width: 74px;
  height: 74px;
  display: block;
}

.card-title {
  margin-top: 18px;
  font-size: 28px;
  line-height: 1em;
  font-weight: 600;
}

.card-subtitle {
  margin-top: 10px;
  padding: 8px;
  color: var(--dm-text-3);
  font-size: 14px;
  line-height: 1em;
  font-weight: 400;
}

.lp-mode-switch {
  position: absolute;
  top: 16px;
  right: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--dm-border-2);
  border-radius: 50%;
  /* 独立的轻量圆形入口，颜色跟随主题且不裁切图标。 */
  background: var(--dm-fill-4);
  color: var(--dm-text-2);
  cursor: pointer;
  transition:
    background-color 0.2s ease,
    color 0.2s ease;
}
.lp-mode-switch:hover,
.lp-mode-switch:focus-visible {
  color: var(--dm-primary);
  background: var(--dm-item-hover-bg);
}
.lp-mode-switch:focus-visible {
  outline: 2px solid var(--dm-primary);
  outline-offset: -3px;
}
.lp-mode-switch:disabled {
  cursor: wait;
  opacity: 0.6;
}
.lp-mode-icon {
  font-size: 0.16rem;
  /* 仅放大图标，保持圆形按钮尺寸和点击区域稳定。 */
  transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
}
.lp-mode-switch:not(:disabled):hover .lp-mode-icon,
.lp-mode-switch:not(:disabled):focus-visible .lp-mode-icon {
  transform: scale(1.15);
}
.lp-mode-heading {
  margin: 8px 40px 0;
  padding: 12px 0 14px;
  border-bottom: 1px solid var(--dm-border-2);
  color: var(--dm-primary);
  font-weight: 600;
}

.login-form-viewport {
  overflow: hidden;
}

.login-form-track {
  display: flex;
  width: 200%;
  transform: translate3d(0, 0, 0);
  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.login-form-track.is-password {
  transform: translate3d(-50%, 0, 0);
}

.login-form {
  flex: none;
  width: 50%;
  padding: 30px 40px;
}

@media (prefers-reduced-motion: reduce) {
  .lp-mode-icon {
    transition: none;
  }
  .lp-mode-switch:not(:disabled):hover .lp-mode-icon,
  .lp-mode-switch:not(:disabled):focus-visible .lp-mode-icon {
    transform: none;
  }
  .login-form-track {
    transition: none;
  }
}

.login-form :deep(.ant-form-item) {
  margin-bottom: 16px;
}

.login-form :deep(.ant-form-item-label) {
  display: none;
}

.login-form :deep(.ant-form-item-label > label) {
  height: auto;
  font-size: 13px;
  // font-weight: 500;
  color: #64748b;
}

.login-form :deep(.ant-form-item-label > label::after) {
  display: none;
}

.login-form :deep(.login-input.ant-input-affix-wrapper) {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 52px;
  padding: 10px;
  font-size: 16px;
  background: rgb(255 255 255 / 72%);
  border: 1px solid #dbeafe;
  border-radius: 8px;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.login-form :deep(.ant-input-prefix .anticon) {
  color: var(--dm-primary);
}

.login-form :deep(.ant-input-suffix .anticon) {
  font-size: 20px;
  color: var(--dm-primary);
}

.login-form :deep(.login-input .ant-input) {
  width: 100%;
  min-width: 0;
  font-size: 14px;
  color: #0f172a;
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

.code-button.ant-btn-link {
  height: auto;
  padding: 0;
  font-size: 14px;
  color: #2563eb;
}

.code-button.ant-btn-link:disabled {
  color: #94a3b8;
}

.error-message {
  min-height: 18px;
  margin-bottom: 8px;
  line-height: 18px;
  font-size: 12px;
  color: #ef4444;
  visibility: hidden;
}

.error-message.is-visible {
  visibility: visible;
}

.submit-button {
  margin-top: 8px;
  width: 100%;
  height: 50px;
  font-size: 16px;
  font-weight: 600;
  color: #fff;
  background: #2563eb;
  border-radius: 8px;
  box-shadow: 0 18px 42px rgb(37 99 235 / 32%);
}

.button-shine {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent,
    rgb(255 255 255 / 25%),
    transparent
  );
  transform: translateX(-100%);
  transition: transform 0.7s ease;
}

.submit-button:hover .button-shine {
  transform: translateX(100%);
}

.submit-button > span:not(.button-shine),
.submit-button .anticon {
  position: relative;
}
</style>
