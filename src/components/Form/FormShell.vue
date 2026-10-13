<script setup lang="ts">
withDefaults(
  defineProps<{
    open: boolean;
    standalone?: boolean;
    hideHeader?: boolean;
    width?: number | string;
    wrapClassName?: string;
    mask?: boolean;
  }>(),
  {
    standalone: false,
    hideHeader: false,
    width: 720,
    wrapClassName: "form-modal",
    mask: true,
  },
);
</script>

<template>
  <div
    v-if="standalone"
    class="form-shell-page"
    :class="wrapClassName"
    v-bind="$attrs"
  >
    <div v-if="!hideHeader" class="form-shell-page__header">
      <slot name="title" />
    </div>
    <div class="form-shell-page__body"><slot /></div>
    <div v-if="$slots.footer" class="form-shell-page__footer">
      <slot name="footer" />
    </div>
  </div>
  <a-modal
    v-else
    :open="open"
    :width="width"
    :wrap-class-name="wrapClassName"
    :mask="mask"
    centered
    destroy-on-close
    v-bind="$attrs"
  >
    <template #title><slot name="title" /></template>
    <slot />
    <template #footer><slot name="footer" /></template>
  </a-modal>
</template>

<style scoped lang="less">
.form-shell-page {
  width: min(1120px, 100%);
  margin: 0 auto;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
  box-shadow: 0 2px 8px rgb(0 0 0 / 4%);
}
.form-shell-page__header {
  padding: 20px 24px 16px;
  border-bottom: 1px solid var(--dm-border-2);
}
.form-shell-page__body {
  max-height: calc(100vh - 250px);
  overflow-y: auto;
  padding: 24px;
}
.form-shell-page__body :deep(.ant-form-item-label > label) {
  font-size: 0.14rem;
  font-weight: 600;
}
.form-shell-page__body :deep(.ant-form-item-control-input-content) {
  width: min(400px, 100%);
  max-width: 400px;
}
.form-shell-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 24px 16px;
  border-top: 1px solid var(--dm-border-2);
}
.form-shell-page__footer :deep(.ant-btn) {
  font-size: 16px;
}
</style>
