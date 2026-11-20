<script setup lang="ts">
import { computed, ref, type CSSProperties } from "vue";
import type { FunctionPanelMode } from "../useFunctionPanels";
import { useFloatingPanel, type FloatingPanelState } from "../useFloatingPanel";
import type { PanelResizeEdge } from "../floatingPanel";

const props = defineProps<{
  mode: FunctionPanelMode;
  title: string;
  canvasElement?: HTMLElement;
  front?: boolean;
  light?: boolean;
  dockable?: boolean;
  floatingState?: FloatingPanelState;
  dockedStyle?: CSSProperties;
}>();
const emit = defineEmits<{ (event: "activate"): void }>();
const slot = ref<HTMLElement>();
const floating = computed(
  () => props.mode === "floating" && Boolean(props.canvasElement),
);
const {
  style,
  interacting: dragging,
  start,
  stop,
} = useFloatingPanel(
  () => (floating.value ? props.canvasElement : undefined),
  slot,
  props.floatingState,
);
// Teleport根节点不自动继承style，停靠高度需要显式绑定到真实section。
const panelStyle = computed(() =>
  floating.value ? style.value : props.dockedStyle,
);
const resizeEdges: PanelResizeEdge[] = [
  "n",
  "s",
  "e",
  "w",
  "ne",
  "nw",
  "se",
  "sw",
];

/** 只有悬窗标题空白可拖动，操作按钮和输入控件不启动移动。 */
function handlePointerDown(event: PointerEvent): void {
  if (!floating.value || !(event.target instanceof Element)) return;
  emit("activate");
  const header = event.target.closest<HTMLElement>(".arp-header, .adp-header");
  if (!header || event.target.closest("button, input")) return;
  start(event);
}
</script>

<template>
  <!-- Vue 3.2 keeps the old Teleport target when disabled before the canvas mounts. Rebind once when the canvas becomes available; mode changes retain the same form. -->
  <Teleport
    :key="props.canvasElement ? 'canvas-ready' : 'canvas-pending'"
    :to="props.canvasElement || 'body'"
    :disabled="!floating"
  >
    <section
      ref="slot"
      class="annotation-function-panel"
      :class="{
        'afp--floating': floating,
        'afp--fixed': mode === 'fixed',
        'afp--front': front,
        'afp--dragging': dragging,
        'afp--light': light,
        'afp--docked': dockable && !floating,
      }"
      :style="panelStyle"
      :data-panel-mode="mode"
      role="region"
      :aria-label="title"
      @pointerdown="handlePointerDown"
      @lostpointercapture="stop"
    >
      <slot />
      <template v-if="floating">
        <div
          v-for="edge in resizeEdges"
          :key="edge"
          class="afp-resize-handle"
          :class="`afp-resize-handle--${edge}`"
          :data-resize-edge="edge"
          aria-hidden="true"
          @pointerdown.stop="start($event, edge)"
        />
      </template>
    </section>
  </Teleport>
</template>

<style scoped>
.annotation-function-panel {
  --afp-border: var(--iaw-card-border, #20314a);
  --afp-bg: var(--iaw-card-bg, #0b1220);
  --afp-text: var(--iaw-text, #dce6f5);
  --avl-background: var(--iaw-card-bg, #0b1220);
  --avl-border: var(--iaw-card-border, #20314a);
  --avl-text: var(--iaw-text, #dce6f5);
  --avl-text-secondary: var(--iaw-text-secondary, #b7c4d7);
  --avl-text-muted: var(--iaw-text-muted, #8798b1);
  color: var(--afp-text);
  font:
    14px Avenir,
    Helvetica,
    Arial,
    sans-serif;
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
}
.afp--light {
  --afp-border: var(--iaw-light-border, #f0f0f0);
  --afp-bg: var(--iaw-light-card, #fff);
  --afp-text: var(--iaw-light-text-primary, #1f1f1f);
  --avl-background: var(--iaw-light-card, #fff);
  --avl-border: var(--iaw-light-border, #e5e7eb);
  --avl-text: var(--iaw-light-text-primary, #111827);
  --avl-text-secondary: var(--iaw-light-text-secondary, #4b5563);
  --avl-text-muted: var(--iaw-light-text-muted, #6b7280);
}
.afp--docked {
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid var(--afp-border);
  border-right: 0;
  border-radius: var(--iaw-card-radius, 8px) 0 0 var(--iaw-card-radius, 8px);
  background: var(--afp-bg);
}
.afp--docked > :deep(.arp-content) {
  border-radius: 0;
}
.afp--floating {
  position: absolute;
  z-index: 32;
  top: 0;
  right: 0;
  width: min(320px, 100%);
  min-width: 200px;
  min-height: 200px;
  height: 100%;
  align-items: flex-start;
  pointer-events: none;
}
.afp--front {
  z-index: 33;
}
.afp--floating > :deep(.arp-content) {
  box-sizing: border-box;
  height: 100%;
  border: 1px solid var(--afp-border);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--afp-bg);
  color: var(--afp-text);
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
  pointer-events: auto;
}
.afp--floating.afp--light > :deep(.arp-content) {
  box-shadow: none;
}
.afp--floating :deep(.arp-header),
.afp--floating :deep(.adp-header) {
  cursor: grab;
  touch-action: none;
}
.afp--dragging :deep(.arp-header),
.afp--dragging :deep(.adp-header) {
  cursor: grabbing;
  user-select: none;
}
.afp-resize-handle {
  position: absolute;
  z-index: 2;
  pointer-events: auto;
  touch-action: none;
}
.afp-resize-handle--n,
.afp-resize-handle--s {
  left: 6px;
  right: 6px;
  height: 6px;
  cursor: ns-resize;
}
.afp-resize-handle--n {
  top: -3px;
}
.afp-resize-handle--s {
  bottom: -3px;
}
.afp-resize-handle--w,
.afp-resize-handle--e {
  top: 6px;
  bottom: 6px;
  width: 6px;
  cursor: ew-resize;
}
.afp-resize-handle--w {
  left: -3px;
}
.afp-resize-handle--e {
  right: -3px;
}
.afp-resize-handle--nw,
.afp-resize-handle--ne,
.afp-resize-handle--sw,
.afp-resize-handle--se {
  width: 10px;
  height: 10px;
}
.afp-resize-handle--nw,
.afp-resize-handle--ne {
  top: -3px;
}
.afp-resize-handle--sw,
.afp-resize-handle--se {
  bottom: -3px;
}
.afp-resize-handle--nw,
.afp-resize-handle--sw {
  left: -3px;
}
.afp-resize-handle--ne,
.afp-resize-handle--se {
  right: -3px;
}
.afp-resize-handle--nw,
.afp-resize-handle--se {
  cursor: nwse-resize;
}
.afp-resize-handle--ne,
.afp-resize-handle--sw {
  cursor: nesw-resize;
}
</style>

<style lang="less">
@import "../panel-theme.less";
@import "../panel-content.less";
.annotation-function-panel {
  .arp-content {
    display: flex;
    min-width: 0;
    min-height: 0;
    flex: 1;
    flex-direction: column;
    overflow: hidden;
    border-radius: 8px 0 0 8px;
    background: var(--iaw-card-bg, #0b1220);
  }
  .arp-attributes-pane > :is(.annotation-detail-panel, .pc-business-host) {
    width: 100%;
    height: 100%;
    min-width: 0;
    flex: 1;
    border: 0;
    border-radius: 0;
    box-shadow: none;
  }
  .arp-attributes-empty {
    padding: 12px;
    color: var(--iaw-text-muted, #8798b1);
  }
  .arp-sample-comment {
    box-sizing: border-box;
    display: grid;
    width: 30px;
    height: 30px;
    flex-shrink: 0;
    padding: 0;
    place-items: center;
    border: 1px solid var(--iaw-control-border, #2a405d);
    border-radius: 4px;
    background: var(--iaw-input-bg, #111c2d);
    color: var(--iaw-text-secondary, #b7c4d7);
    cursor: pointer;
    font-size: 16px;
    align-self: center;
    line-height: 1;
  }
  .arp-sample-comment:hover:not(:disabled) {
    border-color: var(--dm-primary);
    color: var(--dm-primary-hover);
  }
  .arp-sample-comment:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
</style>
