<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { ConfigProvider, Select, theme } from "ant-design-vue";
import type { SelectValue } from "ant-design-vue/es/select";

const props = defineProps<{
  label: string;
  value: string;
  options: { value: string; label: string }[];
  borderless?: boolean;
  placeholder?: string;
}>();
const selected = computed(
  () =>
    props.value ||
    (props.options.some(({ value }) => value === "") ? "" : undefined),
);
const emit = defineEmits<{ change: [value: string] }>();
const root = ref<HTMLElement>();
const popupWidth = ref<number>();
const inputId = useId();
const canvasTheme = { algorithm: theme.darkAlgorithm };

/** The popup is outside the transformed canvas, so use the visible trigger width. */
function handleOpen(open: boolean) {
  if (open && root.value) {
    popupWidth.value = Math.max(144, root.value.getBoundingClientRect().width);
  }
}

/** Single-value fields store their original string keys in the graph. */
function handleChange(value: SelectValue) {
  if (typeof value === "string") emit("change", value);
}
</script>

<template>
  <span ref="root" class="workflow-node-select" @wheel.stop @keydown.stop>
    <label :for="inputId" class="wns-label">{{ label }}</label>
    <ConfigProvider :theme="canvasTheme">
      <Select
        :id="inputId"
        class="wns-control"
        :value="selected"
        :placeholder="placeholder"
        :options="options"
        :bordered="!borderless"
        :dropdown-match-select-width="popupWidth ?? true"
        :dropdown-style="{ minWidth: '0' }"
        :list-height="192"
        :virtual="false"
        size="small"
        @dropdown-visible-change="handleOpen"
        @change="handleChange"
      />
    </ConfigProvider>
  </span>
</template>

<style scoped>
.workflow-node-select {
  display: block;
  min-width: 0;
}
.wns-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.wns-control {
  width: 100%;
  font-size: inherit;
}
</style>
