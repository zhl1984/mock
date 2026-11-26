<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { parseTrialTargets } from "./trial-targets";

const props = defineProps<{ targets: ReturnType<typeof parseTrialTargets> }>();
const { t } = useI18n();
const active = ref<number>();
const placement = ref<"left" | "right">("right");
let dismiss: ReturnType<typeof setTimeout> | undefined;

const target = computed(() =>
  active.value === undefined ? undefined : props.targets[active.value],
);
const popupStyle = computed(() => {
  if (!target.value) return;
  const { left, top, width } = target.value.style;
  return {
    "--ptt-anchor-x":
      placement.value === "left"
        ? `calc(${left} - var(--ptt-width) - 8px)`
        : `calc(${left} + ${width} + 8px)`,
    "--ptt-anchor-y": top,
  };
});

/** Keep the floating content open while the pointer crosses the gap. */
function cancelDismiss(): void {
  clearTimeout(dismiss);
}

/** Clear the active target immediately when its sample or results change. */
function hide(): void {
  cancelDismiss();
  active.value = undefined;
}

/** Place the popup beside the selected box using the actual image width. */
function show(index: number, event: Event): void {
  const box = event.currentTarget;
  if (!(box instanceof HTMLElement) || !box.parentElement) return;
  const bounds = box.parentElement.getBoundingClientRect();
  const rect = box.getBoundingClientRect();
  const width = Math.min(240, bounds.width - 16);
  placement.value = bounds.right - rect.right >= width + 16 ? "right" : "left";
  cancelDismiss();
  active.value = index;
}

/** Allow the pointer to move from a target to the scrollable attributes. */
function scheduleDismiss(): void {
  cancelDismiss();
  dismiss = setTimeout(hide, 250);
}

/** Use the same accessible label for fallback target names and empty details. */
function targetName(index: number): string {
  return (
    props.targets[index]?.label ||
    t("promptTemplates.trial.target", { index: index + 1 })
  );
}

watch(() => props.targets, hide);
onBeforeUnmount(cancelDismiss);
</script>

<template>
  <div class="prompt-trial-targets" @keydown.esc="hide">
    <button
      v-for="(item, index) in targets"
      :key="index"
      type="button"
      class="ptt-box"
      :style="item.style"
      :aria-label="targetName(index)"
      @mouseenter="show(index, $event)"
      @mouseleave="scheduleDismiss"
      @focus="show(index, $event)"
      @blur="scheduleDismiss"
    />
    <div
      v-if="target && active !== undefined"
      class="ptt-popup font-base"
      :style="popupStyle"
      role="region"
      :aria-label="targetName(active)"
      tabindex="0"
      @mouseenter="cancelDismiss"
      @mouseleave="scheduleDismiss"
      @focus="cancelDismiss"
      @blur="scheduleDismiss"
    >
      <div v-if="target.label || !target.attributes.length">
        {{ targetName(active) }}
      </div>
      <div v-for="[name, value] in target.attributes" :key="name">
        {{ name }}：{{ value }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.prompt-trial-targets {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.ptt-box,
.ptt-popup {
  position: absolute;
  pointer-events: auto;
}
.ptt-box {
  padding: 0;
  border: 2px solid var(--ant-color-primary, #1677ff);
  background: transparent;
  cursor: pointer;
}
/* Clamp the popup inside the image even when neither side fits. */
.ptt-popup {
  --ptt-width: min(240px, calc(100% - 16px));
  --ptt-max-height: min(320px, 40dvh, calc(100% - 16px));
  z-index: 1;
  box-sizing: border-box;
  width: var(--ptt-width);
  max-height: var(--ptt-max-height);
  left: clamp(8px, var(--ptt-anchor-x), calc(100% - var(--ptt-width) - 8px));
  top: clamp(
    8px,
    var(--ptt-anchor-y),
    calc(100% - var(--ptt-max-height) - 8px)
  );
  padding: 6px 8px;
  border-radius: 6px;
  background: rgb(0 0 0 / 88%);
  color: #fff;
  overflow-y: auto;
  overscroll-behavior: contain;
  overflow-wrap: anywhere;
}
</style>
