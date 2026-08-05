<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

import { storeToRefs } from "pinia";

import { useThemeStore } from "@/stores/theme";

const route = useRoute();
const router = useRouter();
const themeStore = useThemeStore();
const { isDark } = storeToRefs(themeStore);
const collapsed = ref(false);

const menuItems = computed(() =>
  router
    .getRoutes()
    .filter(
      (item) =>
        item.meta.layout === "main" && item.meta.menu && item.meta.titleKey,
    )
    .map((item) => ({
      path: item.path,
      titleKey: item.meta.titleKey as string,
      order: item.meta.order ?? 0,
    }))
    .sort((left, right) => left.order - right.order),
);

const selectedKeys = computed(() => [route.path]);

/** 跳转到用户选择的业务菜单路由。 */
function handleMenuSelect({ key }: { key: string | number }) {
  void router.push(String(key));
}
</script>

<template>
  <a-layout class="main-layout">
    <a-layout-header class="main-layout__header flex items-center">
      <span class="font-lg">{{ $t("app.title") }}</span>
    </a-layout-header>

    <a-layout class="main-layout__body">
      <a-layout-sider v-model:collapsed="collapsed" collapsible width="2rem">
        <a-menu
          mode="inline"
          :theme="isDark ? 'dark' : 'light'"
          :selected-keys="selectedKeys"
          @click="handleMenuSelect"
        >
          <a-menu-item v-for="item in menuItems" :key="item.path">
            {{ $t(item.titleKey) }}
          </a-menu-item>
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

  &__header {
    height: 0.64rem;
    padding: 0 0.24rem;
    line-height: 0.64rem;
  }

  &__body,
  &__content {
    min-height: 0;
  }

  &__content {
    overflow: auto;
  }
}
</style>
