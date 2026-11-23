<script setup lang="ts">
import { computed, ref, type Component } from "vue";
import {
  ExportOutlined,
  PushpinFilled,
  PushpinOutlined,
} from "@ant-design/icons-vue";
import type { FunctionPanelMode } from "../useFunctionPanels";

const props = defineProps<{
  mode: FunctionPanelMode;
  title: string;
  light?: boolean;
  overlayComponent: Component;
  legacyPopover?: boolean;
  labels: Record<FunctionPanelMode, string>;
}>();
const emit = defineEmits<{
  (event: "change", mode: FunctionPanelMode): void;
}>();
const open = ref(false);
const modes: FunctionPanelMode[] = ["unfixed", "fixed", "floating"];
const icons = {
  floating: ExportOutlined,
  fixed: PushpinFilled,
  unfixed: PushpinOutlined,
};
// 触发按钮及菜单共用图标语义，方向调整只作用于对应状态。
const iconClass = computed(() => `apm-icon apm-icon--${props.mode}`);
const options = computed(() =>
  modes.map((mode) => ({
    mode,
    label: props.labels[mode],
    icon: icons[mode],
    iconClass: `apm-icon apm-icon--${mode}`,
  })),
);
const popoverClass = computed(
  () =>
    `annotation-panel-mode-popover${props.light ? " apm-popover--light" : ""}`,
);
const label = computed(() => props.title + "：" + props.labels[props.mode]);
/** 仅适配现有两个Ant版本的可见性接口，三端共用同一菜单与样式。 */
function updateOpen(value: boolean): void {
  open.value = value;
}
const popoverBindings = computed(() =>
  props.legacyPopover
    ? { visible: open.value, "onUpdate:visible": updateOpen }
    : { open: open.value, "onUpdate:open": updateOpen },
);
/** 常规选项始终发送激活命令；当前固定/悬窗只收起，避免重置窗口。 */
function selectMode(mode: FunctionPanelMode): void {
  open.value = false;
  if (mode === "unfixed" || mode !== props.mode) emit("change", mode);
}
</script>

<template>
  <component
    :is="overlayComponent"
    v-bind="popoverBindings"
    trigger="click"
    placement="leftTop"
    :arrow="false"
    :destroy-tooltip-on-hide="true"
    :overlay-class-name="popoverClass"
  >
    <template #content>
      <div
        class="apm-menu"
        role="menu"
        :aria-label="label"
        @pointerdown.stop
        @keydown.esc.stop="open = false"
      >
        <button
          v-for="option in options"
          :key="option.mode"
          class="apm-menu-option"
          type="button"
          role="menuitemradio"
          :aria-checked="option.mode === mode"
          @click="selectMode(option.mode)"
        >
          <component
            :is="option.icon"
            :class="option.iconClass"
            aria-hidden="true"
          />
          <span>{{ option.label }}</span>
        </button>
      </div>
    </template>
    <button
      class="annotation-panel-mode-button"
      :class="{ 'apm--light': light }"
      type="button"
      :aria-label="label"
      :title="label"
      aria-haspopup="menu"
      :aria-expanded="open"
      @keydown.esc.stop="open = false"
    >
      <component :is="icons[mode]" :class="iconClass" aria-hidden="true" />
    </button>
  </component>
</template>

<style scoped>
.annotation-panel-mode-button {
  box-sizing: border-box;
  display: grid;
  width: 24px;
  height: 24px;
  flex: 0 0 24px;
  padding: 0;
  margin: 0;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--iaw-text-muted, #8798b1);
  cursor: pointer;
  font:
    14px Avenir,
    Helvetica,
    Arial,
    sans-serif;
}
.annotation-panel-mode-button:hover {
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
}
.apm-icon {
  font-size: 14px;
  line-height: 1;
}
.apm-icon--fixed {
  transform: rotate(-45deg);
}
.apm-icon--floating {
  transform: scaleX(-1);
}
.apm--light {
  color: var(--iaw-light-text-muted, #595959);
}
</style>

<style lang="less">
@import "../panel-mode-menu.less";
</style>
