<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import {
  CloudUploadOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  UserOutlined,
} from "@ant-design/icons-vue";

import { storeToRefs } from "pinia";

import { i18n } from "@/locales";
import { clearUserRoutes, getActiveMenuPath, getGroupedMenus } from "@/router";
import { logoutApi } from "@/api/auth";
import { useUpload } from "@/composables/upload";
import { useUserStore } from "@/stores/user";
import { useThemeStore } from "@/stores/theme";

import LogoSrc from "@/assets/images/logo.png";
import UploadTasksModal from "./components/UploadTasksModal.vue";

const SIDER_WIDTH = 224;
const SIDER_COLLAPSED_WIDTH = 64;
const POPOVER_OFFSET: [number, number] = [12, 0];
type MenuKey = string | number;

const route = useRoute();
const router = useRouter();
const themeStore = useThemeStore();
const userStore = useUserStore();
const { isDark } = storeToRefs(themeStore);
const { user } = storeToRefs(userStore);
const { menus } = storeToRefs(userStore);
const collapsed = ref(true);
const openGroupKeys = ref<string[]>([]);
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

const menuGroups = computed(() => {
  // 路由变化时重新读取路由表，确保动态注册完成后菜单立即更新。
  void route.fullPath;
  return getGroupedMenus(menus.value, router.getRoutes(), (key) =>
    i18n.global.t(key),
  );
});

const selectedKeys = computed(() => [
  getActiveMenuPath(route.path, menuGroups.value),
]);

/** 判断当前分组是否包含正在访问的子菜单。 */
function isGroupActive(group: (typeof menuGroups.value)[number]): boolean {
  if (group.direct && group.path) {
    return route.path === group.path || route.path.startsWith(`${group.path}/`);
  }

  return group.children.some((item) => selectedKeys.value.includes(item.path));
}

/** 跳转到用户选择的业务菜单路由，并避免重复导航当前地址。 */
function handleMenuSelect({ key }: { key: string | number }) {
  const path = String(key);

  // 分组节点的 key 不是路由地址（例如 trigger），避免被菜单事件冒泡误认为路径。
  if (!path.startsWith("/")) {
    return;
  }

  if (route.path !== path) {
    void router.push(path);
  }
}

/** 点击分组时优先进入分组路由，否则进入其第一个可用子菜单。 */
function handleGroupSelect(group: (typeof menuGroups.value)[number]) {
  const targetPath = group.path || group.children[0]?.path;
  if (targetPath && route.path !== targetPath) void router.push(targetPath);
}

/** 同步侧栏分组展开状态，展开模式下由用户控制显示的二级菜单。 */
function handleGroupOpenChange(keys: MenuKey[]) {
  openGroupKeys.value = keys.map((key) => String(key));
}

/** 固定在侧栏底部的用户菜单，负责退出会话并打开上传任务。 */
async function handleLogout() {
  if (isLoggingOut.value) return;
  isLoggingOut.value = true;
  try {
    await logoutApi();
    userStore.clearSession();
    await router.replace("/login");
    clearUserRoutes();
  } catch {
    // 请求失败时保留当前会话，交由请求层展示错误提示并允许用户重试。
    return;
  } finally {
    isLoggingOut.value = false;
  }
}
</script>

<template>
  <a-layout-sider
    v-model:collapsed="collapsed"
    class="main-asider"
    :collapsed-width="SIDER_COLLAPSED_WIDTH"
    collapsible
    :width="SIDER_WIDTH"
  >
    <template #trigger>
      <MenuUnfoldOutlined v-if="collapsed" />
      <MenuFoldOutlined v-else />
    </template>
    <div class="main-asider__logo">
      <img class="main-asider__logo-mark" :src="LogoSrc" />
      <span class="main-asider__logo-title" :class="{ 'is-hidden': collapsed }">
        <p class="font-bold">{{ $t("app.title") }}</p>
        <p class="main-asider__logo-subtitle font-xs m-t-4">
          {{ $t("app.subtitle") }}
        </p>
      </span>
    </div>

    <a-menu
      class="main-asider__menu"
      mode="inline"
      :theme="isDark ? 'dark' : 'light'"
      :selected-keys="selectedKeys"
      :open-keys="openGroupKeys"
      @click="handleMenuSelect"
      @open-change="handleGroupOpenChange"
    >
      <template v-if="collapsed">
        <template v-for="group in menuGroups" :key="group.key">
          <a-popover
            v-if="!group.direct"
            :key="group.key"
            placement="rightTop"
            trigger="hover"
            :arrow="false"
            :align="{ offset: POPOVER_OFFSET }"
          >
            <template #content>
              <div class="main-asider__popover-menu">
                <a-button
                  v-for="item in group.children"
                  :key="item.path"
                  type="text"
                  :class="{ 'is-active': selectedKeys.includes(item.path) }"
                  @click="handleMenuSelect({ key: item.path })"
                >
                  {{ item.title }}
                </a-button>
              </div>
            </template>
            <a-menu-item
              :class="{ 'is-active': isGroupActive(group) }"
              @click="handleGroupSelect(group)"
            >
              <template v-if="group.icon" #icon>
                <component :is="group.icon" />
              </template>
            </a-menu-item>
          </a-popover>
          <a-menu-item
            v-else
            :class="{ 'is-active': isGroupActive(group) }"
            @click="handleGroupSelect(group)"
          >
            <template v-if="group.icon" #icon>
              <component :is="group.icon" />
            </template>
          </a-menu-item>
        </template>
      </template>

      <template v-else>
        <a-menu-item
          v-for="group in menuGroups.filter((item) => item.direct)"
          :key="group.key"
          :class="{ 'is-active': isGroupActive(group) }"
          @click="handleGroupSelect(group)"
        >
          <template v-if="group.icon" #icon
            ><component :is="group.icon"
          /></template>
          {{ group.title }}
        </a-menu-item>
        <a-sub-menu
          v-for="group in menuGroups.filter((item) => !item.direct)"
          :key="group.key"
        >
          <template #title>
            <span @click.stop="handleGroupSelect(group)">{{
              group.title
            }}</span>
          </template>
          <a-menu-item v-for="item in group.children" :key="item.path">
            <template v-if="item.icon" #icon>
              <component :is="item.icon" />
            </template>
            {{ item.title }}
          </a-menu-item>
        </a-sub-menu>
      </template>
    </a-menu>
    <div class="main-asider__user">
      <a-dropdown
        placement="rightBottom"
        :align="{ offset: POPOVER_OFFSET }"
        :trigger="['hover']"
        :mouse-leave-delay="0.3"
      >
        <button class="main-asider__user-button" type="button">
          <a-badge
            :count="unfinishedCount"
            :offset="[-2, 2]"
            :overflow-count="99"
          >
            <a-avatar class="main-asider__avatar"
              ><template #icon><UserOutlined /></template
            ></a-avatar>
          </a-badge>
          <span v-if="!collapsed" class="main-asider__user-text"
            ><span class="font-base">{{ displayName }}</span
            ><span class="font-xs">{{ displayRole }}</span></span
          >
        </button>
        <template #overlay>
          <a-menu>
            <a-menu-item
              v-if="unfinishedCount > 0"
              key="upload-tasks"
              @click="uploadTasksOpen = true"
              ><CloudUploadOutlined />{{
                $t("header.user.uploadTasks", { count: unfinishedCount })
              }}</a-menu-item
            >
            <a-menu-item
              key="logout"
              :disabled="isLoggingOut"
              @click="handleLogout"
              ><LogoutOutlined />{{ $t("header.user.logout") }}</a-menu-item
            >
          </a-menu>
        </template>
      </a-dropdown>
    </div>
    <UploadTasksModal v-model:open="uploadTasksOpen" />
  </a-layout-sider>
</template>

<style scoped lang="less">
.main-asider {
  background-color: #fff;
  box-shadow: var(--main-layout-shadow);
  z-index: 2;

  :deep(.ant-layout-sider-children) {
    display: flex;
    min-height: 0;
    flex-direction: column;
  }

  &__logo {
    display: flex;
    height: var(--main-header-height);
    flex: 0 0 var(--main-header-height);
    align-items: center;
    gap: 10px;
    padding: 0 16px;
    box-shadow: var(--main-layout-shadow);
    color: var(--dm-text);
    overflow: hidden;
  }

  &__logo-mark {
    display: flex;
    width: 40px;
    height: 40px;
    flex: 0 0 40px;
    align-items: center;
    justify-content: center;
  }

  &__logo-title {
    min-width: 0;
    opacity: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: opacity 0.2s ease;
    white-space: nowrap;

    &.is-hidden {
      opacity: 0;
    }
  }

  &__logo-subtitle {
    color: var(--dm-text-3);
  }

  &__menu {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
    box-shadow: inset 0 1px 0 var(--dm-border-2);
    background-color: #fff;
  }

  :deep(.ant-menu-sub) {
    background-color: var(--dm-bg-layout);
  }

  :deep(.ant-menu-submenu-title),
  :deep(.ant-menu-item) {
    color: var(--dm-text);
  }

  :deep(.ant-menu-item-selected) {
    background-color: var(--dm-primary);
    color: var(--dm-text-bg);
  }

  :deep(.ant-menu-item.is-active) {
    background-color: var(--dm-primary);
    color: var(--dm-text-bg);
  }

  &__popover-menu {
    display: flex;
    min-width: 140px;
    flex-direction: column;
    gap: 4px;
  }

  &__popover-menu :deep(.ant-btn) {
    justify-content: flex-start;
    text-align: left;
  }

  &__popover-menu .is-active {
    background-color: var(--dm-primary);
    color: var(--dm-text-bg);
  }

  &__user {
    flex: 0 0 auto;
    border-top: 1px solid var(--dm-border-2);
  }
  &__user-button {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 10px;
    padding: 10px 16px;
    border: 0;
    background: transparent;
    color: var(--dm-text);
    cursor: pointer;
    text-align: left;
  }
  &__avatar {
    background: var(--dm-primary);
    color: var(--dm-text-bg);
  }
  &__user-text {
    display: flex;
    min-width: 0;
    flex-direction: column;
    line-height: 1.4;
  }
  &__user-text span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &.ant-layout-sider-collapsed {
    .main-asider__logo {
      justify-content: center;
      padding-inline: 0;
      .main-asider__logo-title {
        display: none;
      }
    }

    :deep(.ant-menu-item) {
      display: flex;
      align-items: center;
      justify-content: center;
      padding-inline: 10px;
      .ant-menu-item-icon {
        font-size: 0.2rem;
      }

      .ant-menu-title-content {
        display: none;
      }

      &:hover {
        color: var(--dm-text-bg);
        background-color: var(--dm-primary);
      }

      &.is-active {
        background-color: var(--dm-primary);
        color: var(--dm-text-bg);
      }
    }
  }

  :deep(.ant-layout-sider-trigger) {
    border-top: 1px solid var(--dm-border-2);
    background-color: var(--dm-bg-container);

    .anticon {
      color: var(--dm-text);
    }
  }
}
</style>
