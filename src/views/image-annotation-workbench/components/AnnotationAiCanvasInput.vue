<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";
import type {
  AiRegion,
  AiVisualPrompt,
} from "@/api/image-annotation-assistance";
import type { ImageAnnotationPoint } from "../types";

export type AiCanvasTask = "region" | "box" | "point";
const props = defineProps<{
  canvasElement?: HTMLElement;
  task?: AiCanvasTask;
  region?: AiRegion;
}>();
// 每个实例独立遮罩孔，允许多个工作台并行打开且不串用选区。
const maskId = `ai-region-${useId()}`;
const emit = defineEmits<{
  region: [value: AiRegion];
  prompt: [value: AiVisualPrompt];
}>();
const viewport = ref<HTMLElement>();
const draft = ref<AiRegion>();
let pointer: number | undefined;
let start: ImageAnnotationPoint | undefined;
let bounds: DOMRect | undefined;
const cursor = computed(() => (props.task ? "crosshair" : undefined));

/** 坐标基于变换后的图片区域，留白不参与选择，拖出图片则限制到边缘。 */
function pointAt(event: PointerEvent): ImageAnnotationPoint | undefined {
  if (!bounds || !bounds.width || !bounds.height) return;
  return {
    x: Math.max(
      0,
      Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100),
    ),
    y: Math.max(
      0,
      Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100),
    ),
  };
}
/** 仅提示输入阶段拦截左键，不影响工作台右键平移。 */
function handleDown(event: PointerEvent): void {
  if (!props.task || event.button !== 0 || pointer !== undefined) return;
  bounds = viewport.value?.getBoundingClientRect();
  start = pointAt(event);
  if (!start) return;
  event.preventDefault();
  event.stopPropagation();
  pointer = event.pointerId;
  viewport.value?.setPointerCapture(pointer);
  draft.value = undefined;
}
/** 选区仅绘制临时辅助框，松开前不会改动任何对象。 */
function handleMove(event: PointerEvent): void {
  if (pointer !== event.pointerId || !start) return;
  event.preventDefault();
  event.stopPropagation();
  const point = pointAt(event);
  if (point)
    draft.value = {
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(start.x - point.x),
      height: Math.abs(start.y - point.y),
    };
}
/** 单点提示立即提交；矩形必须有实际范围，避免误点生成退化对象。 */
function handleUp(event: PointerEvent): void {
  if (pointer !== event.pointerId) return;
  event.preventDefault();
  event.stopPropagation();
  const task = props.task;
  const point = pointAt(event);
  const region =
    start && point
      ? {
          x: Math.min(start.x, point.x),
          y: Math.min(start.y, point.y),
          width: Math.abs(start.x - point.x),
          height: Math.abs(start.y - point.y),
        }
      : draft.value;
  cancel();
  if (task === "point" && point) emit("prompt", { kind: "point", point });
  if (region && region.width > 0.1 && region.height > 0.1) {
    if (task === "region") emit("region", region);
    if (task === "box") emit("prompt", { kind: "box", box: region });
  }
}
/** 中断绘制不写入数据，释放捕获避免样本切换后继续接收旧手势。 */
function cancel(): void {
  if (pointer !== undefined && viewport.value?.hasPointerCapture(pointer))
    viewport.value.releasePointerCapture(pointer);
  pointer = undefined;
  start = undefined;
  bounds = undefined;
  draft.value = undefined;
}
/** 与普通画布绘制隔离；组件卸载或图像节点更换后移除监听。 */
watch(
  () => props.canvasElement?.querySelector<HTMLElement>(".ac-image-viewport"),
  (element, _, onCleanup) => {
    viewport.value = element ?? undefined;
    element?.addEventListener("pointerdown", handleDown, true);
    window.addEventListener("pointermove", handleMove, true);
    window.addEventListener("pointerup", handleUp, true);
    window.addEventListener("pointercancel", cancel, true);
    onCleanup(() => {
      cancel();
      element?.removeEventListener("pointerdown", handleDown, true);
      window.removeEventListener("pointermove", handleMove, true);
      window.removeEventListener("pointerup", handleUp, true);
      window.removeEventListener("pointercancel", cancel, true);
    });
  },
  { immediate: true, flush: "post" },
);
watch(() => props.task, cancel);
onBeforeUnmount(cancel);
</script>

<template>
  <Teleport v-if="viewport" :to="viewport">
    <svg
      class="annotation-ai-canvas-input"
      :class="{ 'aici--active': task }"
      :style="{ cursor }"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs v-if="task === 'region'">
        <mask
          :id="maskId"
          maskUnits="userSpaceOnUse"
          x="0"
          y="0"
          width="100"
          height="100"
        >
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <rect v-if="draft" v-bind="draft" fill="black" />
        </mask>
      </defs>
      <rect
        v-if="task === 'region'"
        x="0"
        y="0"
        width="100"
        height="100"
        class="aici-shade"
        :mask="`url(#${maskId})`"
      />
      <rect
        v-if="region && task !== 'region'"
        v-bind="region"
        class="aici-region"
      />
      <rect v-if="draft" v-bind="draft" class="aici-draft" />
    </svg>
  </Teleport>
</template>

<style scoped>
.annotation-ai-canvas-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 25;
  pointer-events: none;
  overflow: visible;
}
.aici--active {
  pointer-events: auto;
}
.aici-shade {
  fill: rgb(70 70 70 / 55%);
}
.aici-region,
.aici-draft {
  vector-effect: non-scaling-stroke;
  fill: rgb(22 119 255 / 8%);
  stroke: #1677ff;
  stroke-width: 1;
  stroke-dasharray: 6 4;
}
.aici-draft {
  stroke: #fff;
  fill: rgb(22 119 255 / 16%);
}
</style>
