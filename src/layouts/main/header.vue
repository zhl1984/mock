<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";

import {
  CloudUploadOutlined,
  LogoutOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";
import { storeToRefs } from "pinia";

import { logoutApi } from "@/api/auth";
import { clearUserRoutes } from "@/router";
import { useUpload } from "@/composables/upload";
import { i18n } from "@/locales";
// import { useThemeStore } from "@/stores/theme";
import { useUserStore } from "@/stores/user";

import UploadTasksModal from "./components/UploadTasksModal.vue";

const router = useRouter();
const userStore = useUserStore();
// const themeStore = useThemeStore();
// const { isDark } = storeToRefs(themeStore);
const { user } = storeToRefs(userStore);
const isLoggingOut = ref(false);
const uploadTasksOpen = ref(false);
const { unfinishedCount } = useUpload();

const displayName = computed(
  () =>
    user.value?.userName ||
    user.value?.loginName ||
    i18n.global.t("header.user.unknownName"),
);

const displayRole = computed(
  () => user.value?.roleName || i18n.global.t("header.user.unknownRole"),
);

// const themeToggleLabel = computed(() =>
//   i18n.global.t(
//     isDark.value ? "header.theme.switchToLight" : "header.theme.switchToDark",
//   ),
// );

/** 在 Header 中将当前实际主题切换为相反的显式主题模式。 */
// function handleToggleTheme() {
//   themeStore.setThemeMode(isDark.value ? "light" : "dark");
// }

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
    // 先离开当前业务路由，再移除动态路由，避免当前地址瞬间失配触发路由警告。
    clearUserRoutes();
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
    <!-- <a-tooltip :title="themeToggleLabel">
      <a-button
        :aria-label="themeToggleLabel"
        class="main-header__theme-toggle flex-center font-xl"
        shape="circle"
        type="text"
        @click="handleToggleTheme"
      >
        <dm-icon-font :name="isDark ? 'sun' : 'moon'" />
      </a-button>
    </a-tooltip> -->

    <a-dropdown placement="bottomRight" :trigger="['click']">
      <button class="main-header__user" type="button">
        <a-badge
          :count="unfinishedCount"
          :offset="[-2, 2]"
          :overflow-count="99"
        >
          <a-avatar class="main-header__avatar">
            <template #icon>
              <UserOutlined />
            </template>
          </a-avatar>
        </a-badge>

        <span class="main-header__user-text">
          <span class="main-header__user-name font-base">{{
            displayName
          }}</span>
          <span class="main-header__user-role font-xs">{{ displayRole }}</span>
        </span>
      </button>

      <template #overlay>
        <a-menu>
          <a-menu-item
            v-if="unfinishedCount > 0"
            key="upload-tasks"
            @click="uploadTasksOpen = true"
          >
            <CloudUploadOutlined />
            {{ $t("header.user.uploadTasks", { count: unfinishedCount }) }}
          </a-menu-item>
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

    <UploadTasksModal v-model:open="uploadTasksOpen" />
  </a-layout-header>
</template>

<style scoped lang="less">
.main-header {
  height: var(--main-header-height);
  justify-content: flex-end;
  gap: 12px;
  padding: 0 20px;
  background-color: var(--dm-bg-container);
  box-shadow: var(--main-layout-shadow);
  line-height: normal;
  z-index: 1;

  &__theme-toggle {
    flex: 0 0 auto;
    color: var(--dm-text);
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
    font-weight: 500;
  }

  &__user-role {
    color: var(--dm-text-3);
  }

  &__user-arrow {
    flex: 0 0 auto;
    color: var(--dm-text-3);
    font-size: 11px;
  }
}
</style>
