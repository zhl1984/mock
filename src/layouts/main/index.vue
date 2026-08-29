<script setup lang="ts">
import { provide, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, type RouteLocationNormalizedLoaded } from "vue-router";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbCallback,
  type MainLayoutBreadcrumbPathList,
} from "@/constants/inject.ts";

import Asider from "./asider.vue";
import Header from "./header.vue";

/** 主布局面包屑中的单个可导航路径。 */
/** 子页面基于路由变化前后快照生成完整面包屑列表。 */
type BreadcrumbPathList = MainLayoutBreadcrumbPathList;
type BreadcrumbUpdateCallback = MainLayoutBreadcrumbCallback;

const route = useRoute();
const { t } = useI18n();

const initialPathList: BreadcrumbPathList = [getPathByRoute(route)];

const pathList = ref<BreadcrumbPathList>(initialPathList);
const oldPathList = ref<BreadcrumbPathList>(initialPathList);

function getPathByRoute(route: RouteLocationNormalizedLoaded) {
  return { title: t(route.meta?.titleKey ?? ""), path: route.fullPath };
}

/** 路由变化时保存旧快照，并使用当前匹配记录整体重置默认面包屑。 */
function handleRouteChange(): void {
  oldPathList.value = [...pathList.value];
  pathList.value = [getPathByRoute(route)];
}

/** 允许子页面基于导航前后的完整快照替换当前面包屑。 */
function doSetLayoutPath(callback: BreadcrumbUpdateCallback): void {
  pathList.value = [
    ...callback(route, [...oldPathList.value], [...pathList.value]),
  ];
}

watch(() => route.fullPath, handleRouteChange, { immediate: true });

provide(MAIN_LAYOUT_BREADCRUMB, doSetLayoutPath);
</script>

<template>
  <a-layout class="main-layout" has-sider>
    <Asider />

    <a-layout class="main-layout__right">
      <Header />

      <a-layout-content
        class="main-layout__content"
        :class="route.meta?.contentClass ?? 'pd-24'"
      >
        <DmWatermark
          v-if="route.meta?.developing"
          text="developing···"
        ></DmWatermark>
        <a-breadcrumb
          v-if="route.meta?.showPath ?? true"
          class="main-layout__breadcrumb m-b-16"
        >
          <a-breadcrumb-item v-for="item in pathList" :key="item.path">
            <RouterLink :to="item.path">{{ item.title }}</RouterLink>
          </a-breadcrumb-item>
        </a-breadcrumb>
        <router-view class="main-layout__page"></router-view>
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>

<style scoped lang="less">
.main-layout {
  --main-header-height: 64px;
  --main-layout-shadow: 0 2px 8px rgb(0 0 0 / 8%);

  height: 100vh;
  background-color: var(--dm-bg-layout);

  &__right,
  &__content {
    min-height: 0;
    background-color: var(--dm-bg-layout);
  }

  &__right {
    min-width: 0;
  }

  &__content {
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  &__breadcrumb :deep(li) {
    .ant-breadcrumb-link {
      font-size: 0.14rem;
    }
    &:last-child {
      .ant-breadcrumb-link a {
        font-weight: bold;
        color: var(--dm-text);
      }
    }
  }

  &__page {
    flex: 1;
    height: 0;
    overflow: auto;
  }
}
</style>
