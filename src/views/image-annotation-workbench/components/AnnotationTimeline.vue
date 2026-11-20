<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { Button, Modal } from "ant-design-vue";
import { DeleteOutlined } from "@ant-design/icons-vue";
import AnnotationTimelineControls from "./AnnotationTimelineControls.vue";
import type { ImageAnnotationResult } from "../types";
import { useAnnotationLabelColors } from "../useAnnotationLabelColors";

const props = withDefaults(
  defineProps<{
    resultPanelOpen?: boolean;
    light?: boolean;
    totalFrames?: number;
    loadedFrames?: number[];
    currentFrame?: number;
    autoLoad?: boolean;
    selectedResult?: ImageAnnotationResult;
    keyframes?: number[];
    interpolatedFrames?: number[];
    canInterpolate?: boolean;
    readonly?: boolean;
    loading?: boolean;
    loadFailed?: boolean;
    overlay?: boolean;
    isKeyframe?: boolean;
    canToggleKeyframe?: boolean;
    deleteDisabled?: boolean;
  }>(),
  {
    resultPanelOpen: true,
    light: false,
    totalFrames: 16,
    loadedFrames: () => [],
    currentFrame: 1,
    autoLoad: false,
    selectedResult: undefined,
    keyframes: () => [],
    interpolatedFrames: () => [],
    canInterpolate: false,
    readonly: false,
    loading: false,
    loadFailed: false,
    overlay: false,
    isKeyframe: false,
    canToggleKeyframe: false,
  },
);
const emit = defineEmits<{
  frameChange: [frame: number];
  autoLoadChange: [enabled: boolean];
  interpolate: [];
  overlayChange: [enabled: boolean];
  keyframeChange: [enabled: boolean];
  deleteTrack: [id: string];
}>();
const deleteTarget = ref<ImageAnnotationResult>();
const deleteTargetName = computed(
  () =>
    deleteTarget.value?.labelName ??
    (deleteTarget.value
      ? `${deleteTarget.value.label}${deleteTarget.value.order}`
      : ""),
);
const deleteModalClass = computed(
  () =>
    `designer-modal designer-modal--2d iaw-quality-comment-modal${props.light ? " designer-modal--light iaw-quality-comment-modal--light" : ""}`,
);
const deleteConfirmDisabled = computed(
  () =>
    props.readonly || props.loading || props.loadFailed || props.deleteDisabled,
);
const canDeleteTrack = computed(() =>
  Boolean(
    props.selectedResult &&
      !props.selectedResult.isGlobalTag &&
      !props.readonly &&
      !props.loading &&
      !props.loadFailed &&
      !props.deleteDisabled,
  ),
);
/** 固定确认时的对象身份，之后更换选择不会误删新的对象。 */
function handleDeleteOpen(): void {
  if (canDeleteTrack.value) deleteTarget.value = props.selectedResult;
}
/** 取消只收起确认窗口，不写入标注或操作历史。 */
function handleDeleteCancel(): void {
  deleteTarget.value = undefined;
}
/** 仅把已确认的目标交给工作台，实际删除及保存由页面统一管理。 */
function handleDeleteConfirm(): void {
  if (
    !deleteTarget.value ||
    props.readonly ||
    props.loading ||
    props.loadFailed ||
    props.deleteDisabled
  )
    return;
  emit("deleteTrack", deleteTarget.value.id);
  deleteTarget.value = undefined;
}
const { t } = useI18n();
const { getColor: getImageAnnotationLabelColor } = useAnnotationLabelColors();
const timelineZoom = ref(1);
const trackScroll = ref<HTMLElement>();
const trackArea = ref<HTMLElement>();
const viewportWidth = ref(400);
const dragging = ref(false);
const panning = ref(false);
let pan: { pointerId: number; clientX: number; scrollLeft: number } | undefined;
let resizeObserver: ResizeObserver | undefined;

// 刻度尺可延展到20或可视区边缘，灰格数量始终严格取样本总帧数。
const frameCount = computed(() => Math.max(0, Math.floor(props.totalFrames)));
const frameWidth = computed(() => 20 * timelineZoom.value);
const rulerCount = computed(() =>
  Math.max(
    20,
    frameCount.value,
    Math.ceil(viewportWidth.value / frameWidth.value),
  ),
);
const loadedSet = computed(() => new Set(props.loadedFrames));
const keyframeSet = computed(() => new Set(props.keyframes));
const interpolatedSet = computed(() => new Set(props.interpolatedFrames));
const current = computed(() =>
  Math.max(1, Math.min(frameCount.value, props.currentFrame)),
);
const objectName = computed(() =>
  props.selectedResult
    ? (props.selectedResult.labelName ??
      props.selectedResult.label + props.selectedResult.order)
    : t("imageAnnotationTimeline.noObject"),
);
const timelineStyle = computed(() => ({
  "--atl-label-color": props.selectedResult
    ? getImageAnnotationLabelColor(props.selectedResult)
    : "var(--dm-primary)",
}));

/** 预先计算两行共用的帧状态，选帧不会替换资源加载颜色。 */
const rulerFrames = computed(() =>
  Array.from({ length: rulerCount.value }, (_, index) => {
    const frame = index + 1;
    return {
      frame,
      loaded: loadedSet.value.has(frame),
      marked: frame === 1 || frame % 5 === 0,
      major: frame % 5 === 0,
      outside: frame > frameCount.value,
      selected: frame === current.value,
      keyframe: Boolean(props.selectedResult) && keyframeSet.value.has(frame),
      interpolated:
        Boolean(props.selectedResult) && interpolatedSet.value.has(frame),
      label: t("imageAnnotationTimeline.frame", { frame }),
      title:
        t("imageAnnotationTimeline.frame", { frame }) +
        " · " +
        t(
          loadedSet.value.has(frame)
            ? "imageAnnotationTimeline.loaded"
            : "imageAnnotationTimeline.unloaded",
        ),
    };
  }),
);
const frames = computed(() => rulerFrames.value.slice(0, frameCount.value));
// 空白刻度只填充视口，只有真实帧内容可撑宽滚动轨道。
const trackAreaStyle = computed(() => ({
  "--atl-frame-width": frameWidth.value + "px",
  width: frameCount.value * frameWidth.value + "px",
}));
const playheadStyle = computed(() => ({
  left: (current.value - 0.5) * frameWidth.value + "px",
}));

/** 只发出有效帧号，由父级负责切换画布和异步资源加载。 */
function moveToFrame(frame: number): void {
  if (!frameCount.value) return;
  emit("frameChange", Math.max(1, Math.min(frameCount.value, frame)));
}

/** 资源与游标由父级管理，自动加载开关不直接涂改已加载范围。 */
function handleAutoLoad(value: boolean | string | number): void {
  emit("autoLoadChange", Boolean(value));
}

/** 切帧和缩放后保持当前帧可见，不重置用户的有效滚动位置。 */
async function keepCurrentVisible(): Promise<void> {
  await nextTick();
  const viewport = trackScroll.value;
  if (!viewport || !frameCount.value) return;
  const left = (current.value - 1) * frameWidth.value;
  const right = left + frameWidth.value;
  if (left < viewport.scrollLeft) viewport.scrollLeft = left;
  else if (right > viewport.scrollLeft + viewport.clientWidth) {
    viewport.scrollLeft = Math.max(0, right - viewport.clientWidth);
  }
}
watch([current, frameWidth, frameCount], keepCurrentVisible);

/** 滚轮纵向缩放保持20px最小帧宽，横向滚动继续使用浏览器行为。 */
function handleTimelineWheel(event: WheelEvent): void {
  if (!event.deltaY || event.shiftKey) return;
  event.preventDefault();
  timelineZoom.value = Math.min(
    2.5,
    Math.max(
      1,
      Number((timelineZoom.value + (event.deltaY < 0 ? 0.1 : -0.1)).toFixed(2)),
    ),
  );
}

/** 轨道整体坐标不会受点击的子元素或已滚动距离影响。 */
function selectAtPointer(event: PointerEvent): void {
  if (!trackArea.value) return;
  const offset = event.clientX - trackArea.value.getBoundingClientRect().left;
  moveToFrame(Math.floor(offset / frameWidth.value) + 1);
}

/** 两行都支持拖动，空白扩展刻度不允许直接选择不存在的帧。 */
function handlePointerDown(event: PointerEvent): void {
  if (event.button !== 0 || !frameCount.value || !trackArea.value) return;
  const offset = event.clientX - trackArea.value.getBoundingClientRect().left;
  if (offset < 0 || offset >= frameCount.value * frameWidth.value) return;
  dragging.value = true;
  trackArea.value.setPointerCapture(event.pointerId);
  selectAtPointer(event);
}

/** 连续拖动时按完整帧定位；越界夹在首帧与末帧。 */
function handlePointerMove(event: PointerEvent): void {
  if (dragging.value) selectAtPointer(event);
}

/** 取消、释放或丢失捕获时停止连续切帧。 */
function handlePointerEnd(): void {
  dragging.value = false;
}

/** 右键捕获在滚动视口，避免帧按钮收到此次按下并切换当前帧。 */
function handlePanStart(event: PointerEvent): void {
  const viewport = trackScroll.value;
  if (event.button !== 2 || !viewport || pan) return;
  event.preventDefault();
  event.stopPropagation();
  handlePointerEnd();
  pan = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    scrollLeft: viewport.scrollLeft,
  };
  panning.value = true;
  viewport.setPointerCapture(event.pointerId);
}

/** 平移只更新滚动位置，不能触发左键拖动切帧；首尾显式夹紧。 */
function handlePanMove(event: PointerEvent): void {
  const viewport = trackScroll.value;
  if (!pan || pan.pointerId !== event.pointerId || !viewport) return;
  event.preventDefault();
  event.stopPropagation();
  viewport.scrollLeft = Math.min(
    Math.max(0, viewport.scrollWidth - viewport.clientWidth),
    Math.max(0, pan.scrollLeft + pan.clientX - event.clientX),
  );
}

/** 释放捕获并清空右键状态，失焦或卸载也不会遗留拖动。 */
function stopPanning(): void {
  const previous = pan;
  pan = undefined;
  panning.value = false;
  const viewport = trackScroll.value;
  if (previous && viewport?.hasPointerCapture(previous.pointerId))
    viewport.releasePointerCapture(previous.pointerId);
}

/** 只结束本次捕获的指针，其他触点不干扰正在平移的视口。 */
function handlePanEnd(event: PointerEvent): void {
  if (!pan || pan.pointerId !== event.pointerId) return;
  event.stopPropagation();
  stopPanning();
}

onMounted(() => {
  window.addEventListener("blur", stopPanning);
  // 右侧面板开关会改变可视宽度，观察容器而非仅监听窗口变化。
  if (typeof ResizeObserver !== "undefined" && trackScroll.value) {
    resizeObserver = new ResizeObserver(([entry]) => {
      viewportWidth.value = entry.contentRect.width;
    });
    resizeObserver.observe(trackScroll.value);
  }
});
onBeforeUnmount(() => {
  stopPanning();
  window.removeEventListener("blur", stopPanning);
  resizeObserver?.disconnect();
});
</script>

<template>
  <section
    class="annotation-timeline"
    :style="timelineStyle"
    :class="{
      'annotation-timeline--panel-open': resultPanelOpen,
      'annotation-timeline--light': light,
    }"
    :aria-label="t('imageAnnotationTimeline.ariaLabel')"
    @contextmenu.prevent
  >
    <header class="atl-toolbar">
      <strong class="atl-title font-base">{{
        t("imageAnnotationTimeline.title")
      }}</strong>
      <AnnotationTimelineControls
        :light="light"
        :current-frame="current"
        :total-frames="frameCount"
        :loading="loading"
        :load-failed="loadFailed"
        :can-interpolate="canInterpolate"
        :readonly="readonly"
        :overlay="overlay"
        :keyframe="isKeyframe"
        :can-toggle-keyframe="canToggleKeyframe"
        @frame-change="moveToFrame"
        @interpolate="emit('interpolate')"
        @overlay-change="emit('overlayChange', $event)"
        @keyframe-change="emit('keyframeChange', $event)"
      />
      <Button
        v-if="!readonly"
        class="atl-delete"
        :disabled="!canDeleteTrack"
        :title="t('imageAnnotationTimeline.deleteTrack')"
        :aria-label="t('imageAnnotationTimeline.deleteTrack')"
        @click="handleDeleteOpen"
        ><DeleteOutlined
      /></Button>
    </header>
    <Modal
      :open="Boolean(deleteTarget)"
      :title="t('imageAnnotationTimeline.deleteTrack')"
      :ok-text="t('imageAnnotationTimeline.confirmDelete')"
      :cancel-text="t('imageAnnotationTimeline.cancelDelete')"
      :ok-button-props="{ danger: true, disabled: deleteConfirmDisabled }"
      :wrap-class-name="deleteModalClass"
      centered
      @ok="handleDeleteConfirm"
      @cancel="handleDeleteCancel"
      >{{
        t("imageAnnotationTimeline.deleteTrackConfirm", {
          name: deleteTargetName,
        })
      }}</Modal
    >
    <div class="atl-body">
      <div class="atl-labels font-xs">
        <label class="atl-auto-load">
          <span>{{ t("imageAnnotationTimeline.autoLoad") }}</span>
          <a-switch
            size="small"
            :checked="autoLoad"
            :aria-label="t('imageAnnotationTimeline.autoLoad')"
            @change="handleAutoLoad"
          />
        </label>
        <span class="atl-object-label" :title="objectName">{{
          objectName
        }}</span>
      </div>
      <div
        ref="trackScroll"
        class="atl-track-scroll"
        :class="{ 'atl-track-scroll--panning': panning }"
        @wheel="handleTimelineWheel"
        @pointerdown.capture="handlePanStart"
        @pointermove.capture="handlePanMove"
        @pointerup.capture="handlePanEnd"
        @pointercancel.capture="handlePanEnd"
        @lostpointercapture="handlePanEnd"
      >
        <div
          ref="trackArea"
          class="atl-track-area"
          :style="trackAreaStyle"
          @pointerdown="handlePointerDown"
          @pointermove="handlePointerMove"
          @pointerup="handlePointerEnd"
          @pointercancel="handlePointerEnd"
          @lostpointercapture="handlePointerEnd"
        >
          <div class="atl-ruler">
            <button
              v-for="item in rulerFrames"
              :key="item.frame"
              type="button"
              class="atl-frame font-xxs"
              :class="{
                'atl-frame--loaded': item.loaded,
                'atl-frame--major': item.major,
              }"
              :disabled="item.outside"
              :data-loaded="item.loaded"
              :aria-label="item.label"
              :aria-current="
                item.selected && !item.outside ? 'step' : undefined
              "
              :title="item.title"
              @click="moveToFrame(item.frame)"
            >
              <span v-if="item.marked">{{ item.frame }}</span>
            </button>
          </div>
          <div class="atl-frame-grid">
            <button
              v-for="item in frames"
              :key="item.frame"
              type="button"
              class="atl-frame-cell"
              :class="{
                'atl-frame-cell--keyframe': item.keyframe,
                'atl-frame-cell--interpolated': item.interpolated,
              }"
              :aria-label="item.label"
              @click="moveToFrame(item.frame)"
            />
          </div>
          <span v-if="frameCount" class="atl-playhead" :style="playheadStyle" />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="less">
.annotation-timeline {
  --atl-label-color: var(--dm-primary);
  --atl-panel: var(--iaw-card-bg, #0b1220);
  --atl-border: var(--iaw-card-border, #20314a);
  --atl-text: var(--iaw-text, #dce6f5);
  --atl-muted: var(--iaw-text-secondary, #b7c4d7);
  --atl-disabled: var(--iaw-text-disabled, #4f5d72);
  --atl-control-border: var(--iaw-control-border, #2a405d);
  --atl-gray: #434a55;
  --atl-grid-border: var(--iaw-card-bg, #0b1220);
  --atl-ruler: var(--iaw-section-bg, #0f1726);
  --atl-loaded: #455366;
  --atl-pointer: #fff;
  box-sizing: border-box;
  display: flex;
  height: 106px;
  min-height: 106px;
  flex: 0 0 106px;
  flex-direction: column;
  margin-right: calc(
    var(--iaw-function-rail-width, 48px) + var(--iaw-card-gap, 12px)
  );
  overflow: hidden;
  border: 1px solid var(--atl-border);
  border-radius: var(--iaw-card-radius, 8px);
  background: var(--atl-panel);
  color: var(--atl-text);
  box-shadow: 0 3px 12px rgb(31 35 41 / 6%);
  transition: var(--iaw-panel-width-transition, margin-right 0.2s ease);
}
.annotation-timeline--panel-open {
  margin-right: calc(
    var(--iaw-result-panel-width, 358px) + var(--iaw-card-gap, 12px)
  );
}
.atl-toolbar {
  display: grid;
  grid-template-columns: minmax(72px, 1fr) minmax(0, max-content) minmax(0, 1fr);
  height: 36px;
  flex: 0 0 36px;
  align-items: center;
  padding: 0 12px;
  // 保留帧控制的完整尺寸，极窄容器可在工具栏内滚动访问。
  overflow-x: auto;
}
.atl-title {
  color: var(--atl-text);
}
.atl-delete.ant-btn {
  justify-self: end;
  width: 25px;
  height: 25px;
  padding: 0;
  border: 1px solid var(--atl-control-border);
  border-radius: 5px;
  background: var(--atl-panel);
  color: var(--atl-text);
}
.atl-delete.ant-btn:disabled {
  color: var(--atl-disabled);
}
.atl-delete.ant-btn:not(:disabled):hover {
  color: var(--atl-accent, #1677ff);
  border-color: currentColor;
}
.atl-body {
  display: grid;
  grid-template-columns: 108px minmax(0, 1fr);
  min-height: 0;
  flex: 1;
}
.atl-labels {
  display: grid;
  grid-template-rows: 34px 34px;
  row-gap: 2px;
  min-width: 0;
}
.atl-auto-load {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 10px 0 12px;
  background: var(--atl-ruler);
}
// 深色关闭态以灰蓝轨道与白色滑块区分，不添加第三种描边颜色。
.annotation-timeline:not(.annotation-timeline--light)
  :deep(.atl-auto-load .ant-switch:not(.ant-switch-checked)) {
  background: #293d58;
  box-shadow: none;
}
.atl-object-label {
  overflow: hidden;
  padding: 0 12px;
  line-height: 34px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.atl-track-scroll {
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}
.atl-track-scroll::-webkit-scrollbar {
  display: none;
}
.atl-track-area {
  position: relative;
  min-width: 100%;
  overflow: hidden;
  background: var(--atl-grid-border);
  user-select: none;
  touch-action: pan-y;
}
.atl-ruler,
.atl-frame-grid {
  display: flex;
  height: 34px;
}
.atl-frame,
.atl-frame-cell {
  position: relative;
  flex: 0 0 var(--atl-frame-width);
  width: var(--atl-frame-width);
  padding: 0;
  border: 0;
  cursor: pointer;
}
.atl-track-scroll--panning,
.atl-track-scroll--panning .atl-frame,
.atl-track-scroll--panning .atl-frame-cell {
  cursor: grabbing;
  user-select: none;
}
.atl-frame {
  padding-bottom: 3px;
  background: var(--atl-ruler);
  color: var(--atl-text);
}
.atl-frame:disabled {
  cursor: default;
}
.atl-frame--loaded {
  background: var(--atl-loaded);
}
.atl-frame::after {
  position: absolute;
  bottom: 0;
  left: 50%;
  width: 1px;
  height: 4px;
  background: var(--atl-text);
  opacity: 0.55;
  content: "";
}
.atl-frame--major::after {
  height: 9px;
}
.atl-frame-grid {
  gap: 0;
  margin-top: 2px;
}
.atl-frame-cell {
  box-sizing: border-box;
  border: 1px solid var(--atl-grid-border);
  background: var(--atl-gray);
}
.atl-frame-cell--keyframe {
  background: var(--atl-label-color);
}
.atl-frame-cell--interpolated {
  background: var(--atl-gray);
}
/* 保留与实心格一致的外侧分隔，虚线只描绘同一块内部矩形。 */
.atl-frame-cell--interpolated::before {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  border: 1px dashed var(--atl-label-color);
  content: "";
  pointer-events: none;
}
.atl-frame:focus-visible,
.atl-frame-cell:focus-visible {
  z-index: 2;
  outline: 1px solid var(--dm-primary);
  outline-offset: -1px;
}
.atl-playhead {
  position: absolute;
  z-index: 3;
  top: 7px;
  bottom: 0;
  width: 1px;
  background: var(--atl-pointer);
  transform: translateX(-50%);
  pointer-events: none;
}
.atl-playhead::before {
  position: absolute;
  top: 0;
  left: 50%;
  width: 15px;
  height: 21px;
  background: var(--atl-pointer);
  clip-path: polygon(0 0, 100% 0, 100% 65%, 50% 100%, 0 65%);
  content: "";
  transform: translateX(-50%);
}
</style>
