<script setup lang="ts">
import { adjustMedicalWindow, type MedicalWindowValues } from "../windowing";

const props = defineProps<{ values: MedicalWindowValues }>();
const emit = defineEmits<{
  start: [];
  change: [values: MedicalWindowValues];
}>();

let drag:
  | { id: number; x: number; y: number; values: MedicalWindowValues }
  | undefined;

/** 捕获左键指针，在画布外松开时也能结束调整。 */
function handleStart(event: PointerEvent): void {
  if (event.button !== 0 || event.isPrimary === false || drag) return;
  const surface = event.currentTarget as HTMLElement;
  drag = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    values: props.values,
  };
  surface.setPointerCapture(event.pointerId);
  event.preventDefault();
  emit("start");
}

/** 相对拖动起点计算数值，避免事件频率影响调整幅度。 */
function handleMove(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.id) return;
  emit(
    "change",
    adjustMedicalWindow(
      drag.values,
      event.clientX - drag.x,
      event.clientY - drag.y,
    ),
  );
}

/** 松开时处理指针最后位置，取消时保留最近显示的数值。 */
function handleEnd(event: PointerEvent): void {
  if (event.type === "pointerup") handleMove(event);
  if (event.pointerId === drag?.id) drag = undefined;
}
</script>

<template>
  <div
    class="medical-window-drag"
    aria-hidden="true"
    @pointerdown.stop="handleStart"
    @pointermove.stop="handleMove"
    @pointerup.stop="handleEnd"
    @pointercancel.stop="handleEnd"
    @lostpointercapture.stop="handleEnd"
  />
</template>

<style scoped>
.medical-window-drag {
  position: absolute;
  z-index: 11;
  inset: 0;
  cursor: crosshair;
}
</style>
