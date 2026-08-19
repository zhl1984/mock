<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { storeToRefs } from "pinia";

import { i18n } from "@/locales";
import { getActiveMenuPath, getGroupedMenus } from "@/router";
import { useThemeStore } from "@/stores/theme";

const SIDER_WIDTH = 192;
const SIDER_COLLAPSED_WIDTH = 64;

const route = useRoute();
const router = useRouter();
const themeStore = useThemeStore();
const { isDark } = storeToRefs(themeStore);
const collapsed = ref(false);

const menuGroups = computed(() => {
  // 路由变化时重新读取路由表，确保动态注册完成后菜单立即更新。
  void route.fullPath;
  return getGroupedMenus(router.getRoutes(), (key) => i18n.global.t(key));
});

const flatMenuItems = computed(() =>
  menuGroups.value.flatMap((group) => group.children),
);

const selectedKeys = computed(() => [
  getActiveMenuPath(route.path, menuGroups.value),
]);

/** 跳转到用户选择的业务菜单路由，并避免重复导航当前地址。 */
function handleMenuSelect({ key }: { key: string | number }) {
  const path = String(key);

  if (route.path !== path) {
    void router.push(path);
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
    <div class="main-asider__logo">
      <span class="main-asider__logo-mark font-xl">SC</span>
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
      @click="handleMenuSelect"
    >
      <template v-if="collapsed">
        <a-menu-item
          v-for="item in flatMenuItems"
          :key="item.path"
          :title="item.title"
        >
          <template v-if="item.icon" #icon>
            <component :is="item.icon" />
          </template>
          {{ item.title }}
        </a-menu-item>
      </template>

      <template v-else>
        <a-menu-item-group
          v-for="group in menuGroups"
          :key="group.key"
          :title="group.title"
        >
          <a-menu-item v-for="item in group.children" :key="item.path">
            <template v-if="item.icon" #icon>
              <component :is="item.icon" />
            </template>
            {{ item.title }}
          </a-menu-item>
        </a-menu-item-group>
      </template>
    </a-menu>
  </a-layout-sider>
</template>

<style scoped lang="less">
.main-asider {
  background-color: var(--dm-bg-container);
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
    border-radius: 6px;
    background: var(--dm-primary);
    color: var(--dm-text-bg);
    font-weight: 700;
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
  }

  :deep(.ant-menu-item-icon) {
    font-size: 16px;
    transition: font-size 0.3s cubic-bezier(0.2, 0, 0, 1);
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
      padding-inline: calc(50% - 16px);
      .ant-menu-item-icon {
        margin-top: 8px;
        font-size: 20px;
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
