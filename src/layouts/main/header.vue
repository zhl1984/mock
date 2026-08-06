<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";

import { LogoutOutlined, UserOutlined } from "@ant-design/icons-vue";
import { storeToRefs } from "pinia";

import { logoutApi } from "@/api/auth";
import sunIcon from "@/assets/icons/sun.svg";
import moonIcon from "@/assets/icons/moon.svg";
import { i18n } from "@/locales";
import { useThemeStore } from "@/stores/theme";
import { useUserStore } from "@/stores/user";

const router = useRouter();
const themeStore = useThemeStore();
const userStore = useUserStore();
const { isDark } = storeToRefs(themeStore);
const { user } = storeToRefs(userStore);
const isLoggingOut = ref(false);

const displayName = computed(
  () =>
    user.value?.userName ||
    user.value?.loginName ||
    i18n.global.t("header.user.unknownName"),
);

const displayRole = computed(
  () => user.value?.roleName || i18n.global.t("header.user.unknownRole"),
);

const themeToggleLabel = computed(() =>
  i18n.global.t(
    isDark.value ? "header.theme.switchToLight" : "header.theme.switchToDark",
  ),
);

/** 在 Header 中将当前实际主题切换为相反的显式主题模式。 */
function handleToggleTheme() {
  themeStore.setThemeMode(isDark.value ? "light" : "dark");
}

/** 退出当前会话，成功后清理用户状态并替换跳转到登录页。 */
async function handleLogout() {
  // 退出请求进行中时忽略重复操作，避免并发清理同一服务端会话。
  if (isLoggingOut.value) {
    return;
  }

  isLoggingOut.value = true;

  try {
    await logoutApi();
    userStore.clearSession();
    await router.replace("/login");
  } catch {
    // HTTP 层已经展示请求错误，保留当前会话和页面供用户重试。
    return;
  } finally {
    isLoggingOut.value = false;
  }
}
</script>

<template>
  <a-layout-header class="main-header flex items-center">
    <a-tooltip :title="themeToggleLabel">
      <a-button
        :aria-label="themeToggleLabel"
        class="main-header__theme-toggle"
        shape="circle"
        type="text"
        @click="handleToggleTheme"
      >
        <template #icon>
          <span
            aria-hidden="true"
            class="main-header__theme-icon"
            :style="{
              maskImage: `url(${isDark ? sunIcon : moonIcon})`,
              WebkitMaskImage: `url(${isDark ? sunIcon : moonIcon})`,
            }"
          ></span>
        </template>
      </a-button>
    </a-tooltip>

    <a-dropdown placement="bottomRight" :trigger="['click']">
      <button class="main-header__user" type="button">
        <a-avatar class="main-header__avatar">
          <template #icon>
            <UserOutlined />
          </template>
        </a-avatar>

        <span class="main-header__user-text">
          <span class="main-header__user-name">{{ displayName }}</span>
          <span class="main-header__user-role">{{ displayRole }}</span>
        </span>
      </button>

      <template #overlay>
        <a-menu>
          <a-menu-item
            key="logout"
            :disabled="isLoggingOut"
            @click="handleLogout"
          >
            <LogoutOutlined />
            {{ $t("header.user.logout") }}
          </a-menu-item>
        </a-menu>
      </template>
    </a-dropdown>
  </a-layout-header>
</template>

<style scoped lang="less">
.main-header {
  height: var(--main-header-height);
  justify-content: flex-end;
  gap: 12px;
  padding: 0 20px;
  border-bottom: 1px solid var(--dm-border-2);
  background-color: var(--dm-bg-container);
  box-shadow: var(--main-layout-shadow);
  line-height: normal;
  z-index: 1;

  &__theme-toggle {
    flex: 0 0 auto;
    color: var(--dm-text);
    font-size: 20px;
  }

  &__theme-icon {
    display: block;
    width: 1em;
    height: 1em;
    background-color: currentColor;
    mask-position: center;
    mask-repeat: no-repeat;
    mask-size: contain;
    -webkit-mask-position: center;
    -webkit-mask-repeat: no-repeat;
    -webkit-mask-size: contain;
  }

  &__user {
    display: flex;
    min-width: 0;
    align-items: center;
    gap: 10px;
    padding: 6px 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--dm-text);
    cursor: pointer;
    font: inherit;
    text-align: left;
    transition: background-color 0.2s ease;

    &:hover,
    &:focus-visible {
      background: var(--dm-item-hover-bg);
    }
  }

  &__avatar {
    flex: 0 0 auto;
    background: var(--dm-primary);
    color: var(--dm-text-bg);
  }

  &__user-text {
    display: flex;
    min-width: 0;
    flex-direction: column;
    align-items: flex-start;
    line-height: 1.4;
  }

  &__user-name,
  &__user-role {
    max-width: 160px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__user-name {
    color: var(--dm-text);
    font-size: 14px;
    font-weight: 500;
  }

  &__user-role {
    color: var(--dm-text-3);
    font-size: 12px;
  }
}
</style>
