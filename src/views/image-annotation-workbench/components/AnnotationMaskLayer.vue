<script setup lang="ts">
import { ref, watchEffect } from "vue";
import type { AnnotationMaskData } from "../types";
import { decodeMask } from "../mask";

const props = defineProps<{
  mask: AnnotationMaskData;
  color: string;
  selected?: boolean;
}>();
const canvas = ref<HTMLCanvasElement>();

// 每个对象独立着色，擦除只改变自身像素，不会擦掉下面的其他对象。
watchEffect(() => {
  const element = canvas.value;
  if (!element) return;
  element.width = props.mask.width;
  element.height = props.mask.height;
  const context = element.getContext("2d");
  if (!context) return;
  const pixels = decodeMask(props.mask);
  const image = context.createImageData(element.width, element.height);
  const color = props.color.replace("#", "");
  const channels = [0, 2, 4].map((offset) =>
    parseInt(color.slice(offset, offset + 2), 16),
  );
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue;
    const x = i % element.width;
    const edge =
      x === 0 ||
      x === element.width - 1 ||
      !pixels[i - 1] ||
      !pixels[i + 1] ||
      !pixels[i - element.width] ||
      !pixels[i + element.width];
    const offset = i * 4;
    image.data[offset] = channels[0];
    image.data[offset + 1] = channels[1];
    image.data[offset + 2] = channels[2];
    image.data[offset + 3] = edge ? 255 : props.selected ? 145 : 100;
  }
  context.putImageData(image, 0, 0);
});
</script>

<template>
  <canvas ref="canvas" class="annotation-mask-layer" aria-hidden="true" />
</template>

<style scoped>
.annotation-mask-layer {
  position: absolute;
  inset: 0;
  z-index: 5;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
