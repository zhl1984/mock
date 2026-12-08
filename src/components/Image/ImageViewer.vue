<script setup lang="ts">
import type { ImageLoadMode, ImageTransition } from "@/components/Image/types";
import { computed, ref, watch, nextTick } from "vue";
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
const source = computed(() => current.value?.src);
const multiple = computed(() => Array.isArray(props.data));
const percent = computed(() => Math.round(scale.value * 100) + "%");
const imageStyle = computed(() => ({
  transform: `translate(${x.value}px, ${y.value + 28}px) rotate(${angle.value}deg) scale(${scale.value})`,
  width: originalSize.value
    ? originalSize.value.width + "px"
    : "calc(100% - 100px)",
  height: originalSize.value
    ? originalSize.value.height + "px"
    : "calc(100% - 100px)",
}));

let drag: { x: number; y: number; left: number; top: number } | undefined;
/** 外部索引限制在有效范围，单图始终使用索引零。 */
watch(
  [() => props.value, () => props.data],
  () => {
    index.value = multiple.value
      ? clampIndex(props.value, images.value.length)
      : 0;
  },
  { immediate: true },
);
/** 切换图片时清理尺寸与变换，避免沿用上一张的状态。 */
watch(
  [index, () => props.data],
  () => {
    scale.value = 1;
    angle.value = 0;
    x.value = 0;
    y.value = 0;
    // 原图模式在切换图片时保持。
    originalSize.value = undefined;
    ready.value = false;
    busy.value = false;
    drag = undefined;
  },
  { flush: "sync" },
);
/** 切换限制在集合边界内，不循环跳转。 */
function select(value: number) {
  const next = clampIndex(value, images.value.length);
  if (next === index.value) return;
  index.value = next;
  emit("update:value", next);
  emit("change", next);
}
/** 将缩放限制在可操作范围内。 */
function zoom(factor: number) {
  if (ready.value)
    scale.value = Math.max(0.1, Math.min(10, scale.value * factor));
}
/** 先适应窗口，再顺时针旋转九十度。 */
async function rotate() {
  fullscreen();
  // 先提交适应窗口的位置，再围绕中心旋转。
  await nextTick();
  angle.value = (angle.value + 90) % 360;
}
/** 提示异步操作失败并通知调用方。 */
function report(error: unknown) {
  emit("error", error);
  message.error(t("imageViewer.failed"));
}
/** 切换原图模式，开启时立即使用百分之百比例并居中。 */
function showOriginal() {
  if (!current.value) return;
  original.value = !original.value;
  // 开启原图立即恢复原始像素比例，不受容器尺寸限制。
  if (original.value) {
    scale.value = 1;
    x.value = 0;
    y.value = 0;
  } else fullscreen();
}
/** 根据容器计算适配比例并居中，不调用浏览器全屏。 */
function fullscreen() {
  const size = originalSize.value;
  const box = viewport.value;
  // 以图片真实像素为基准计算适配比例，此逻辑仅用于适应窗口。
  scale.value =
    size && box
      ? Math.min(
          Math.max(1, box.clientWidth - 100) / size.width,
          Math.max(1, box.clientHeight - 100) / size.height,
        )
      : 1;
  x.value = 0;
  y.value = 0;
}
/** 下载原图字节，跨域资源需要服务器允许跨域访问。 */
async function download() {
  if (!current.value || busy.value) return;
  const image = current.value;
  busy.value = true;
  try {
    const url = URL.createObjectURL(await downloadImageApi(image.src));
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
/** 捕获指针，保证移出图片后仍能继续拖动。 */
function startDrag(event: PointerEvent) {
  if (!ready.value || event.button !== 0) return;
  drag = { x: event.clientX, y: event.clientY, left: x.value, top: y.value };
  viewport.value?.setPointerCapture(event.pointerId);
}
/** 根据拖动起点计算图片位移。 */
function moveDrag(event: PointerEvent) {
  if (!drag) return;
  x.value = drag.left + event.clientX - drag.x;
  y.value = drag.top + event.clientY - drag.y;
}
/** 指针释放或取消时结束拖动。 */
function endDrag() {
  drag = undefined;
}
/** 滚轮用于图片缩放，避免滚动宿主页面。 */
function wheel(event: WheelEvent) {
  zoom(event.deltaY < 0 ? 1.2 : 1 / 1.2);
}
/** 后台预加载展示图，原图仍按需加载。 */
function preload() {
  if (props.loadStrategy !== "preload" || !ready.value) return;
  images.value.forEach((image, i) => {
    if (i !== index.value) {
      const resource = new Image();
      resource.src = image.src;
    }
  });
}
/** 解码完成后保存真实尺寸，设置显示比例并启动预加载。 */
function loaded(size: { width: number; height: number }) {
  originalSize.value = size;
  if (original.value) scale.value = 1;
  else fullscreen();
  ready.value = true;
  preload();
}
watch(() => props.loadStrategy, preload);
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
          :thumbnail="current.thumbnail || current.src"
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
        <img
          :src="image.thumbnail || image.src"
          :alt="image.name || ''"
          loading="lazy"
        />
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
  background: var(--iv-control-background, var(--dm-fill-2));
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
.iv-prev:not(:disabled):hover,
.iv-next:not(:disabled):hover {
  color: var(--iv-control-hover-color, var(--dm-primary));
  background: var(--iv-control-hover-background, var(--dm-fill-3));
}
.iv-prev:disabled,
.iv-next:disabled {
  opacity: 0.3;
}
.iv-picture :deep(.image-loader) {
  background: transparent;
}
</style>
