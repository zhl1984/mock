<script setup lang="ts">
import { useI18n } from "vue-i18n";
import type { PanelConfig } from "../types";

defineProps<{
  busy: boolean;
  tracking: boolean;
  elapsed: string;
  buttons: PanelConfig[];
}>();
const emit = defineEmits<{
  action: [action: "draft" | "submit" | "pass" | "reject"];
  tracking: [enabled: boolean];
  open: [id: string];
}>();
const { t } = useI18n();
const actions = ["draft", "submit", "pass", "reject"] as const;
/** 按钮文案来自场景配置，不从节点 ID 猜测个性化标题。 */
function buttonLabel(panel: PanelConfig) {
  return panel.createBy === "init"
    ? panel.layoutId
    : t(panel.createBy.labelKey);
}
/** Ant Switch 允许字符串值，通用头部只向宿主交付布尔状态。 */
function handleTracking(value: boolean | string | number) {
  emit("tracking", value === true);
}
</script>

<template>
  <header class="common-header flex-between flex-wrap pd-12 gap-12">
    <div class="items-center flex-wrap gap-12">
      <slot name="leading" />
      <a-switch :checked="tracking" @change="handleTracking" />
      <span>{{ t("scenarioWorkbench.tracking") }}</span>
      <strong>{{
        tracking ? elapsed : t("scenarioWorkbench.notTracking")
      }}</strong>
      <a-tooltip :title="t('scenarioWorkbench.trackingHint')"
        ><span class="ch-hint font-sm">{{
          t("scenarioWorkbench.trackingHint")
        }}</span></a-tooltip
      >
    </div>
    <div class="items-center flex-wrap gap-8">
      <slot name="actions" />
      <a-button
        v-for="button in buttons"
        :key="button.id"
        @click="emit('open', button.id)"
        >{{ buttonLabel(button) }}</a-button
      >
      <a-button
        v-for="action in actions"
        :key="action"
        :loading="busy"
        @click="emit('action', action)"
        >{{ t(`scenarioWorkbench.${action}`) }}</a-button
      >
    </div>
    <slot />
  </header>
</template>

<style scoped>
.common-header {
  background: var(--dm-bg-container);
  border: 1px solid var(--dm-border);
  border-radius: 8px;
}
.ch-hint {
  color: var(--dm-text-3);
}
</style>
