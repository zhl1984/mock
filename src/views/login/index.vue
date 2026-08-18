<template>
  <main :class="['login-page', { 'is-dark': isDark }]">
    <div class="login-bg"></div>
    <div class="login-grid"></div>
    <div class="login-scan"></div>
    <div class="orb orb-primary"></div>
    <div class="orb orb-success"></div>
    <div class="top-line"></div>

    <div class="login-shell">
      <section class="brand-panel">
        <div class="brand-logo">
          <div class="brand-mark">
            <span class="brand-mark-inner"></span>
          </div>
          <div>
            <div class="brand-title">顺昌标注平台</div>
            <div class="brand-subtitle">智能数据生产平台</div>
          </div>
        </div>

        <div class="brand-content">
          <div class="brand-badge">
            <ThunderboltOutlined />
            AI 原生 · 多模态融合 · 数据闭环
          </div>
          <h1>
            让感知数据
            <br />
            流动起来
          </h1>
          <p>
            面向自动驾驶与机器人场景的 AI
            标注工作台，融合点云、图像、模型辅助与预标注任务分发。
          </p>

          <div class="metric-grid">
            <div class="metric-card">
              <div class="metric-label">
                <RadarChartOutlined />
                实时协同
              </div>
              <div class="metric-value">24/7</div>
            </div>
            <div class="metric-card">
              <div class="metric-label">
                <ScanOutlined />
                标注任务
              </div>
              <div class="metric-value">12</div>
            </div>
            <div class="metric-card">
              <div class="metric-label">
                <SafetyCertificateOutlined />
                质量闭环
              </div>
              <div class="metric-value">99.2%</div>
            </div>
          </div>
        </div>

        <div class="copyright">© 2026 数清标注平台 · 智能数据生产平台</div>
      </section>

      <section class="form-panel">
        <div class="login-card">
          <div class="form-heading">
            <h2>账号登录</h2>
            <p>登录数清智能数据生产平台，开启高质量多模态标注与模型闭环。</p>
          </div>

          <a-form
            class="login-form"
            :model="loginForm"
            layout="vertical"
            @finish="submit"
          >
            <a-form-item class="form-field" label="账号 / 邮箱" name="account">
              <a-input
                v-model:value="loginForm.account"
                class="login-input input-primary"
                :maxlength="100"
                placeholder="admin@shuqing.ai"
              >
                <template #prefix>
                  <MailOutlined />
                </template>
              </a-input>
            </a-form-item>

            <a-form-item class="form-field" label="密码" name="password">
              <a-input-password
                v-model:value="loginForm.password"
                class="login-input input-success"
                :maxlength="32"
                placeholder="请输入密码"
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
                <span>进入数清平台</span>
                <RightOutlined />
              </a-button>
            </a-form-item>
          </a-form>

          <div class="demo-info">
            <span>Demo: admin@shuqing.ai</span>
            <span>密码: 123456</span>
          </div>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { storeToRefs } from "pinia";

import { getMemberInfoApi, loginApi } from "@/api/auth";
import { AUTH_TOKEN_KEY } from "@/api/http";
import { useThemeStore } from "@/stores/theme";
import { useUserStore } from "@/stores/user";
import {
  LockOutlined,
  MailOutlined,
  RadarChartOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  ScanOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons-vue";

const router = useRouter();
const route = useRoute();
const themeStore = useThemeStore();
const userStore = useUserStore();
const { isDark } = storeToRefs(themeStore);

const loginForm = reactive({
  account: "admin@shuqing.ai",
  password: "123456",
});
const error = ref("");
const submitting = ref(false);

/** 从未知异常中提取适合登录页展示的错误信息。 */
function getLoginErrorMessage(err: unknown) {
  if (typeof err === "object" && err !== null) {
    const data = err as { msg?: string; message?: string };
    return data.msg || data.message || "登录失败，请检查账号和密码";
  }

  return "登录失败，请检查账号和密码";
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
    error.value = "请输入账号/邮箱和密码";
    return;
  }

  error.value = "";
  submitting.value = true;

  try {
    const loginResult = await loginApi({
      loginName: loginForm.account.trim(),
      loginPassword: loginForm.password,
    });

    if (loginResult.token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, loginResult.token);
    }

    if (loginResult.user) {
      userStore.setUser(loginResult.user);
    }

    if (!loginResult.user) {
      const memberInfo = await getMemberInfoApi();
      userStore.setUser(memberInfo);
    }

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

.theme-toggle {
  position: absolute;
  top: 24px;
  right: 24px;
  z-index: 20;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 500;
  color: #2563eb;
  background: rgb(255 255 255 / 85%);
  border: 1px solid #dbeafe;
  border-radius: 999px;
  box-shadow: 0 10px 15px -3px rgb(0 0 0 / 10%);
  backdrop-filter: blur(24px);
  transition: all 0.2s ease;
}

.is-dark .theme-toggle {
  color: rgb(255 255 255 / 70%);
  background: rgb(255 255 255 / 5%);
  border-color: rgb(255 255 255 / 10%);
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
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  min-height: 100vh;
}

.brand-panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 64px;
}

.brand-logo {
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  background: linear-gradient(135deg, #2563eb, #10b981);
  border-radius: 16px;
  box-shadow: 0 18px 42px rgb(37 99 235 / 24%);
}

.brand-mark-inner {
  width: 18px;
  height: 18px;
  border: 2px solid #fff;
  border-radius: 8px;
  transform: rotate(45deg);
}

.brand-title {
  font-size: 18px;
  font-weight: 700;
}

.brand-subtitle {
  margin-top: 2px;
  font-size: 12px;
  color: #64748b;
}

.is-dark .brand-subtitle {
  color: rgb(255 255 255 / 45%);
}

.brand-content {
  max-width: 672px;
}

.brand-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  font-size: 12px;
  color: #2563eb;
  background: rgb(255 255 255 / 70%);
  border: 1px solid #bfdbfe;
  border-radius: 999px;
  backdrop-filter: blur(8px);
}

.is-dark .brand-badge {
  color: #93c5fd;
  background: rgb(255 255 255 / 5%);
  border-color: rgb(255 255 255 / 10%);
}

.brand-content h1 {
  margin: 32px 0 0;
  font-size: 64px;
  font-weight: 300;
  line-height: 1.05;
}

.brand-content p {
  max-width: 576px;
  margin-top: 24px;
  font-size: 16px;
  line-height: 2;
  color: #475569;
}

.is-dark .brand-content p {
  color: rgb(255 255 255 / 60%);
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  max-width: 576px;
  margin-top: 40px;
}

.metric-card {
  padding: 16px;
  background: rgb(255 255 255 / 62%);
  border: 1px solid #dbeafe;
  border-radius: 16px;
  backdrop-filter: blur(24px);
}

.is-dark .metric-card {
  background: rgb(255 255 255 / 6%);
  border-color: rgb(255 255 255 / 10%);
}

.metric-label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 12px;
  color: #64748b;
}

.metric-label .anticon {
  color: #2563eb;
}

.is-dark .metric-label {
  color: rgb(255 255 255 / 45%);
}

.metric-value {
  font-family: "JetBrains Mono", "SF Mono", Consolas, monospace;
  font-size: 24px;
  font-weight: 600;
}

.copyright {
  font-size: 12px;
  color: #64748b;
}

.is-dark .copyright {
  color: rgb(255 255 255 / 45%);
}

.form-panel {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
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

.is-dark .login-card {
  background: rgb(255 255 255 / 8%);
  border-color: rgb(255 255 255 / 12%);
  box-shadow: 0 28px 90px rgb(0 0 0 / 38%);
}

.form-heading {
  margin-bottom: 24px;
}

.form-heading h2 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

.form-heading p {
  margin-top: 8px;
  font-size: 14px;
  line-height: 1.7;
  color: #475569;
}

.is-dark .form-heading p {
  color: rgb(255 255 255 / 60%);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.login-form :deep(.ant-form-item) {
  margin-bottom: 0;
}

.login-form :deep(.ant-form-item-label) {
  padding-bottom: 8px;
}

.login-form :deep(.ant-form-item-label > label) {
  height: auto;
  font-size: 12px;
  font-weight: 500;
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
  margin-top: 8px;
  overflow: hidden;
  font-size: 14px;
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

.demo-info {
  display: flex;
  justify-content: space-between;
  margin-top: 24px;
  font-size: 12px;
  color: #64748b;
}

.is-dark .demo-info {
  color: rgb(255 255 255 / 45%);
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
    grid-template-columns: 1fr;
  }

  .brand-panel {
    display: none;
  }
}

@media (max-width: 520px) {
  .theme-toggle {
    top: 16px;
    right: 16px;
  }

  .form-panel {
    padding: 72px 16px 32px;
  }

  .login-card {
    padding: 20px;
    border-radius: 24px;
  }

  .demo-info {
    flex-direction: column;
    gap: 6px;
  }
}
</style>
