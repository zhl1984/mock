<script setup lang="ts">
import { useRoute } from "vue-router";

import Asider from "./asider.vue";
import Header from "./header.vue";

const route = useRoute();
</script>

<template>
  <a-layout class="main-layout" has-sider>
    <Asider />

    <a-layout class="main-layout__right">
      <Header />

      <a-layout-content class="main-layout__content pd-24">
        <DmWatermark
          v-if="route.meta?.developing"
          text="developing···"
        ></DmWatermark>
        <RouterView />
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
    overflow: auto;
  }
}
</style>
