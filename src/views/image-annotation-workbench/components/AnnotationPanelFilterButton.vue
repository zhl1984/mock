<script setup lang="ts">
import { FilterOutlined } from "@ant-design/icons-vue";
defineProps<{
  label: string;
  title?: string;
  active?: boolean;
  disabled?: boolean;
}>();
</script>
<template>
  <button
    class="annotation-panel-filter-button arp-filter-button"
    :class="{ 'apf--active': active }"
    type="button"
    :aria-label="label"
    :title="title || label"
    :disabled="disabled"
  >
    <FilterOutlined />
  </button>
</template>
<style scoped>
.annotation-panel-filter-button {
  box-sizing: border-box;
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  margin: 0;
  padding: 1px 6px;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-section-bg, #0f1726);
  color: var(--iaw-text-muted, #8798b1);
  cursor: default;
  font:
    17px Avenir,
    Helvetica,
    Arial,
    sans-serif;
}
.apf--active {
  color: var(--dm-primary-hover, #3c89e8);
  border-color: var(--dm-primary, #1668dc);
  background: var(--dm-primary-bg, #14243a);
}
.annotation-panel-filter-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
