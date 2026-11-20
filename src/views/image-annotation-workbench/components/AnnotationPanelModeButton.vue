<script setup lang="ts">
import { computed } from "vue";
import { Popover } from "ant-design-vue";
import { useI18n } from "vue-i18n";
import AnnotationPanelModeControl from "./AnnotationPanelModeControl.vue";
import type { FunctionPanelMode } from "../useFunctionPanels";
const props = defineProps<{
  mode: FunctionPanelMode;
  title: string;
  light?: boolean;
}>();
const emit = defineEmits<{
  (event: "change", mode: FunctionPanelMode): void;
}>();
const { t } = useI18n();
// 业务包装只提供语言，菜单及按钮在三种设计器中共享。
const labels = computed(() => ({
  unfixed: t("imageAnnotationWorkbench.panelMode.unfixed"),
  fixed: t("imageAnnotationWorkbench.panelMode.fixed"),
  floating: t("imageAnnotationWorkbench.panelMode.floating"),
}));
</script>
<template>
  <AnnotationPanelModeControl
    v-bind="props"
    :overlay-component="Popover"
    :labels="labels"
    @change="emit('change', $event)"
  />
</template>
