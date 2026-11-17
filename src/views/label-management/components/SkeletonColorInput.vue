<script setup lang="ts">
import { computed } from "vue";
import { DEFAULT_SKELETON_EDGE_COLOR } from "../skeleton-model";

const props = defineProps<{ value: string; label: string }>();
const emit = defineEmits<{ "update:value": [value: string] }>();
// 原生颜色控件必须有合法值；空字段显示短横线，不将调色板初始色写入草稿。
const pickerValue = computed(() => props.value || DEFAULT_SKELETON_EDGE_COLOR);

/** 仅在用户实际选色后写入颜色，取消调色板不改变空值。 */
function handleColor(event: Event): void {
  emit("update:value", (event.target as HTMLInputElement).value);
}
</script>

<template>
  <span class="skeleton-color" :class="{ 'is-empty': !value }">
    <span v-if="!value" aria-hidden="true">-</span>
    <input
      type="color"
      :value="pickerValue"
      :aria-label="label"
      @input="handleColor"
      @change="handleColor"
    />
  </span>
</template>

<style scoped>
/* 保持空值可识别，并保留完整32px的原生选色点击区域。 */
.skeleton-color {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  vertical-align: middle;
  border: 1px solid var(--dm-border);
  border-radius: 4px;
  background: var(--dm-bg-container);
  color: var(--dm-text-3);
}
.skeleton-color input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 2px;
  border: 0;
  border-radius: inherit;
  background: transparent;
  cursor: pointer;
}
/* 空值的透明输入仍可聚焦和打开调色板，外框负责显示焦点。 */
.skeleton-color.is-empty input {
  opacity: 0;
}
.skeleton-color:focus-within {
  outline: 2px solid var(--dm-primary);
  outline-offset: 2px;
}
</style>
