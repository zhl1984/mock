<script setup lang="ts">
import { CloseCircleOutlined } from "@ant-design/icons-vue";
defineProps<{
  title: string;
  closeLabel: string;
  closeTitle?: string;
  hideClose?: boolean;
}>();
const emit = defineEmits<{
  (event: "close"): void;
  (event: "drag-start", value: PointerEvent): void;
}>();
/** 标题拖动由工作区管理；按钮和表单控件永远不触发拖动。 */
function handlePointerDown(event: PointerEvent): void {
  if (event.target instanceof Element && event.target.closest("button, input"))
    return;
  emit("drag-start", event);
}
</script>
<template>
  <header
    class="annotation-panel-header arp-header"
    @pointerdown="handlePointerDown"
  >
    <div class="aph-heading">
      <strong>{{ title }}</strong
      ><slot name="title-actions" />
    </div>
    <slot name="before-actions" />
    <div class="arp-header-actions">
      <slot name="actions" /><button
        v-if="!hideClose"
        type="button"
        class="arp-close-button"
        :aria-label="closeLabel"
        :title="closeTitle || closeLabel"
        @click="emit('close')"
      >
        <CloseCircleOutlined />
      </button>
    </div>
  </header>
</template>
<style scoped>
.annotation-panel-header {
  box-sizing: border-box;
  display: flex;
  height: var(--iaw-panel-header-height, 48px);
  min-height: var(--iaw-panel-header-height, 48px);
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0;
  padding: 12px;
  border: 0;
  border-bottom: 1px solid var(--iaw-card-border, #20314a);
  background: var(--iaw-card-bg, #0b1220);
  color: var(--iaw-text, #dce6f5);
  font:
    14px Avenir,
    Helvetica,
    Arial,
    sans-serif;
}
.aph-heading {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}
.aph-heading strong {
  margin: 0;
  color: inherit;
  font-size: 16px;
  font-weight: 700;
  line-height: normal;
}
.arp-header-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.arp-close-button {
  box-sizing: border-box;
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  place-items: center;
  margin: 0;
  padding: 1px 6px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--iaw-text-muted, #8798b1);
  cursor: pointer;
  font:
    18px Avenir,
    Helvetica,
    Arial,
    sans-serif;
}
.arp-close-button:hover {
  color: var(--iaw-text-hover, #eef4ff);
}
</style>
