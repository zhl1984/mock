<script setup lang="ts">
import { ref, shallowRef, watch, type CSSProperties } from "vue";
import {
  getMedicalIntensityFrame,
  type MedicalIntensityFrame,
} from "@/api/medical-measurement";
import { renderMedicalWindow, type MedicalWindowValues } from "../windowing";

const props = defineProps<{
  slice: number;
  imageUrl: string;
  imageName: string;
  appearance: CSSProperties;
  preset: MedicalWindowValues;
}>();
const emit = defineEmits<{ unavailable: [value: boolean] }>();
const frame = shallowRef<MedicalIntensityFrame>();
const canvas = ref<HTMLCanvasElement>();
const rendered = ref(false);
let pixels: ImageData | undefined;

// 切层后先显示当前 JPEG。旧图层的解码晚到时不能覆盖当前画面。
watch(
  () => props.slice,
  async (slice, _, onCleanup) => {
    let current = true;
    onCleanup(() => {
      current = false;
    });
    frame.value = undefined;
    rendered.value = false;
    emit("unavailable", false);
    try {
      const next = await getMedicalIntensityFrame(slice);
      if (current) frame.value = next;
    } catch {
      if (current) emit("unavailable", true);
    }
  },
  { immediate: true },
);

watch(
  [frame, canvas, () => props.preset],
  ([source, target, preset]) => {
    if (!source || !target) return;
    const context = target.getContext("2d");
    if (!context) {
      emit("unavailable", true);
      return;
    }
    if (target.width !== source.width || target.height !== source.height) {
      target.width = source.width;
      target.height = source.height;
    }
    // 悬停切换时复用 RGBA 缓冲和已加载的 HU，避免重复解码。
    if (
      !pixels ||
      pixels.width !== source.width ||
      pixels.height !== source.height
    )
      pixels = context.createImageData(source.width, source.height);
    renderMedicalWindow(source.values, pixels.data, preset);
    context.putImageData(pixels, 0, 0);
    rendered.value = true;
  },
  { flush: "post" },
);
</script>

<template>
  <img
    v-show="!rendered"
    class="medical-window-image"
    :src="imageUrl"
    :alt="imageName"
    :style="appearance"
    draggable="false"
  />
  <canvas
    v-show="rendered"
    ref="canvas"
    class="medical-window-image"
    role="img"
    :aria-label="imageName"
    :style="appearance"
  />
</template>

<style scoped>
.medical-window-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  user-select: none;
}
</style>
