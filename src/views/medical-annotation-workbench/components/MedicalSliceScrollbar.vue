<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  current: number;
  total: number;
  loaded: Set<number>;
}>();
const emit = defineEmits<{ change: [slice: number] }>();
const { t } = useI18n();
const track = ref<HTMLElement>();
const thumbStyle = computed(() => ({
  top: `${((props.current - 0.5) / props.total) * 100}%`,
}));
const trackStyle = computed(() => ({
  // 每层独立着色，包含随机拖动后不连续的缓存片段。
  background: `linear-gradient(to bottom, ${Array.from(
    { length: props.total },
    (_, index) => {
      const color = props.loaded.has(index + 1) ? "#1677ff" : "#000";
      return `${color} ${(index / props.total) * 100}%, ${color} ${((index + 1) / props.total) * 100}%`;
    },
  ).join(", ")})`,
}));
let pointer: number | undefined;

/** 指针位置换算成层号，轨道端点分别对应第一层和最后一层。 */
function locate(event: PointerEvent): void {
  const bounds = track.value?.getBoundingClientRect();
  if (!bounds || !bounds.height) return;
  const ratio = Math.max(
    0,
    Math.min(1, (event.clientY - bounds.top) / bounds.height),
  );
  emit("change", Math.min(props.total, Math.floor(ratio * props.total) + 1));
}
/** 轨道捕获拖动，即使指针离开窄轨道也继续定位。 */
function start(event: PointerEvent): void {
  if (event.button !== 0) return;
  pointer = event.pointerId;
  track.value?.setPointerCapture(event.pointerId);
  track.value?.focus();
  locate(event);
}
/** 只有当前捕获的指针能改变层号。 */
function move(event: PointerEvent): void {
  if (pointer === event.pointerId) locate(event);
}
/** 松开、取消或丢失捕获均结束拖动。 */
function stop(): void {
  pointer = undefined;
}
/** 可访问滑块支持方向键和端点跳转，不触发工作台样本切换。 */
function keydown(event: KeyboardEvent): void {
  const moves: Record<string, number> = {
    ArrowDown: props.current + 1,
    ArrowUp: props.current - 1,
    Home: 1,
    End: props.total,
  };
  if (moves[event.key] === undefined) return;
  event.preventDefault();
  event.stopPropagation();
  emit("change", Math.max(1, Math.min(props.total, moves[event.key]!)));
}
</script>

<template>
  <div
    ref="track"
    class="medical-slice-scrollbar"
    role="slider"
    tabindex="0"
    aria-orientation="vertical"
    :aria-label="t('medicalWorkbench.slice')"
    :aria-valuemin="1"
    :aria-valuemax="total"
    :aria-valuenow="current"
    :title="t('medicalWorkbench.sliceHint')"
    :style="trackStyle"
    @pointerdown.prevent="start"
    @pointermove="move"
    @pointerup="stop"
    @pointercancel="stop"
    @lostpointercapture="stop"
    @keydown="keydown"
  >
    <span class="mss-thumb" :style="thumbStyle" />
  </div>
</template>

<style scoped>
.medical-slice-scrollbar {
  position: absolute;
  z-index: 4;
  top: 10px;
  right: 9px;
  bottom: 10px;
  width: 6px;
  border-radius: 2px;
  outline: 1px solid #20314a;
  cursor: pointer;
  touch-action: none;
}
.medical-slice-scrollbar::before {
  position: absolute;
  inset: 0 -6px;
  content: "";
}
.medical-slice-scrollbar:focus-visible {
  outline: 2px solid #8ebaff;
  outline-offset: 4px;
}
.mss-thumb {
  position: absolute;
  left: -3px;
  width: 12px;
  height: 6px;
  border: 1px solid #7595bb;
  border-radius: 4px;
  background: #dce6f5;
  transform: translateY(-50%);
  box-shadow: 0 1px 3px #000;
  pointer-events: none;
}
</style>
