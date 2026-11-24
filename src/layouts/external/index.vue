<script setup lang="ts">
import { useI18n } from "vue-i18n";
import utils from "@/utils";
import { useRoute } from "vue-router";

// 与主布局共用 Logo 地址解析，兼容部署时的资源基础路径。
const logoSrc = utils.getPublicImageUrl("logo/Logo128.png");
const { t } = useI18n();

const route = useRoute();
</script>

<template>
  <div class="external-layout flex-column">
    <!-- 品牌区不提供导航或账户操作，供外部页面共用。 -->
    <header class="el-header items-center gap-12 pd-x-24">
      <img class="el-logo" :src="logoSrc" alt="" />
      <span class="el-title font-lg font-bold" :title="t('app.title')">
        {{ t("app.title") }}
      </span>
    </header>
    <!-- 子路由独立管理内容留白、滚动及业务状态。 -->
    <main class="el-body flex-1" :class="route.meta?.contentClass ?? 'pd-12'">
      <slot>
        <RouterView />
      </slot>
    </main>
  </div>
</template>

<style scoped>
.external-layout {
  min-height: 100vh;
  color: var(--dm-text);
  background: var(--dm-bg-layout);
}

/* 固定品牌区域高度，保持与主布局一致的视觉节奏。 */
.el-header {
  height: 56px;
  flex-shrink: 0;
  background: var(--dm-bg-container);
}

.el-logo {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  object-fit: contain;
}

/* 标题可收缩并保留完整提示，避免窄屏横向溢出。 */
.el-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
