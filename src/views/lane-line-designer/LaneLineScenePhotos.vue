<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  FastBackwardFilled,
  FastForwardFilled,
  CaretRightFilled,
  CloseOutlined,
  PauseOutlined,
  ReloadOutlined,
  StepBackwardFilled,
  StepForwardFilled,
} from "@ant-design/icons-vue";
import AnnotationPanelHeader from "@/views/image-annotation-workbench/components/AnnotationPanelHeader.vue";

const props = defineProps<{ photos: readonly string[]; light?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const current = ref(1);
const input = ref("1");
const total = computed(() => props.photos.length);
const playing = ref(false);
const playbackLabel = computed(() =>
  t(
    playing.value
      ? "imageAnnotationTimeline.pause"
      : "imageAnnotationTimeline.play",
  ),
);
let timer: number | undefined;

const panel = ref<HTMLElement>();
const requestedWidth = ref(720);
const imageRatio = ref(3);
let resize: { x: number; y: number; width: number } | undefined;
const offset = ref({ right: 0, top: 0 });
let move: { x: number; y: number; right: number; top: number } | undefined;
let observer: ResizeObserver | undefined;
const preview = ref<HTMLDialogElement>();
const selectedView = ref<{ index: number; url: string }>();

function openView(index: number): void {
  const url = props.photos[current.value - 1];
  if (!url || !preview.value || preview.value.open) return;
  stop();
  selectedView.value = { index, url };
  preview.value.showModal();
}

function positionPanel(right: number, top: number): void {
  const card = panel.value;
  const area = card?.parentElement;
  if (!card || !area) return;
  offset.value = {
    right: Math.max(0, Math.min(right, area.clientWidth - card.offsetWidth)),
    top: Math.max(0, Math.min(top, area.clientHeight - card.offsetHeight)),
  };
}

function startMove(event: PointerEvent): void {
  if (event.button !== 0 || !event.isPrimary) return;
  event.preventDefault();
  move = { x: event.clientX, y: event.clientY, ...offset.value };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function movePanel(event: PointerEvent): void {
  const header = event.currentTarget as HTMLElement;
  if (!move || !header.hasPointerCapture(event.pointerId)) return;
  positionPanel(
    move.right + move.x - event.clientX,
    move.top + event.clientY - move.y,
  );
}

function readImageRatio(event: Event): void {
  const image = event.currentTarget as HTMLImageElement;
  if (image.naturalHeight > 0)
    imageRatio.value = image.naturalWidth / image.naturalHeight;
}

function startResize(event: PointerEvent): void {
  if (event.button !== 0 || !event.isPrimary || !panel.value) return;
  resize = {
    x: event.clientX,
    y: event.clientY,
    width: panel.value.getBoundingClientRect().width,
  };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function setWidth(width: number): void {
  const area = panel.value?.parentElement;
  if (area)
    requestedWidth.value = Math.min(area.clientWidth, Math.max(320, width));
}

function moveResize(event: PointerEvent): void {
  const grip = event.currentTarget as HTMLElement;
  if (!resize || !grip.hasPointerCapture(event.pointerId)) return;
  const slope = 1 / imageRatio.value;
  // 将拖拽投影到等比缩放的对角线，横向和纵向拖动均可改变尺寸。
  const delta =
    (resize.x - event.clientX + (event.clientY - resize.y) * slope) /
    (1 + slope ** 2);
  setWidth(resize.width + delta);
}

function endResize(): void {
  resize = undefined;
}

function resizeBy(amount: number): void {
  if (panel.value) setWidth(panel.value.getBoundingClientRect().width + amount);
}

function goTo(number: number): void {
  current.value = Math.max(1, Math.min(total.value, number));
  input.value = String(current.value);
}

function stop(): void {
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
  playing.value = false;
}

function play(fromStart = false): void {
  stop();
  if (total.value < 2) return;
  if (fromStart || current.value === total.value) goTo(1);
  playing.value = true;
  timer = window.setInterval(() => {
    goTo(current.value + 1);
    if (current.value === total.value) stop();
  }, 1000);
}

function navigate(number: number): void {
  stop();
  goTo(number);
}

function commitInput(): void {
  const value = input.value.trim();
  if (/^\d+$/.test(value) && Number(value) !== current.value)
    navigate(Number(value));
  else input.value = String(current.value);
}

onMounted(() => {
  const card = panel.value;
  const area = card?.parentElement;
  if (!card || !area || typeof ResizeObserver === "undefined") return;
  observer = new ResizeObserver(() => {
    positionPanel(offset.value.right, offset.value.top);
  });
  observer.observe(area);
  observer.observe(card);
});
onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
});
</script>

<template>
  <div
    class="lane-scene-area"
    :style="{
      '--lane-scene-width': `${requestedWidth}px`,
      '--lane-scene-ratio': imageRatio,
    }"
  >
    <section
      ref="panel"
      class="annotation-detail-panel lane-scene-photos"
      :class="{ 'annotation-detail-panel--light': light }"
      :style="{ right: `${offset.right}px`, top: `${offset.top}px` }"
      role="dialog"
      :aria-label="t('laneLineProject.scenePhotos')"
      @pointerdown.stop
      @wheel.stop
      @keydown.stop
      @keydown.esc="emit('close')"
    >
      <AnnotationPanelHeader
        class="adp-header"
        :title="t('laneLineProject.scenePhotos')"
        :close-label="t('laneLineProject.closeScenePhotos')"
        @drag-start="startMove"
        @pointermove="movePanel"
        @lostpointercapture="move = undefined"
        @close="emit('close')"
      />
      <div class="lane-scene-image">
        <img
          :src="photos[current - 1]"
          :alt="t('laneLineProject.scenePhoto', { number: current })"
          draggable="false"
          @load="readImageRatio"
        />
        <div class="lane-scene-views">
          <button
            v-for="index in 6"
            :key="index"
            type="button"
            :aria-label="
              t('laneLineProject.expandSceneView', { number: index })
            "
            @dblclick="openView(index - 1)"
            @keydown.enter.prevent="openView(index - 1)"
            @keydown.space.prevent="openView(index - 1)"
          />
        </div>
      </div>
      <footer class="adp-footer lane-scene-footer">
        <div class="annotation-timeline-controls lane-scene-controls">
          <button
            type="button"
            class="atc-icon"
            :title="t('laneLineProject.firstScenePhoto')"
            :aria-label="t('laneLineProject.firstScenePhoto')"
            :disabled="current === 1"
            @click="navigate(1)"
          >
            <FastBackwardFilled />
          </button>
          <button
            type="button"
            class="atc-icon atc-replay"
            :title="t('imageAnnotationTimeline.replay')"
            :aria-label="t('imageAnnotationTimeline.replay')"
            :disabled="total < 2"
            @click="play(true)"
          >
            <ReloadOutlined />
          </button>
          <button
            type="button"
            class="atc-icon"
            :title="t('laneLineProject.previousScenePhoto')"
            :aria-label="t('laneLineProject.previousScenePhoto')"
            :disabled="current === 1"
            @click="navigate(current - 1)"
          >
            <StepBackwardFilled />
          </button>
          <input
            v-model="input"
            class="atc-frame"
            inputmode="numeric"
            :aria-label="t('laneLineProject.scenePhotoNumber')"
            @keydown.enter.prevent="commitInput"
            @blur="commitInput"
          />
          <span class="atc-total">/ {{ total }}</span>
          <button
            type="button"
            class="atc-icon"
            :title="t('laneLineProject.nextScenePhoto')"
            :aria-label="t('laneLineProject.nextScenePhoto')"
            :disabled="current === total"
            @click="navigate(current + 1)"
          >
            <StepForwardFilled />
          </button>
          <button
            type="button"
            class="atc-icon atc-play"
            :title="playbackLabel"
            :aria-label="playbackLabel"
            :disabled="total < 2"
            @click="playing ? stop() : play()"
          >
            <PauseOutlined v-if="playing" />
            <CaretRightFilled v-else />
          </button>
          <button
            type="button"
            class="atc-icon"
            :title="t('laneLineProject.lastScenePhoto')"
            :aria-label="t('laneLineProject.lastScenePhoto')"
            :disabled="current === total"
            @click="navigate(total)"
          >
            <FastForwardFilled />
          </button>
        </div>
      </footer>
      <button
        type="button"
        class="lane-scene-resize"
        :title="t('laneLineProject.resizeScenePhotos')"
        :aria-label="t('laneLineProject.resizeScenePhotos')"
        @pointerdown.prevent="startResize"
        @pointermove="moveResize"
        @lostpointercapture="endResize"
        @keydown.left.prevent="resizeBy(24)"
        @keydown.right.prevent="resizeBy(-24)"
      />
    </section>
  </div>
  <Teleport to="body">
    <dialog
      ref="preview"
      class="lane-scene-preview"
      :aria-label="t('laneLineProject.fullscreenSceneView')"
      @close="selectedView = undefined"
      @keydown.stop
    >
      <div
        v-if="selectedView"
        class="lane-scene-crop"
        :style="{
          '--view-ratio': (imageRatio * 2) / 3,
          '--view-column': selectedView.index % 3,
          '--view-row': Math.floor(selectedView.index / 3),
        }"
      >
        <img
          :src="selectedView.url"
          :alt="
            t('laneLineProject.sceneView', { number: selectedView.index + 1 })
          "
          draggable="false"
        />
      </div>
      <button
        type="button"
        class="lane-scene-preview-close"
        autofocus
        :title="t('laneLineProject.closeFullscreenSceneView')"
        :aria-label="t('laneLineProject.closeFullscreenSceneView')"
        @click="preview?.close()"
      >
        <CloseOutlined />
      </button>
    </dialog>
  </Teleport>
</template>

<style scoped lang="less">
@import "../image-annotation-workbench/workbench-timeline-controls.less";

.lane-scene-area {
  --lane-scene-footer-height: 52px;
  position: absolute;
  z-index: 32;
  inset: 52px var(--ac-view-right, 12px) 12px 12px;
  container-type: size;
  pointer-events: none;
}

.lane-scene-photos {
  position: absolute;
  top: 0;
  right: 0;
  // Container units and theme variables must be resolved by the browser.
  max-width: ~"min(100%, calc(max(0px, 100cqh - var(--iaw-panel-header-height, 48px) - var(--lane-scene-footer-height) - 2px) * var(--lane-scene-ratio) + 2px))";
  width: var(--lane-scene-width);
}

.lane-scene-photos .adp-header {
  cursor: move;
  touch-action: none;
  user-select: none;
}

.lane-scene-image {
  position: relative;

  img {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: var(--lane-scene-ratio);
    object-fit: contain;
  }
}

.lane-scene-views {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template: repeat(2, 1fr) / repeat(3, 1fr);

  button {
    padding: 0;
    border: 0;
    background: transparent;
    cursor: zoom-in;

    &:focus-visible {
      outline: 2px solid #1677ff;
      outline-offset: -2px;
    }
  }
}

.lane-scene-preview {
  position: fixed;
  inset: 0;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: #000;
  container-type: size;

  &[open] {
    display: grid;
    place-items: center;
  }
}

.lane-scene-crop {
  position: relative;
  overflow: hidden;
  width: ~"min(100cqw, calc(100cqh * var(--view-ratio)))";
  aspect-ratio: var(--view-ratio);

  img {
    position: absolute;
    top: calc(-100% * var(--view-row));
    left: calc(-100% * var(--view-column));
    width: 300%;
    height: 200%;
    max-width: none;
  }
}

.lane-scene-preview-close {
  position: absolute;
  z-index: 1;
  top: 16px;
  right: 16px;
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  border: 1px solid #566276;
  border-radius: 6px;
  background: #0b1220;
  color: #fff;
  font-size: 18px;
  cursor: pointer;
}

.lane-scene-photos .lane-scene-footer {
  box-sizing: border-box;
  height: var(--lane-scene-footer-height);
  padding-inline: 16px;
}

.lane-scene-resize {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 16px;
  height: 16px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--iaw-text-muted, #8798b1);
  cursor: nesw-resize;
  touch-action: none;

  &::after {
    position: absolute;
    bottom: 3px;
    left: 3px;
    width: 6px;
    height: 6px;
    border-bottom: 1px solid currentColor;
    border-left: 1px solid currentColor;
    content: "";
  }
}

.lane-scene-controls {
  --atl-panel: var(--iaw-card-bg, #0b1220);
  --atl-text: var(--iaw-text, #dce6f5);
  --atl-muted: var(--iaw-text-secondary, #b7c4d7);
  margin-inline: auto;
  font-size: 14px;

  .atc-icon {
    cursor: pointer;
  }

  .atc-icon:disabled {
    cursor: default;
  }
}
</style>
