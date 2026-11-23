<script setup lang="ts">
import { SearchOutlined } from "@ant-design/icons-vue";
import AnnotationPanelFilterButton from "./AnnotationPanelFilterButton.vue";
defineProps<{
  modelValue: string;
  label: string;
  placeholder: string;
  showFilter?: boolean;
  filterLabel?: string;
  filterTitle?: string;
}>();
const emit = defineEmits<{
  (event: "update:modelValue", value: string): void;
}>();
/** 原生输入事件统一转换，避免两版组件库的文本基线和padding差异。 */
function handleInput(event: Event): void {
  emit("update:modelValue", (event.target as HTMLInputElement).value);
}
</script>
<template>
  <div class="annotation-panel-search arp-search-row">
    <div class="arp-search">
      <SearchOutlined /><input
        :value="modelValue"
        :aria-label="label"
        :placeholder="placeholder"
        @input="handleInput"
      />
    </div>
    <slot name="filter"
      ><AnnotationPanelFilterButton
        v-if="showFilter"
        :label="filterLabel || label"
        :title="filterTitle"
    /></slot>
  </div>
</template>
<style scoped>
.annotation-panel-search {
  box-sizing: border-box;
  display: flex;
  height: 48px;
  flex: 0 0 48px;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 8px 12px;
  font:
    14px Avenir,
    Helvetica,
    Arial,
    sans-serif;
}
.arp-search {
  box-sizing: border-box;
  display: flex;
  min-width: 0;
  height: 32px;
  flex: 1;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 0 10px;
  border: 1px solid var(--iaw-control-border, #2a405d);
  border-radius: 4px;
  background: var(--iaw-section-bg, #0f1726);
  color: var(--iaw-text-muted, #8798b1);
}
.arp-search input {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  margin: 0;
  padding: 1px 2px;
  border: 0;
  border-radius: 0;
  outline: 0;
  background: transparent;
  color: var(--iaw-text, #dce6f5);
  font:
    13px Avenir,
    Helvetica,
    Arial,
    sans-serif;
}
.arp-search input::placeholder {
  color: var(--iaw-text-muted, #8798b1);
  opacity: 1;
}
</style>
