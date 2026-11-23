<script setup lang="ts">
defineProps<{ label: string }>();
const emit = defineEmits<{
  (event: "resize-start", value: PointerEvent): void;
  (event: "resize-key", value: KeyboardEvent): void;
}>();
</script>
<template>
  <div
    class="arp-height-resizer"
    role="separator"
    aria-orientation="horizontal"
    :aria-label="label"
    tabindex="0"
    @pointerdown="emit('resize-start', $event)"
    @keydown="emit('resize-key', $event)"
  />
</template>
<style scoped>
.arp-height-resizer {
  height: 12px;
  flex: 0 0 12px;
  background: var(--arp-dock-gap, var(--iaw-page-bg, #070b12));
  cursor: ns-resize;
  touch-action: none;
}
.arp-height-resizer:hover,
.arp-height-resizer:focus-visible {
  background: var(--dm-primary);
  outline: 0;
}
</style>
