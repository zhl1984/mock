<script setup lang="ts">
withDefaults(defineProps<{ loading?: boolean }>(), { loading: false });
</script>

<template>
  <Suspense>
    <template #default>
      <div v-if="loading" class="scenario-panel-loading">
        <a-spin size="large" />
        <span class="spl-text font-sm">
          {{ $t("components.loading.tip") }}
        </span>
      </div>
      <slot v-else />
    </template>
    <template #fallback>
      <div class="scenario-panel-loading">
        <a-spin size="large" />
        <span class="spl-text font-sm">
          {{ $t("components.loading.tip") }}
        </span>
      </div>
    </template>
  </Suspense>
</template>

<style scoped lang="less">
.scenario-panel-loading {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 120px;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  color: var(--dm-text-2);
  background: var(--dm-bg-layout);
}

.spl-text {
  color: var(--dm-text-2);
}
</style>
