<template>
  <a-layout-header class="main-header flex items-center">
    <span class="font-lg">{{ $t("app.title") }}</span>
  </a-layout-header>
</template>

<style scoped lang="less">
.main-header {
  height: var(--main-header-height);
  padding: 0 0.24rem;
  border-bottom: 1px solid var(--dm-border-2);
  background-color: var(--dm-bg-container);
  box-shadow: var(--main-layout-shadow);
  line-height: var(--main-header-height);
  z-index: 1;
}
</style>
