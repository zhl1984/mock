<template>
  <main class="login-page">
    <div class="login-bg"></div>
    <div class="login-grid"></div>
    <div class="login-scan"></div>
    <div class="orb orb-primary"></div>
    <div class="orb orb-success"></div>
    <div class="top-line"></div>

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
            :inert="loginMode !== 'sms'"
            :model="smsForm"
            layout="vertical"
            @finish="submitSms"
          >
            <a-form-item name="phone">
              <a-input
                class="login-input"
                type="text"
                inputmode="numeric"
                :value="smsForm.phone"
                :maxlength="11"
                :placeholder="t('login.phonePlaceholder')"
                @keydown="blockNonDigitKey"
                @beforeinput="blockNonDigitBeforeInput"
                @update:value="onPhoneInput"
              >
                <template #prefix>
                  <MobileOutlined />
                </template>
              </a-input>
            </a-form-item>

            <a-form-item name="code">
              <a-input
                class="login-input"
                type="text"
                inputmode="numeric"
                :value="smsForm.code"
                :maxlength="6"
                :placeholder="t('login.codePlaceholder')"
                @keydown="blockNonDigitKey"
                @beforeinput="blockNonDigitBeforeInput"
                @update:value="onCodeInput"
              >
                <template #prefix>
                  <SafetyCertificateOutlined />
                </template>
                <template #suffix>
                  <a-button
                    class="code-button"
                    type="link"
                    html-type="button"
                    :disabled="countdown > 0 || sendingCode"
                    :loading="sendingCode"
                    @click="sendCode"
                  >
                    {{
                      countdown > 0
                        ? t("login.codeCountdown", { seconds: countdown })
                        : t("login.getCode")
                    }}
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
            :inert="loginMode !== 'password'"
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
import { computed, onUnmounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { message } from "ant-design-vue";
import {
  LockOutlined,
  MobileOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";

import { loginApi, loginBySmsCodeApi, sendSmsLoginCodeApi } from "@/api/auth";
import type { LoginPlatform } from "@/api/auth";
import { useUserStore } from "@/stores/user";
import { getPublicImageUrl } from "@/utils/common";
import { isValidMobilePhone } from "@/utils/verify";

const logoSrc = getPublicImageUrl("logo/Logo512.png");
const CODE_PATTERN = /^\d{6}$/;
const CODE_COUNTDOWN_SECONDS = 60;

const router = useRouter();
const route = useRoute();
const { t } = useI18n();
const userStore = useUserStore();
const isAdmin = route.name === "admin-login";

const loginMode = ref<"sms" | "password">("sms");
const switchModeLabel = computed(() =>
  t(loginMode.value === "sms" ? "login.switchToPassword" : "login.switchToSms"),
);
const switchModeIcon = computed(() =>
  loginMode.value === "sms" ? LockOutlined : MobileOutlined,
);

/** 仅切换展示方式并清除旧错误，保留输入和验证码倒计时。 */
function handleSwitchMode(): void {
  // 登录期间保持提交上下文稳定，避免响应对应到另一种表单。
  if (submitting.value) return;
  loginMode.value = loginMode.value === "sms" ? "password" : "sms";
  error.value = "";
}
const loginForm = reactive({
  account: "",
  password: "",
});
const smsForm = reactive({
  phone: "",
  code: "",
});
const error = ref("");
const submitting = ref(false);
const sendingCode = ref(false);
const countdown = ref(0);
let countdownTimer: number | undefined;

const platform = computed<LoginPlatform>(() => (isAdmin ? 2 : 1));

/** 拦截字母、符号等非数字按键，保留退格、方向键和快捷键。 */
function blockNonDigitKey(event: KeyboardEvent) {
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.key.length !== 1
  ) {
    return;
  }
  if (!/^\d$/.test(event.key)) {
    event.preventDefault();
  }
}

/** 拦截粘贴或输入法插入的非数字内容。 */
function blockNonDigitBeforeInput(event: Event) {
  const inputEvent = event as InputEvent;
  if (inputEvent.data != null && /\D/.test(inputEvent.data)) {
    event.preventDefault();
  }
}

/** 只保留手机号中的数字。 */
function onPhoneInput(value: string) {
  smsForm.phone = value.replace(/\D/g, "").slice(0, 11);
}

/** 只保留验证码中的数字。 */
function onCodeInput(value: string) {
  smsForm.code = value.replace(/\D/g, "").slice(0, 6);
}

/** 发送成功后开始 60 秒倒计时，与服务端同一手机号的申请间隔一致。 */
function startCountdown() {
  countdown.value = CODE_COUNTDOWN_SECONDS;
  window.clearInterval(countdownTimer);
  countdownTimer = window.setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0) {
      window.clearInterval(countdownTimer);
      countdownTimer = undefined;
    }
  }, 1000);
}

onUnmounted(() => {
  window.clearInterval(countdownTimer);
});

/** 从未知异常中提取适合登录页展示的错误信息。 */
function getLoginErrorMessage(err: unknown, fallback: string) {
  if (typeof err === "object" && err !== null) {
    const data = err as { msg?: string; message?: string };
    return data.msg || data.message || fallback;
  }

  return fallback;
}

/** 校验并返回安全的站内登录后跳转地址。 */
function getRedirectPath(value: unknown) {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
    ? value
    : "/";
}

/** 提交登录表单，保存用户会话并进入目标业务页面。 */
async function submit() {
  if (!loginForm.account.trim() || !loginForm.password.trim()) {
    error.value = t("login.validation.credentialsRequired");
    return;
  }

  error.value = "";
  submitting.value = true;

  try {
    const result = await loginApi({
      loginName: loginForm.account.trim(),
      loginPassword: loginForm.password,
      platform: platform.value,
    });
    userStore.pwdChangeRequired = result.pwdChangeRequired === true;

    message.success(t("login.feedback.success"));
    await router.replace(getRedirectPath(route.query.redirect));
  } catch (err) {
    userStore.clearSession();
    error.value = getLoginErrorMessage(err, t("login.errors.default"));
  } finally {
    submitting.value = false;
  }
}

/** 校验手机号后发送登录验证码。 */
async function sendCode() {
  const phone = smsForm.phone.trim();
  if (!phone) {
    error.value = t("login.validation.phoneRequired");
    return;
  }
  if (!isValidMobilePhone(phone)) {
    error.value = t("login.validation.phoneInvalid");
    return;
  }
  if (countdown.value > 0 || sendingCode.value) {
    return;
  }

  error.value = "";
  sendingCode.value = true;
  try {
    await sendSmsLoginCodeApi({
      phone,
      platform: platform.value,
    });
    message.success(t("login.feedback.codeSent"));
    startCountdown();
  } catch (err) {
    error.value = getLoginErrorMessage(err, t("login.errors.sendCodeFailed"));
  } finally {
    sendingCode.value = false;
  }
}

/** 使用手机号和验证码登录，成功后进入目标业务页面。 */
async function submitSms() {
  const phone = smsForm.phone.trim();
  const verificationCode = smsForm.code.trim();
  if (!phone || !verificationCode) {
    error.value = !phone
      ? t("login.validation.phoneRequired")
      : t("login.validation.codeRequired");
    return;
  }
  if (!isValidMobilePhone(phone)) {
    error.value = t("login.validation.phoneInvalid");
    return;
  }
  if (!CODE_PATTERN.test(verificationCode)) {
    error.value = t("login.validation.codeInvalid");
    return;
  }

  error.value = "";
  submitting.value = true;
  try {
    await loginBySmsCodeApi({
      phone,
      verificationCode,
      platform: platform.value,
    });
    userStore.pwdChangeRequired = false;
    message.success(t("login.feedback.success"));
    await router.replace(getRedirectPath(route.query.redirect));
  } catch (err) {
    userStore.clearSession();
    error.value = getLoginErrorMessage(err, t("login.errors.smsDefault"));
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped lang="less">
.login-page {
  position: relative;
  min-height: 100vh;
  overflow: hidden;
  color: #0f172a;
  background: #f8fafc;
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
.login-grid,
.login-scan {
  position: absolute;
  inset: 0;
}

.login-bg {
  background:
    radial-gradient(circle at 18% 16%, rgb(37 99 235 / 22%), transparent 28%),
    radial-gradient(circle at 78% 18%, rgb(16 185 129 / 16%), transparent 24%),
    radial-gradient(circle at 50% 88%, rgb(139 92 246 / 14%), transparent 30%),
    linear-gradient(135deg, #f8fafc 0%, #eff6ff 48%, #f8fafc 100%);
}

.login-grid {
  opacity: 0.55;
  background-image:
    linear-gradient(rgb(96 165 250 / 12%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(96 165 250 / 12%) 1px, transparent 1px);
  background-size: 52px 52px;
  animation: grid-flow 18s linear infinite;
}

.login-scan {
  background: linear-gradient(
    115deg,
    transparent 0%,
    rgb(96 165 250 / 16%) 45%,
    transparent 60%
  );
  animation: login-scan 8s ease-in-out infinite;
}

.orb {
  position: absolute;
  border-radius: 999px;
  filter: blur(64px);
}

.orb-primary {
  top: 12%;
  left: -12%;
  width: 288px;
  height: 288px;
  background: rgb(96 165 250 / 35%);
  animation: orb-float 9s ease-in-out infinite;
}

.orb-success {
  right: -10%;
  bottom: 10%;
  width: 320px;
  height: 320px;
  background: rgb(52 211 153 / 26%);
  animation: orb-float-delayed 11s ease-in-out infinite;
}

.top-line {
  position: absolute;
  inset: 0 0 auto;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    rgb(96 165 250 / 70%),
    transparent
  );
}

.form-panel {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  width: 450px;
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

@keyframes grid-flow {
  from {
    transform: translate3d(0, 0, 0);
  }

  to {
    transform: translate3d(52px, 52px, 0);
  }
}

@keyframes login-scan {
  0% {
    opacity: 0;
    transform: translateX(-80%) skew(-12deg);
  }

  18% {
    opacity: 1;
  }

  50% {
    opacity: 0.65;
  }

  100% {
    opacity: 0;
    transform: translateX(90%) skew(-12deg);
  }
}

@keyframes orb-float {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }

  50% {
    transform: translate3d(34px, -26px, 0) scale(1.12);
  }
}

@keyframes orb-float-delayed {
  0%,
  100% {
    transform: translate3d(0, 0, 0) scale(1);
  }

  50% {
    transform: translate3d(-30px, 22px, 0) scale(1.08);
  }
}
</style>
