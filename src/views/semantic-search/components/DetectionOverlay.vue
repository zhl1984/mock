<script setup lang="ts">
import { computed } from "vue";
import type { ImageAnnotation } from "@/api/semantic-search/annotation";
import { detectionColors } from "../annotation-presentation";
import { useSearchText } from "../useText";
const props = defineProps<{ annotation: ImageAnnotation; selected?: string }>();
const emit = defineEmits<{ select: [id: string] }>();
const { tr } = useSearchText();
// 百分比坐标跟随父图片实际尺寸，父容器统一负责旋转与缩放。
const boxes = computed(() =>
  props.annotation.objects.map((object) => ({
    ...object,
    caption:
      object.score === null
        ? object.label
        : `${object.label} ${object.score.toFixed(2)}`,
    description: `${object.label} · ${tr("modelSelfScore")} ${object.score === null ? "--" : object.score.toFixed(2)}`,
    style: {
      left: `${(object.bbox[0] / props.annotation.width) * 100}%`,
      top: `${(object.bbox[1] / props.annotation.height) * 100}%`,
      width: `${((object.bbox[2] - object.bbox[0]) / props.annotation.width) * 100}%`,
      height: `${((object.bbox[3] - object.bbox[1]) / props.annotation.height) * 100}%`,
      "--dob-color": detectionColors[object.label],
    },
  })),
);
</script>
<template>
  <div class="detection-overlay">
    <button
      v-for="box in boxes"
      :key="box.id"
      type="button"
      class="dob-box"
      :class="{ 'dob-box--selected': selected === box.id }"
      :style="box.style"
      :aria-label="box.description"
      :title="box.description"
      :aria-pressed="selected === box.id"
      @click.stop="emit('select', box.id)"
    >
      <span class="dob-label font-xs">{{ box.caption }}</span>
    </button>
  </div>
</template>
<style scoped>
.detection-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.dob-box {
  position: absolute;
  border: 2px solid var(--dob-color);
  color: var(--dob-color);
  background: transparent;
  padding: 0;
  pointer-events: auto;
  cursor: pointer;
}
.dob-box--selected {
  border-width: 3px;
  background: color-mix(in srgb, currentColor 15%, transparent);
  z-index: 1;
}
.dob-box:focus-visible {
  outline: 2px solid white;
  outline-offset: 2px;
}
.dob-label {
  position: absolute;
  left: -2px;
  top: 0;
  transform: translateY(-100%);
  white-space: nowrap;
  line-height: 20px;
  background: var(--dob-color);
  color: white;
  padding: 0 4px;
}
</style>
