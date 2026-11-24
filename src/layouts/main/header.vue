<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import {
  CloudUploadOutlined,
  BellOutlined,
  QuestionCircleOutlined,
  LockOutlined,
  LogoutOutlined,
  SettingOutlined,
  UserOutlined,
  SwapOutlined,
} from "@ant-design/icons-vue";
import { message } from "ant-design-vue";

import { logoutApi } from "@/api/auth";
import { toLogin } from "@/router";
import { useUpload } from "@/composables/upload";
import { i18n } from "@/locales";
import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import { MemberRoleCode } from "@/constants/member";
import { useUserStore } from "@/stores/user";
import MerchantSwitchModal from "./components/MerchantSwitchModal.vue";
// import { useThemeStore } from "@/stores/theme";

import ChangePasswordModal from "./components/ChangePasswordModal.vue";
import UploadTasksModal from "./components/UploadTasksModal.vue";

type BreadcrumbItem = { title: string; path: string };
const props = withDefaults(
  defineProps<{ pathList: BreadcrumbItem[]; showBreadcrumb?: boolean }>(),
  { showBreadcrumb: true },
);

// const themeStore = useThemeStore();
// const { isDark } = storeToRefs(themeStore);
const isLoggingOut = ref(false);
const changePasswordOpen = ref(false);
const merchantSwitchOpen = ref(false);
const userStore = useUserStore();
// 用户初始化已返回商户名称，头部不重复查询关联账号。
const currentMerchant = computed(
  () => userStore.user?.merchantName || DEFAULT_EMPTY_TEXT,
);
// R0 对应超管界面，不提供商户切换入口。
const showMerchantSwitch = computed(
  () => userStore.user?.roleCode !== MemberRoleCode.MerchantAdministrator,
);
const {
  openTaskList,
  readyCount,
  refreshRecords,
  setTaskListOpen,
  taskListOpen,
} = useUpload();

/** 首次进入主布局时加载服务端上传记录，使徽标无需打开面板即可准确展示。 */
onMounted(() => void refreshRecords().catch(() => undefined));

// 暂时隐藏头像旁的用户名称和角色描述，保留后续恢复展示所需的模板结构。
// const { user } = storeToRefs(userStore);
// const displayName = computed(
//   () =>
//     user.value?.userName ||
//     user.value?.loginName ||
//     i18n.global.t("header.user.unknownName"),
// );
// const displayRole = computed(
//   () => user.value?.roleName || i18n.global.t("header.user.unknownRole"),
// );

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
    await toLogin();
  } catch {
    // HTTP 层已经展示请求错误，保留当前会话和页面供用户重试。
    return;
  } finally {
    isLoggingOut.value = false;
  }
}

/** Header 中帮助与消息功能尚未开放，禁用入口避免无效交互。 */
function handleUnavailable(): void {
  message.info(i18n.global.t("header.user.comingSoon"));
}

/** 用户中心入口暂未开放，沿用侧栏原有的提示反馈。 */
function handleUserSettingClick(): void {
  message.info(i18n.global.t("header.user.comingSoon"));
}
</script>

<template>
  <a-layout-header class="main-header flex items-center">
    <a-breadcrumb v-if="props.showBreadcrumb" class="main-header__breadcrumb">
      <a-breadcrumb-item v-for="item in props.pathList" :key="item.path">
        <RouterLink :to="item.path">{{ item.title }}</RouterLink>
      </a-breadcrumb-item>
    </a-breadcrumb>
    <div class="main-header__actions">
      <a-button
        v-if="showMerchantSwitch"
        class="mh-merchant-button"
        type="text"
        :title="$t('header.merchant.title')"
        :aria-label="$t('header.merchant.title')"
        @click="merchantSwitchOpen = true"
      >
        <span class="mh-merchant-name">{{ currentMerchant }}</span>
        <SwapOutlined />
      </a-button>
      <a-tooltip :title="$t('header.help')">
        <a-button
          class="main-header__icon-button"
          type="text"
          :aria-label="$t('header.help')"
          @click="handleUnavailable"
        >
          <QuestionCircleOutlined />
        </a-button>
      </a-tooltip>
      <a-tooltip :title="$t('header.messages')">
        <a-button
          class="main-header__icon-button"
          type="text"
          :aria-label="$t('header.messages')"
          @click="handleUnavailable"
        >
          <BellOutlined />
        </a-button>
      </a-tooltip>
      <a-tooltip :title="$t('header.upload.title')">
        <a-badge
          class="main-header__upload-badge"
          :count="readyCount"
          :offset="[-1, 1]"
          :overflow-count="99"
          size="small"
        >
          <a-button
            class="main-header__upload-button"
            type="text"
            :aria-label="$t('header.upload.title')"
            @click="openTaskList"
          >
            <CloudUploadOutlined />
          </a-button>
        </a-badge>
      </a-tooltip>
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

      <a-dropdown
        overlay-class-name="main-header__user-dropdown"
        placement="bottomRight"
        :trigger="['click']"
      >
        <button class="main-header__user" type="button">
          <a-avatar class="main-header__avatar">
            <template #icon>
              <UserOutlined />
            </template>
          </a-avatar>

          <!-- 暂时注释用户名称和角色文字描述。 -->
          <!--
          <span class="main-header__user-text">
            <span class="main-header__user-name font-base">{{ displayName }}</span>
            <span class="main-header__user-role font-xs">{{ displayRole }}</span>
          </span>
          -->
        </button>

        <template #overlay>
          <a-menu>
            <a-menu-item key="profile" @click="handleUserSettingClick">
              <UserOutlined />
              {{ $t("header.user.profile") }}
            </a-menu-item>
            <a-menu-item key="account-settings" @click="handleUserSettingClick">
              <SettingOutlined />
              {{ $t("header.user.accountSettings") }}
            </a-menu-item>
            <a-menu-item
              key="change-password"
              @click="changePasswordOpen = true"
            >
              <LockOutlined />
              {{ $t("header.user.changePassword") }}
            </a-menu-item>
            <a-menu-divider />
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
    </div>

    <UploadTasksModal :open="taskListOpen" @update:open="setTaskListOpen" />
    <ChangePasswordModal v-model:open="changePasswordOpen" />
    <MerchantSwitchModal v-model:open="merchantSwitchOpen" />
  </a-layout-header>
</template>

<style scoped lang="less">
.mh-merchant-button {
  display: inline-flex;
  align-items: center;
  color: var(--dm-text-2);
}
.mh-merchant-name {
  display: inline-block;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.main-header {
  height: var(--main-header-height);
  justify-content: flex-end;
  gap: 16px;
  padding: 0 24px;
  background-color: var(--dm-bg-container);
  box-shadow: var(--main-layout-shadow);
  line-height: normal;
  z-index: 1;
}

.main-header__theme-toggle {
  flex: 0 0 auto;
  color: var(--dm-text);
}

.main-header__breadcrumb {
  margin-right: auto;
}

.main-header__breadcrumb :deep(.ant-breadcrumb-link) {
  font-size: 0.14rem;
}

.main-header__breadcrumb :deep(li:last-child .ant-breadcrumb-link a) {
  color: var(--dm-text);
  font-weight: bold;
}

.main-header__actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.main-header__icon-button,
.main-header__upload-button {
  display: inline-flex;
  width: 32px;
  min-width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  color: var(--dm-text-2);
}

.main-header__upload-badge {
  display: inline-flex;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  margin-right: 14px;
}

.main-header__upload-badge :deep(.ant-badge-count) {
  background-color: var(--dm-success);
}

.main-header__user {
  display: flex;
  width: 32px;
  min-width: 32px;
  height: 32px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--dm-text);
  cursor: pointer;
  font: inherit;
  text-align: left;
  transition: background-color 0.2s ease;
}

.main-header__user:hover,
.main-header__user:focus-visible {
  background: var(--dm-item-hover-bg);
}

.main-header__avatar {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  background: var(--dm-primary);
  color: var(--dm-text-bg);
}

.main-header__user-text {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.4;
}

.main-header__user-name,
.main-header__user-role {
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.main-header__user-name {
  color: var(--dm-text);
  font-weight: 500;
}

.main-header__user-role {
  color: var(--dm-text-3);
}

.main-header__user-arrow {
  flex: 0 0 auto;
  color: var(--dm-text-3);
  font-size: 0.11rem;
}

// 浮层挂在 body，用全局选择器控制宽度，避免插入 Header 后挤动头像。
:global(.main-header__user-dropdown) {
  min-width: 180px;
}

// 在默认 8px 图标间距上再加宽 8px，与退出登录等菜单项保持一致。
:global(.main-header__user-dropdown .ant-dropdown-menu-item .anticon) {
  margin-right: 6px;
}
</style>
