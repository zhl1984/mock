<template>
  <main :class="['login-page', { 'is-dark': isDark }]">
    <div class="login-bg"></div>
    <div class="login-grid"></div>
    <div class="login-scan"></div>
    <div class="orb orb-primary"></div>
    <div class="orb orb-success"></div>
    <div class="top-line"></div>

    <div class="page-brand">
      <img class="page-logo" src="@/assets/images/logo.png" alt="" />
      <span>{{ t("login.platformName") }}</span>
    </div>

    <div class="login-shell">
      <section class="form-panel">
        <div class="login-card">
          <div class="form-heading">
            <h2 :class="['login-title', loginTitleClass]">
              {{ t("login.title") }}
            </h2>
          </div>

          <a-form
            class="login-form"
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
                class="login-input input-primary"
                :maxlength="100"
                :placeholder="t('login.accountPlaceholder')"
              >
                <template #prefix>
                  <MailOutlined />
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
                class="login-input input-success"
                :maxlength="32"
                :placeholder="t('login.passwordPlaceholder')"
              >
                <template #prefix>
                  <LockOutlined />
                </template>
              </a-input-password>
            </a-form-item>

            <div v-if="error" class="error-message">{{ error }}</div>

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
      </section>
    </div>
    <footer class="login-footer">
      <div>{{ t("login.copyright") }}</div>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { storeToRefs } from "pinia";

import { loginApi } from "@/api/auth";
import { useThemeStore } from "@/stores/theme";
import { useUserStore } from "@/stores/user";
import { LockOutlined, MailOutlined } from "@ant-design/icons-vue";

const router = useRouter();
const route = useRoute();
const { locale, t } = useI18n();
const themeStore = useThemeStore();
const userStore = useUserStore();
const { isDark } = storeToRefs(themeStore);
const loginTitleClass = computed(() =>
  locale.value.startsWith("zh") ? "login-title--zh" : "",
);

const loginForm = reactive({
  account: "",
  password: "",
});
const error = ref("");
const submitting = ref(false);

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

/** 提交登录表单，保存用户会话并进入目标业务页面。 */
async function submit() {
  if (!loginForm.account.trim() || !loginForm.password.trim()) {
    error.value = t("login.validation.credentialsRequired");
    return;
  }

  error.value = "";
  submitting.value = true;

  try {
    await loginApi({
      loginName: loginForm.account.trim(),
      loginPassword: loginForm.password,
    });

    await router.replace(getRedirectPath(route.query.redirect));
  } catch (err) {
    userStore.clearSession();
    error.value = getLoginErrorMessage(err);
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

.login-page.is-dark {
  color: #fff;
  background: #020617;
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

.is-dark .login-bg {
  background:
    radial-gradient(circle at 20% 18%, rgb(37 99 235 / 38%), transparent 28%),
    radial-gradient(circle at 78% 18%, rgb(16 185 129 / 22%), transparent 24%),
    radial-gradient(circle at 50% 88%, rgb(139 92 246 / 26%), transparent 30%),
    linear-gradient(135deg, #020617 0%, #07111f 48%, #020617 100%);
}

.login-grid {
  opacity: 0.55;
  background-image:
    linear-gradient(rgb(96 165 250 / 12%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(96 165 250 / 12%) 1px, transparent 1px);
  background-size: 52px 52px;
  animation: grid-flow 18s linear infinite;
}

.is-dark .login-grid {
  opacity: 0.4;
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

.is-dark .orb-primary {
  background: rgb(37 99 235 / 25%);
}

.is-dark .orb-success {
  background: rgb(16 185 129 / 20%);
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

.login-shell {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
}

.page-brand {
  position: absolute;
  top: 5vh;
  left: 6vw;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 18px;
  font-weight: 600;
}

.page-logo {
  width: auto;
  height: 48px;
  object-fit: contain;
}

.form-panel {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 48px 24px 72px;
}

.login-card {
  width: 100%;
  max-width: 448px;
  padding: 24px;
  background: rgb(255 255 255 / 82%);
  border: 1px solid #fff;
  border-radius: 32px;
  box-shadow: 0 28px 90px rgb(37 99 235 / 18%);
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

.is-dark .login-footer {
  color: rgb(255 255 255 / 45%);
}

.is-dark .login-card {
  background: rgb(255 255 255 / 8%);
  border-color: rgb(255 255 255 / 12%);
  box-shadow: 0 28px 90px rgb(0 0 0 / 38%);
}

.form-heading {
  text-align: center;
  margin: 18px 0 32px;
}

.form-heading h2 {
  margin: 0;
  font-size: 32px;
  font-weight: 600;
}

.login-title--zh {
  letter-spacing: 0.2em;
  margin-right: -0.2em;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-bottom: 12px;
}

.login-form :deep(.ant-form-item) {
  margin-bottom: 0;
}

.login-form :deep(.ant-form-item-label) {
  padding-bottom: 8px;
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

.is-dark .login-form :deep(.ant-form-item-label > label) {
  color: rgb(255 255 255 / 45%);
}

.login-form :deep(.login-input.ant-input-affix-wrapper) {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: rgb(255 255 255 / 72%);
  border: 1px solid #dbeafe;
  border-radius: 16px;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.is-dark .login-form :deep(.login-input.ant-input-affix-wrapper) {
  background: rgb(2 6 23 / 45%);
  border-color: rgb(255 255 255 / 10%);
}

.login-form :deep(.login-input.input-primary.ant-input-affix-wrapper-focused) {
  border-color: #60a5fa;
  box-shadow: 0 0 0 2px rgb(37 99 235 / 20%);
}

.login-form :deep(.login-input.input-success.ant-input-affix-wrapper-focused) {
  border-color: #34d399;
  box-shadow: 0 0 0 2px rgb(16 185 129 / 20%);
}

.login-form :deep(.input-primary > .ant-input-prefix .anticon) {
  color: #2563eb;
}

.login-form :deep(.input-success > .ant-input-prefix .anticon) {
  color: #10b981;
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

.is-dark .login-form :deep(.login-input .ant-input) {
  color: #fff;
}

.login-form :deep(.login-input .ant-input::placeholder) {
  color: #94a3b8;
}

.is-dark .login-form :deep(.login-input .ant-input::placeholder) {
  color: rgb(255 255 255 / 25%);
}

.login-form :deep(.ant-input-password-icon:hover) {
  color: #2563eb;
}

.error-message {
  padding: 8px 12px;
  font-size: 12px;
  color: #ef4444;
  background: rgb(239 68 68 / 10%);
  border: 1px solid rgb(239 68 68 / 25%);
  border-radius: 12px;
}

.submit-button {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 48px;
  margin-top: 32px;
  overflow: hidden;
  font-size: 20px;
  font-weight: 600;
  color: #fff;
  background: #2563eb;
  border-radius: 16px;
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

@media (max-width: 1023px) {
  .login-shell {
    min-height: 100vh;
  }
}

@media (max-width: 520px) {
  .page-brand {
    top: 16px;
    left: 16px;
    font-size: 16px;
  }

  .page-logo {
    height: 40px;
  }

  .form-panel {
    padding: 72px 16px 96px;
  }

  .login-card {
    padding: 20px;
    border-radius: 24px;
  }
}
</style>
