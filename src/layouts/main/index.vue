<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { storeToRefs } from "pinia";

import { i18n } from "@/locales";
import { getActiveMenuPath, getGroupedMenus } from "@/router";
import { useThemeStore } from "@/stores/theme";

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
  <a-layout class="main-layout">
    <a-layout-header class="main-layout__header flex items-center">
      <span class="font-lg">{{ $t("app.title") }}</span>
    </a-layout-header>

    <a-layout class="main-layout__body">
      <a-layout-sider  class="main-layout__sider" v-model:collapsed="collapsed" collapsible width="2rem">
        <a-menu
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

      <a-layout-content class="main-layout__content pd-24">
        <RouterView />
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>

<style scoped lang="less">
.main-layout {
  height: 100vh;
  background-color: var(--dm-bg-layout);

  &__header {
    height: 0.64rem;
    padding: 0 0.24rem;
    line-height: 0.64rem;
    background-color: var(--dm-bg-container);
  }

  &__body,
  &__content {
    min-height: 0;
  }

  &__sider {
    background-color: var(--dm-bg-container);
    ::v-deep .ant-layout-sider-trigger {
      background-color: var(--dm-bg-container);
      .anticon {
        color: var(--dm-text);
      }
    }
  }

  &__content {
    overflow: auto;
  }
}
</style>
