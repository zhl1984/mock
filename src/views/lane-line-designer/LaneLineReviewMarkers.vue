<script setup lang="ts">
import { useI18n } from "vue-i18n";
import type {
  ImageAnnotationComment,
  ImageAnnotationPoint,
} from "@/views/image-annotation-workbench/types";

defineProps<{
  comments: ImageAnnotationComment[];
  draftPoint?: ImageAnnotationPoint;
  zoom: number;
  light?: boolean;
}>();
const { t } = useI18n();
</script>

<template>
  <div
    class="lr-markers"
    :class="{ 'lr-markers--light': light }"
    :style="{ '--lr-inverse-zoom': 1 / zoom }"
  >
    <template v-for="comment in comments" :key="comment.id">
      <div
        v-if="comment.point"
        class="lr-marker"
        :class="{
          'lr-marker--right': comment.point.x >= 50,
          'lr-marker--bottom': comment.point.y >= 50,
          'lr-marker--suggestion': comment.type === 'suggestion',
        }"
        :style="{ left: `${comment.point.x}%`, top: `${comment.point.y}%` }"
      >
        <span class="lr-dot" />
        <div class="lr-note">
          <span class="lr-type font-xs">{{
            t(
              comment.type === "must-fix"
                ? "imageAnnotationWorkbench.mustFix"
                : "imageAnnotationWorkbench.suggestion",
            )
          }}</span>
          <span class="lr-content font-sm">{{ comment.reason }}</span>
        </div>
      </div>
    </template>
    <div
      v-if="draftPoint"
      class="lr-marker"
      :style="{ left: `${draftPoint.x}%`, top: `${draftPoint.y}%` }"
      aria-hidden="true"
    >
      <span class="lr-dot" />
    </div>
  </div>
</template>

<style scoped lang="less">
.lr-markers {
  position: absolute;
  z-index: 12;
  inset: 0;
  pointer-events: none;
  --lr-text: #eef4ff;
  --lr-background: rgb(15 23 38 / 75%);
}
.lr-markers--light {
  --lr-text: #172338;
  --lr-background: rgb(255 255 255 / 80%);
}
.lr-marker {
  position: absolute;
  transform: scale(var(--lr-inverse-zoom));
  transform-origin: 0 0;
  --lr-type-color: #f06b6b;
}
.lr-marker--suggestion {
  --lr-type-color: #f2ad4b;
}
.lr-markers--light .lr-marker {
  --lr-type-color: #a42632;
}
.lr-markers--light .lr-marker--suggestion {
  --lr-type-color: #865400;
}
.lr-dot {
  position: absolute;
  width: 8px;
  height: 8px;
  box-sizing: border-box;
  border: 1px solid #fff;
  border-radius: 50%;
  background: var(--lr-type-color);
  transform: translate(-50%, -50%);
}
.lr-note {
  position: absolute;
  top: 0;
  left: 10px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  width: max-content;
  max-width: 250px;
  padding: 6px 8px;
  border: 1px solid var(--lr-type-color);
  border-radius: 4px;
  color: var(--lr-text);
  background: var(--lr-background);
}
.lr-marker--right .lr-note {
  right: 10px;
  left: auto;
}
.lr-marker--bottom .lr-note {
  top: auto;
  bottom: 0;
}
.lr-type {
  flex: none;
  padding: 1px 6px;
  border: 1px solid currentColor;
  border-radius: 999px;
  color: var(--lr-type-color);
}
.lr-content {
  min-width: 0;
  max-width: 100%;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
