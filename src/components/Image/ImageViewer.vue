<script setup lang="ts">
import type { ImageLoadMode, ImageTransition } from "@/components/Image/types";
import { computed, ref, watch, onBeforeUnmount, nextTick } from "vue";
import { useI18n } from "vue-i18n";
import {
  Button as AButton,
  Tooltip as ATooltip,
  message,
} from "ant-design-vue";
import { downloadImageApi } from "@/api/image";
import ImageLoader from "@/components/Image/ImageLoader.vue";
import { normalizeImage, clampIndex, type ImageSource } from "./types";
import {
  RotateRightOutlined,
  ZoomOutOutlined,
  ZoomInOutlined,
  ExpandOutlined,
  DownloadOutlined,
  LeftOutlined,
  RightOutlined,
} from "@ant-design/icons-vue";
defineOptions({ name: "ImageViewer" });
const props = withDefaults(
  defineProps<{
    data: ImageSource | ImageSource[];
    value?: number;
    loadMode?: ImageLoadMode;
    transition?: ImageTransition;
    loadStrategy?: "on-demand" | "preload";
  }>(),
  {
    loadMode: "direct",
    transition: "thumbnail",
    value: 0,
    loadStrategy: "on-demand",
  },
);
const emit = defineEmits<{
  "update:value": [value: number];
  change: [value: number];
  error: [error: unknown];
}>();
const { t } = useI18n();
const viewport = ref<HTMLElement>();
const images = computed(() =>
  (Array.isArray(props.data) ? props.data : [props.data]).map(normalizeImage),
);
const index = ref(0);
const scale = ref(1);
const angle = ref(0);
const x = ref(0);
const y = ref(0);
const ready = ref(false);
const busy = ref(false);
const original = ref(false);
const originalSize = ref<{ width: number; height: number }>();
const current = computed(() => images.value[index.value]);
const source = computed(() =>
  original.value ? current.value?.original : current.value?.src,
);
const multiple = computed(() => Array.isArray(props.data));
const percent = computed(() => Math.round(scale.value * 100) + "%");
const imageStyle = computed(() => ({
  transform: `translate(${x.value}px, calc(${y.value}px + 28px)) rotate(${angle.value}deg) scale(${scale.value})`,
  width: originalSize.value
    ? originalSize.value.width + "px"
    : "calc(100% - 100px)",
  height: originalSize.value
    ? originalSize.value.height + "px"
    : "calc(100% - 100px)",
}));

let drag: { x: number; y: number; left: number; top: number } | undefined;
/** External indices are clamped; object inputs always use index zero. */
watch(
  [() => props.value, () => props.data],
  () => {
    index.value = multiple.value
      ? clampIndex(props.value, images.value.length)
      : 0;
  },
  { immediate: true },
);
/** Image changes invalidate pending original requests and reset all transforms. */
watch(
  [index, () => props.data],
  () => {
    scale.value = 1;
    angle.value = 0;
    x.value = 0;
    y.value = 0;
    // Original resolution is a persistent viewing mode across image changes.
    originalSize.value = undefined;
    ready.value = false;
    busy.value = false;
    drag = undefined;
  },
  { flush: "sync" },
);
/** Never wrap navigation at collection boundaries. */
function select(value: number) {
  const next = clampIndex(value, images.value.length);
  if (next === index.value) return;
  index.value = next;
  emit("update:value", next);
  emit("change", next);
}
/** Bound visual zoom to a usable range. */
function zoom(factor: number) {
  if (ready.value)
    scale.value = Math.max(0.1, Math.min(10, scale.value * factor));
}
/** Rotate clockwise by a quarter turn. */
async function rotate() {
  fullscreen();
  // Commit the fitted position before applying a centered clockwise turn.
  await nextTick();
  angle.value = (angle.value + 90) % 360;
}
/** Report asynchronous failures without leaving an unhandled promise. */
function report(error: unknown) {
  emit("error", error);
  message.error(t("imageViewer.failed"));
}
/** Toggle original resolution while preserving the selected mode across navigation. */
function showOriginal() {
  if (!current.value) return;
  original.value = !original.value;
  fullscreen();
}
/** Restore initial fitted size and translation without using browser fullscreen. */
function fullscreen() {
  scale.value = 1;
  x.value = 0;
  y.value = 0;
  originalSize.value = undefined;
}
/** Download original bytes, including cross-origin resources when CORS permits. */
async function download() {
  if (!current.value || busy.value) return;
  const image = current.value;
  busy.value = true;
  try {
    const url = URL.createObjectURL(await downloadImageApi(image.original));
    const link = document.createElement("a");
    link.href = url;
    link.download = image.name || "image";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    report(error);
  } finally {
    busy.value = false;
  }
}
/** Pointer capture preserves the drag even when leaving the picture. */
function startDrag(event: PointerEvent) {
  if (!ready.value || event.button !== 0) return;
  drag = { x: event.clientX, y: event.clientY, left: x.value, top: y.value };
  viewport.value?.setPointerCapture(event.pointerId);
}
/** Apply displacement relative to the original pointer position. */
function moveDrag(event: PointerEvent) {
  if (!drag) return;
  x.value = drag.left + event.clientX - drag.x;
  y.value = drag.top + event.clientY - drag.y;
}
/** Release temporary drag state on cancellation as well as release. */
function endDrag() {
  drag = undefined;
}
/** Wheel movement zooms the image rather than the host page. */
function wheel(event: WheelEvent) {
  zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2);
}
/** Preload display images only; full originals remain on demand. */
function preload() {
  if (props.loadStrategy !== "preload" || !ready.value) return;
  images.value.forEach((image, i) => {
    if (i !== index.value) {
      const resource = new Image();
      resource.src = image.src;
    }
  });
}
/** Loading completion enables transformations and starts optional background work. */
function loaded() {
  ready.value = true;
  preload();
}
watch(() => props.loadStrategy, preload);
onBeforeUnmount(() => {});
</script>
<template>
  <section ref="root" class="image-viewer">
    <div class="iv-toolbar">
      <ATooltip :z-index="1200" :title="t('imageViewer.rotate')"
        ><AButton
          type="text"
          class="icon-btn"
          :aria-label="t('imageViewer.rotate')"
          :disabled="!ready"
          @click="rotate"
          ><RotateRightOutlined /></AButton
      ></ATooltip>
      <span class="iv-divider" />
      <ATooltip :z-index="1200" :title="t('imageViewer.zoomOut')"
        ><AButton
          type="text"
          class="icon-btn"
          :aria-label="t('imageViewer.zoomOut')"
          :disabled="!ready || scale <= 0.1"
          @click="zoom(1 / 1.2)"
          ><ZoomOutOutlined /></AButton
      ></ATooltip>
      <span class="iv-percent">{{ percent }}</span>
      <ATooltip :z-index="1200" :title="t('imageViewer.zoomIn')"
        ><AButton
          type="text"
          class="icon-btn"
          :aria-label="t('imageViewer.zoomIn')"
          :disabled="!ready || scale >= 10"
          @click="zoom(1.2)"
          ><ZoomInOutlined /></AButton
      ></ATooltip>
      <span class="iv-divider" />
      <ATooltip :z-index="1200" :title="t('imageViewer.fit')"
        ><AButton
          type="text"
          class="icon-btn"
          :aria-label="t('imageViewer.fit')"
          @click="fullscreen"
          ><ExpandOutlined /></AButton
      ></ATooltip>
      <span class="iv-divider" />
      <AButton
        type="text"
        :disabled="!ready || busy"
        :class="{ 'iv-original--active': original }"
        :aria-pressed="original"
        @click="showOriginal"
        >{{ t("imageViewer.original") }}</AButton
      >
      <ATooltip :z-index="1200" :title="t('imageViewer.download')"
        ><AButton
          type="text"
          class="icon-btn"
          :aria-label="t('imageViewer.download')"
          :disabled="!current || busy"
          @click="download"
          ><DownloadOutlined /></AButton
      ></ATooltip>
    </div>
    <div
      ref="viewport"
      class="iv-viewport"
      @pointerdown="startDrag"
      @pointermove="moveDrag"
      @pointerup="endDrag"
      @pointercancel="endDrag"
      @wheel.prevent="wheel"
    >
      <div v-if="current" class="iv-picture" :style="imageStyle">
        <ImageLoader
          :key="index"
          :src="source || ''"
          :thumbnail="current.thumbnail"
          :load-mode="loadMode"
          :transition="transition"
          retain-previous
          :alt="current.name"
          @load="loaded"
        />
      </div>
      <span v-else>{{ t("imageViewer.empty") }}</span>
    </div>
    <AButton
      v-if="multiple"
      class="iv-prev"
      type="text"
      shape="circle"
      :aria-label="t('imageViewer.previous')"
      :disabled="index === 0"
      @click="select(index - 1)"
    >
      <LeftOutlined />
    </AButton>
    <AButton
      v-if="multiple"
      class="iv-next"
      type="text"
      shape="circle"
      :aria-label="t('imageViewer.next')"
      :disabled="index >= images.length - 1"
      @click="select(index + 1)"
    >
      <RightOutlined />
    </AButton>
    <div v-if="multiple" class="iv-thumbnails">
      <button
        v-for="(image, i) in images"
        :key="i"
        type="button"
        :aria-label="String(i + 1)"
        :aria-current="i === index"
        :class="{ 'iv-thumbnail--selected': i === index }"
        @click="select(i)"
      >
        <img :src="image.thumbnail" :alt="image.name || ''" loading="lazy" />
      </button>
    </div>
  </section>
</template>
<style scoped>
.image-viewer {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: var(--iv-background, var(--dm-bg-container));
  color: var(--iv-foreground, var(--dm-text));
}
.iv-toolbar :deep(.ant-btn.iv-original--active) {
  color: var(--dm-primary);
  background: var(--dm-fill-2);
}
.iv-toolbar {
  position: absolute;
  right: 16px;
  top: 12px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--iv-toolbar-background, var(--dm-bg-container));
}
.iv-toolbar :deep(.ant-btn) {
  color: inherit;
}
.iv-toolbar :deep(.ant-btn:disabled) {
  opacity: 0.35;
}
.iv-divider {
  width: 1px;
  height: 20px;
  background: currentColor;
  opacity: 0.3;
  margin: 0 4px;
}
.iv-toolbar :deep(.ant-btn) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.iv-percent {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  line-height: 1;
  min-width: 40px;
  text-align: center;
}
.iv-viewport {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
  cursor: grab;
  margin: 0;
}
.iv-picture {
  flex-shrink: 0;
  transform-origin: center;
}
.iv-prev,
.iv-next {
  position: absolute;
  top: 45%;
  width: 44px;
  height: 44px;
  color: inherit;
  background: var(--iv-control-background, var(--dm-bg-container));
}
.iv-prev {
  left: 16px;
}
.iv-next {
  right: 16px;
}
.iv-thumbnails {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 16px;
  flex-shrink: 0;
  background: var(--iv-strip-background, var(--dm-bg-container));
}
.iv-thumbnails button {
  padding: 2px;
  flex-shrink: 0;
  border: 2px solid transparent;
}
.iv-thumbnails img {
  width: 88px;
  height: 60px;
  object-fit: cover;
  display: block;
}
.iv-thumbnails .iv-thumbnail--selected {
  border-color: var(--dm-primary);
}
.iv-thumbnails button {
  cursor: pointer;
  background: transparent;
  border-radius: 4px;
}
.iv-thumbnails .iv-thumbnail--selected {
  border: 2px solid var(--dm-primary);
}
.iv-prev:disabled,
.iv-next:disabled {
  opacity: 0.3;
}
.iv-picture :deep(.image-loader) {
  background: transparent;
}
</style>
