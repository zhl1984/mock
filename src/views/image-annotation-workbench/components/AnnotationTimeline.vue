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
import { Modal } from "ant-design-vue";
import { DeleteOutlined } from "@ant-design/icons-vue";
import AnnotationTimelineControls from "./AnnotationTimelineControls.vue";
import type { ImageAnnotationResult } from "../types";
import { getImageAnnotationLabelColor } from "../labelColors";
import type { TimelinePlayback, TimelineTranslate } from "../timeline-types";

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
    navigationDisabled?: boolean;
    autoLoadDisabled?: boolean;
    overlayDisabled?: boolean;
    trackName?: string;
    trackColor?: string;
    invalidFrames?: number[];
    playback?: TimelinePlayback;
    translate?: TimelineTranslate;
    interpolationHint?: string;
    embedded?: boolean;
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
    invalidFrames: () => [],
    trackName: undefined,
    trackColor: undefined,
    playback: undefined,
    translate: undefined,
    interpolationHint: undefined,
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
  requestDeleteTrack: [];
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
    (props.embedded ||
      (props.selectedResult && !props.selectedResult.isGlobalTag)) &&
      !props.readonly &&
      !props.loading &&
      !props.loadFailed &&
      !props.deleteDisabled,
  ),
);
/** 固定确认时的对象身份，之后更换选择不会误删新的对象。 */
function handleDeleteOpen(): void {
  if (!canDeleteTrack.value) return;
  if (props.embedded) emit("requestDeleteTrack");
  else deleteTarget.value = props.selectedResult;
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
const i18n = props.translate ? undefined : useI18n();
const t: TimelineTranslate = (key, values = {}) =>
  props.translate?.(key, values) ?? i18n?.t(key, values) ?? key;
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
const invalidSet = computed(() => new Set(props.invalidFrames));
const trackDisabled = computed(
  () => props.navigationDisabled || props.playback?.playing,
);
const current = computed(() =>
  Math.max(1, Math.min(frameCount.value, props.currentFrame)),
);
const objectName = computed(
  () =>
    props.trackName ??
    (props.selectedResult
      ? (props.selectedResult.labelName ??
        props.selectedResult.label + props.selectedResult.order)
      : t("imageAnnotationTimeline.noObject")),
);
const timelineStyle = computed(() => ({
  "--atl-label-color":
    props.trackColor ??
    (props.selectedResult
      ? getImageAnnotationLabelColor(props.selectedResult.label)
      : "var(--dm-primary)"),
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
      keyframe:
        (props.embedded || Boolean(props.selectedResult)) &&
        keyframeSet.value.has(frame),
      interpolated:
        (props.embedded || Boolean(props.selectedResult)) &&
        interpolatedSet.value.has(frame),
      invalid: invalidSet.value.has(frame),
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
  if (!frameCount.value || trackDisabled.value) return;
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
  if (
    event.button !== 0 ||
    !frameCount.value ||
    !trackArea.value ||
    trackDisabled.value
  )
    return;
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
      'annotation-timeline--managed-layout': !embedded,
      'annotation-timeline--panel-open': !embedded && resultPanelOpen,
      'annotation-timeline--light': light,
    }"
    :aria-label="t('imageAnnotationTimeline.ariaLabel')"
    @contextmenu.prevent
  >
    <header class="atl-toolbar">
      <strong class="atl-title font-md">{{
        t("imageAnnotationTimeline.title")
      }}</strong>
      <AnnotationTimelineControls
        :current-frame="current"
        :total-frames="frameCount"
        :loading="loading"
        :load-failed="loadFailed"
        :can-interpolate="canInterpolate"
        :readonly="readonly"
        :overlay="overlay"
        :keyframe="isKeyframe"
        :can-toggle-keyframe="canToggleKeyframe"
        :navigation-disabled="navigationDisabled"
        :overlay-disabled="overlayDisabled"
        :playback="playback"
        :translate="translate"
        :interpolation-hint="interpolationHint"
        @frame-change="moveToFrame"
        @interpolate="emit('interpolate')"
        @overlay-change="emit('overlayChange', $event)"
        @keyframe-change="emit('keyframeChange', $event)"
      />
      <button
        v-if="!readonly"
        type="button"
        class="atl-delete"
        :disabled="!canDeleteTrack"
        :title="t('imageAnnotationTimeline.deleteTrack')"
        :aria-label="t('imageAnnotationTimeline.deleteTrack')"
        @click="handleDeleteOpen"
      >
        <DeleteOutlined />
      </button>
    </header>
    <Modal
      v-if="!embedded"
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
      <div class="atl-labels font-sm">
        <label class="atl-auto-load">
          <span>{{ t("imageAnnotationTimeline.autoLoad") }}</span>
          <button
            type="button"
            class="atl-auto-switch"
            role="switch"
            :aria-checked="autoLoad"
            :aria-label="t('imageAnnotationTimeline.autoLoad')"
            :disabled="autoLoadDisabled"
            @click="handleAutoLoad(!autoLoad)"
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
              :disabled="item.outside || trackDisabled"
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
                'atl-frame-cell--invalid': item.invalid,
              }"
              :aria-label="item.label"
              :disabled="trackDisabled"
              @click="moveToFrame(item.frame)"
            />
          </div>
          <span v-if="frameCount" class="atl-playhead" :style="playheadStyle" />
        </div>
      </div>
    </div>
  </section>
</template>

<style lang="less" src="../workbench-timeline.less"></style>
<style scoped lang="less">
.annotation-timeline--managed-layout {
  margin-right: calc(
    var(--iaw-function-rail-width, 48px) + var(--iaw-card-gap, 12px)
  );
  transition: var(--iaw-panel-width-transition, margin-right 0.2s ease);
}
.annotation-timeline--panel-open {
  margin-right: calc(
    var(--iaw-result-panel-width, 358px) + var(--iaw-card-gap, 12px)
  );
}
</style>
