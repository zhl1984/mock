<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, toRef } from "vue";
import { useI18n } from "vue-i18n";
import {
  ZoomInOutlined,
  ZoomOutOutlined,
  PlusOutlined,
  ScissorOutlined,
} from "@ant-design/icons-vue";
import type { AnnotationEpisode, ClipAnnotation } from "../domain/model";
import type { AnnotationConfig } from "../annotationConfig";
import { boundaryTicks, frameAtSeconds } from "../domain/frames";
import {
  candidateSegments,
  canSplitCandidate,
  type CandidateSegment,
} from "../domain/candidateSegments";
import { coverageIssues, orderedClips } from "../domain/timeline";
import { isClipComplete } from "../domain/clips";
import { formatTimestamp } from "../utils";
import type { MediaSession } from "../composables/useMediaLibrary";
import { useMediaThumbnails } from "../composables/useMediaThumbnails";
const props = defineProps<{
  session?: MediaSession;
  episode?: AnnotationEpisode;
  config: AnnotationConfig;
  selectedId: string;
  selectedCandidate?: CandidateSegment;
  currentFrame: number;
  previewFrame?: number;
  seekReady: boolean;
  inPoint: number | null;
  outPoint: number | null;
  ready: boolean;
}>();
const emit = defineEmits<{
  seek: [frame: number];
  scrub: [frame: number];
  select: [clip: ClipAnnotation];
  selectCandidate: [segment: CandidateSegment];
  range: [id: string, start: number, end: number];
  setIn: [];
  setOut: [];
  create: [];
  split: [];
}>();
const { t } = useI18n();
const { thumbnails, aspectRatio } = useMediaThumbnails(toRef(props, "session"));
const thumbnailStrip = ref<HTMLElement>();
const thumbnailHeight = ref(44);
const zoom = ref(1),
  width = ref(1);
const canvas = ref<HTMLElement>();
// 按真实预览比例连续铺排；复用相邻采样，缩放不增加解码开销。
const thumbnailWidth = computed(
  () => thumbnailHeight.value * aspectRatio.value,
);
const thumbnailTiles = computed(() => {
  const count = Math.max(1, Math.ceil(width.value / thumbnailWidth.value));
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    src: thumbnails.value[
      Math.min(
        11,
        Math.round(
          ((index * thumbnailWidth.value) / Math.max(1, width.value)) * 11,
        ),
      )
    ],
  }));
});
let observer: ResizeObserver | undefined;
let suppress = false;
const drag = ref<{
  id: string;
  edge: "start" | "end";
  start: number;
  end: number;
}>();
// 空态只提供空帧表给视图，不伪造视频时长或源帧。
const table = computed(
  () => props.episode?.media.frameTable ?? { timescale: 1, frames: [] },
);
const duration = computed(() =>
  table.value.frames.length
    ? boundaryTicks(table.value, table.value.frames.length) /
      table.value.timescale
    : 0,
);
const clips = computed(() => orderedClips(props.episode?.clips ?? []));
const issues = computed(() =>
  props.episode ? coverageIssues(clips.value, table.value) : [],
);
const selected = computed(() =>
  clips.value.find((clip) => clip.id === props.selectedId),
);
const candidates = computed(() =>
  candidateSegments(props.episode).map((segment, index) => ({
    segment,
    label: t("embodiedWorkspace.candidateSegment", { index: index + 1 }),
    selected:
      segment.startFrame === props.selectedCandidate?.startFrame &&
      segment.endFrameExclusive === props.selectedCandidate?.endFrameExclusive,
    style: {
      left: position(segment.startFrame),
      width: `${((seconds(segment.endFrameExclusive) - seconds(segment.startFrame)) / duration.value) * 100}%`,
    },
  })),
);
const canSplit = computed(
  () =>
    props.ready &&
    (canSplitCandidate(props.episode, props.currentFrame) ||
      (selected.value &&
        props.currentFrame > selected.value.startFrame &&
        props.currentFrame < selected.value.endFrameExclusive)),
);
const canCreate = computed(
  () =>
    props.ready &&
    (candidates.value.some((item) => item.selected) ||
      (props.inPoint !== null &&
        props.outPoint !== null &&
        props.outPoint >= props.inPoint)),
);
const summary = computed(() =>
  t("embodiedWorkspace.timelineSummary", {
    overlap: issues.value.filter((item) => item.type === "overlap").length,
    gap: issues.value.filter((item) => item.type === "gap").length,
    short: issues.value.filter((item) => item.type === "short").length,
  }),
);
/** 秒数只用于画布比例；内部边界和拖动始终为真实帧索引。 */
function seconds(frame: number): number {
  return table.value.frames.length
    ? boundaryTicks(table.value, frame) / table.value.timescale
    : 0;
}
/** 所有可视实体共用同一时间坐标，VFR帧间距按真实时长变化。 */
function position(frame: number): string {
  return duration.value ? `${(seconds(frame) / duration.value) * 100}%` : "0%";
}
const ticks = computed(() => {
  const values: {
    frame: number;
    left: string;
    label: string;
    major: boolean;
  }[] = [];
  let previousSecond = -1;
  let secondStart = 0;
  let currentSecond = -1;
  let last = -100;
  table.value.frames.forEach((item, index) => {
    // 秒内帧编号由真实PTS分组得到，不假定CFR或固定30fps。
    const second = Math.floor(item.ptsTicks / table.value.timescale);
    if (second !== currentSecond) {
      currentSecond = second;
      secondStart = index;
    }
    const x =
      (item.ptsTicks / table.value.timescale / duration.value) * width.value;
    if (x - last >= 75) {
      values.push({
        frame: index,
        left: position(index),
        label:
          second !== previousSecond
            ? formatTimestamp(seconds(index)).slice(0, 5)
            : `${index - secondStart}f`,
        major: second !== previousSecond,
      });
      last = x;
      previousSecond = second;
    }
  });
  return values;
});
const views = computed(() =>
  clips.value.map((clip) => {
    const start =
      drag.value?.id === clip.id ? drag.value.start : clip.startFrame;
    const end =
      drag.value?.id === clip.id ? drag.value.end : clip.endFrameExclusive;
    const label =
      props.config.actionNames.find((item) => item.value === clip.actionValue)
        ?.label ?? clip.actionValue;
    return {
      clip,
      label,
      title: `${label} · [${start}, ${end})`,
      done: isClipComplete(clip, table.value, props.config),
      style: {
        left: position(start),
        width: `${((seconds(end) - seconds(start)) / duration.value) * 100}%`,
      },
    };
  }),
);
const gaps = computed(() =>
  (props.session ? issues.value : [])
    .filter((item) => item.type === "gap")
    .map((item) => ({
      left: position(item.startFrame),
      width: `${((seconds(item.endFrameExclusive) - seconds(item.startFrame)) / duration.value) * 100}%`,
    })),
);
// 拖动显示请求位置，片段编辑仍读取已确认的 currentFrame。
const displayFrame = computed(() => props.previewFrame ?? props.currentFrame);
const playhead = computed(() => ({ left: position(displayFrame.value) }));
const keyStyle = computed(() => ({
  left: position(selected.value?.keyframe?.index ?? 0),
}));
/** 时间尺点击先查找所属真实帧，再交给播放器精确解码。 */
function seekInput(event: Event): void {
  if (!props.seekReady || !props.episode) return;
  emit(
    "scrub",
    frameAtSeconds(
      table.value,
      Number((event.target as HTMLInputElement).value),
    ),
  );
}
let scrubPointer: number | undefined;
/** 蓝线捕获指针，水平拖动离开把手后仍持续定位。 */
function startScrub(event: PointerEvent): void {
  if (!props.seekReady || event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  scrubPointer = event.pointerId;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
/** 仅预览请求位置；真实确认帧继续由播放器解码后发布。 */
function moveScrub(event: PointerEvent): void {
  if (scrubPointer !== event.pointerId || !canvas.value || !props.seekReady)
    return;
  const rect = canvas.value.getBoundingClientRect();
  const ratio = Math.max(
    0,
    Math.min(1, (event.clientX - rect.left) / rect.width),
  );
  emit("scrub", frameAtSeconds(table.value, ratio * duration.value));
}
/** 松开保留最终位置，取消不补发位置，浏览器自动释放捕获。 */
function finishScrub(event: PointerEvent): void {
  if (event.type === "pointerup") moveScrub(event);
  scrubPointer = undefined;
}
/** 拖动只产生预览，指针释放后提交一次命令。 */
function startDrag(
  event: PointerEvent,
  clip: ClipAnnotation,
  edge: "start" | "end",
): void {
  if (!props.ready) return;
  event.preventDefault();
  event.stopPropagation();
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  emit("select", clip);
  drag.value = {
    id: clip.id,
    edge,
    start: clip.startFrame,
    end: clip.endFrameExclusive,
  };
}
/** 对齐真实帧边界，且保证区间至少含一帧。 */
function moveDrag(event: PointerEvent): void {
  if (!drag.value || !canvas.value) return;
  const rect = canvas.value.getBoundingClientRect();
  const ratio = Math.max(
    0,
    Math.min(1, (event.clientX - rect.left) / rect.width),
  );
  let frame =
    ratio === 1
      ? table.value.frames.length
      : frameAtSeconds(table.value, ratio * duration.value);
  // 10 屏幕像素内吸附其他片段边界，缩放后仍按同一像素容差。
  const pointerSeconds = ratio * duration.value;
  const candidates = clips.value
    .filter((clip) => clip.id !== drag.value!.id)
    .flatMap((clip) => [clip.startFrame, clip.endFrameExclusive]);
  const nearest = candidates.sort(
    (a, b) =>
      Math.abs(seconds(a) - pointerSeconds) -
      Math.abs(seconds(b) - pointerSeconds),
  )[0];
  if (
    nearest !== undefined &&
    (Math.abs(seconds(nearest) - pointerSeconds) / duration.value) *
      rect.width <=
      10
  )
    frame = nearest;
  if (drag.value.edge === "start")
    drag.value.start = Math.min(frame, drag.value.end - 1);
  else drag.value.end = Math.max(drag.value.start + 1, frame);
}
/** 取消保留原数据，完成仅上报一次；屏蔽浏览器合成click以保持选择。 */
function finishDrag(event: PointerEvent): void {
  if (!drag.value) return;
  const value = drag.value;
  drag.value = undefined;
  suppress = true;
  setTimeout(() => {
    suppress = false;
  }, 0);
  if (event.type !== "pointercancel")
    emit("range", value.id, value.start, value.end);
}
/** 普通选择不混入拖动释放事件。 */
function select(clip: ClipAnnotation): void {
  if (!suppress) emit("select", clip);
}
/** 缩放百分比仅改变显示密度，不重采样标注数据。 */
function zoomTip(value?: number): string {
  return `${Math.round((value ?? 1) * 100)}%`;
}
function zoomOut(): void {
  zoom.value = Math.max(1, zoom.value - 0.5);
}
function zoomIn(): void {
  zoom.value = Math.min(4, zoom.value + 0.5);
}
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === canvas.value) width.value = entry.contentRect.width;
      else thumbnailHeight.value = entry.contentRect.height;
    }
  });
  observer.observe(canvas.value!);
  observer.observe(thumbnailStrip.value!);
});
onBeforeUnmount(() => observer?.disconnect());
</script>
<template>
  <section
    class="embodied-action-timeline"
    :aria-label="t('embodiedWorkspace.timeline')"
  >
    <header class="eat-header">
      <strong class="font-md">{{ t("embodiedWorkspace.timeline") }}</strong
      ><a-dropdown
        ><a-button class="eat-summary" type="text" size="small">{{
          summary
        }}</a-button
        ><template #overlay
          ><a-menu
            ><a-menu-item
              v-for="(issue, index) in issues"
              :key="index"
              :disabled="!ready"
              @click="emit('seek', issue.startFrame)"
              >{{ t(`embodiedWorkspace.${issue.type}`) }} ·
              {{ issue.startFrame }}–{{ issue.endFrameExclusive }}f</a-menu-item
            ></a-menu
          ></template
        ></a-dropdown
      >
      <div class="eat-tools">
        <a-space class="eat-zoom" :size="4"
          ><a-button
            type="text"
            size="small"
            :aria-label="t('embodiedWorkspace.zoomOut')"
            @click="zoomOut"
            ><ZoomOutOutlined /></a-button
          ><a-slider
            v-model:value="zoom"
            class="eat-zoom-slider"
            :min="1"
            :max="4"
            :step="0.05"
            :tip-formatter="zoomTip"
            :aria-label="t('embodiedWorkspace.timelineZoom')" /><a-button
            type="text"
            size="small"
            :aria-label="t('embodiedWorkspace.zoomIn')"
            @click="zoomIn"
            ><ZoomInOutlined /></a-button
        ></a-space>
        <a-button size="small" :disabled="!ready" @click="emit('setIn')"
          >{{ t("embodiedWorkspace.setIn")
          }}{{ inPoint === null ? "" : ` · ${inPoint}f` }}</a-button
        ><a-button size="small" :disabled="!ready" @click="emit('setOut')"
          >{{ t("embodiedWorkspace.setOut")
          }}{{ outPoint === null ? "" : ` · ${outPoint}f` }}</a-button
        ><a-button size="small" :disabled="!canCreate" @click="emit('create')"
          ><PlusOutlined />{{ t("embodiedWorkspace.create") }}</a-button
        ><a-button size="small" :disabled="!canSplit" @click="emit('split')"
          ><ScissorOutlined />{{ t("embodiedWorkspace.split") }}</a-button
        >
      </div>
    </header>
    <div class="eat-scroller">
      <div
        ref="canvas"
        class="eat-canvas"
        :class="{ 'eat-canvas--unbound': !session }"
        :style="{ width: `${zoom * 100}%` }"
      >
        <div class="eat-ruler">
          <span v-if="!episode" class="eat-tick eat-tick--major"
            ><span>00:00</span></span
          >
          <span
            v-for="tick in ticks"
            :key="tick.frame"
            class="eat-tick"
            :class="{ 'eat-tick--major': tick.major }"
            :style="{ left: tick.left }"
            ><span>{{ tick.label }}</span></span
          ><input
            type="range"
            min="0"
            :max="duration"
            step="any"
            :value="seconds(displayFrame)"
            :disabled="!seekReady"
            :aria-label="t('embodiedWorkspace.playhead')"
            @input="seekInput"
          />
        </div>
        <div ref="thumbnailStrip" class="eat-thumbnails eat-thumbnails--local">
          <span
            v-for="tile in thumbnailTiles"
            :key="tile.id"
            :style="{ width: `${thumbnailWidth}px` }"
            ><img v-if="tile.src" :src="tile.src" alt=""
          /></span>
        </div>
        <div class="eat-clips">
          <span v-if="!episode" class="eat-empty-hint">{{
            t("embodiedWorkspace.importToStart")
          }}</span>
          <span
            v-for="(gap, index) in gaps"
            :key="index"
            class="eat-gap"
            :style="gap"
          />
          <button
            v-for="candidate in candidates"
            :key="candidate.segment.startFrame"
            class="eat-clip eat-candidate"
            :class="{ 'eat-candidate--selected': candidate.selected }"
            :style="candidate.style"
            :disabled="!seekReady"
            :aria-label="`${candidate.label} · [${candidate.segment.startFrame}, ${candidate.segment.endFrameExclusive})`"
            :aria-pressed="candidate.selected"
            @click="emit('selectCandidate', candidate.segment)"
          >
            {{ candidate.label }}
          </button>
          <a-tooltip
            v-for="view in views"
            :key="view.clip.id"
            :title="view.title"
            ><button
              class="eat-clip"
              :class="{
                'eat-clip--selected': selectedId === view.clip.id,
                'eat-clip--completed': view.done,
              }"
              :style="view.style"
              :aria-label="view.title"
              @click="select(view.clip)"
            >
              <span
                class="eat-handle eat-handle--start"
                @pointerdown="startDrag($event, view.clip, 'start')"
                @pointermove="moveDrag"
                @pointerup="finishDrag"
                @pointercancel="finishDrag"
              /><span class="eat-clip-label">{{
                view.label || t("embodiedWorkspace.incomplete")
              }}</span
              ><span
                class="eat-handle eat-handle--end"
                @pointerdown="startDrag($event, view.clip, 'end')"
                @pointermove="moveDrag"
                @pointerup="finishDrag"
                @pointercancel="finishDrag"
              /></button
          ></a-tooltip>
        </div>
        <div v-if="selected?.keyframe" class="eat-keyframe" :style="keyStyle">
          <i /><span>{{ t("embodiedWorkspace.keyframe") }}</span>
        </div>
        <div class="eat-playhead" :style="playhead">
          <span
            class="eat-playhead-grab"
            @pointerdown="startScrub"
            @pointermove="moveScrub"
            @pointerup="finishScrub"
            @pointercancel="finishScrub"
          />
          <i class="eat-playhead-shield" /><span class="eat-playhead-time"
            >{{ displayFrame }}f ·
            {{ formatTimestamp(seconds(displayFrame)) }}</span
          >
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.embodied-action-timeline {
  background: var(--dm-bg-container);
  border-radius: 8px;
  min-width: 0;
  height: 176px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.eat-header {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 46px;
  flex: none;
  padding: 0 12px;
  white-space: nowrap;
  overflow-x: auto;
}
.eat-header strong {
  flex: none;
}
.eat-summary {
  font-size: 0.12rem;
  color: var(--dm-text-3);
}
.eat-summary--warning {
  color: var(--dm-warning);
}
.eat-tools {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.eat-scroller {
  overflow-x: auto;
  overflow-y: hidden;
  flex: 1;
  min-height: 0;
  padding: 0 12px;
}
.eat-canvas {
  position: relative;
  min-width: 100%;
  height: 100%;
}
.eat-ruler {
  position: relative;
  height: 30px;
  font-size: 0.12rem;
  color: var(--dm-text-3);
}
.eat-tick {
  position: absolute;
  bottom: 0;
  height: 6px;
  border-left: 1px solid var(--dm-border);
  pointer-events: none;
}
.eat-tick--major {
  height: 12px;
  border-color: var(--dm-text-3);
}
.eat-tick > span {
  position: absolute;
  bottom: 12px;
  left: 4px;
  white-space: nowrap;
  line-height: 14px;
}
.eat-tick--major > span {
  bottom: 12px;
}
.eat-zoom-slider {
  width: 120px;
  margin: 0 6px;
}
.eat-ruler input {
  position: absolute;
  inset: 0;
  width: 100%;
  margin: 0;
  opacity: 0;
  cursor: crosshair;
}
.eat-ruler:focus-within {
  outline: 2px solid var(--dm-primary);
}
.eat-thumbnails {
  display: flex;
  height: 44px;
  overflow: hidden;
  border-radius: 4px;
}
.eat-thumbnails span {
  flex: none;
  min-width: 0;
  overflow: hidden;
}
.eat-thumbnails img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.eat-empty-hint {
  display: block;
  padding: 14px 0;
  text-align: center;
  color: var(--dm-text-3);
  font-size: 0.12rem;
}
.eat-clips {
  position: relative;
  height: calc(100% - 74px);
}
.eat-clip {
  position: absolute;
  top: 9px;
  height: 34px;
  font: inherit;
  border: 1px solid var(--dm-primary-border);
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
  border-radius: 4px;
  padding: 0 6px;
  cursor: pointer;
  overflow: hidden;
}
.eat-candidate {
  background: var(--dm-bg-layout);
  border: 1px dashed var(--dm-text-3);
  color: var(--dm-text-2);
}
.eat-candidate--selected {
  background: var(--dm-primary-bg);
  border: 2px solid var(--dm-primary);
  color: var(--dm-primary);
}
.eat-playhead-grab {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -8px;
  width: 16px;
  pointer-events: auto;
  cursor: ew-resize;
  touch-action: none;
}
.eat-clip--completed {
  background: #e7f0fa;
  color: var(--dm-text);
  border-color: #c8d9eb;
}
.eat-clip--selected {
  background: #dbeafe;
  color: #175cd3;
  outline: 2px solid var(--dm-primary);
  outline-offset: -2px;
}
.eat-clip-label {
  white-space: nowrap;
}
.eat-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 8px;
  cursor: ew-resize;
  z-index: 2;
  touch-action: none;
}
.eat-handle--start {
  left: 0;
  border-left: 2px solid currentColor;
}
.eat-handle--end {
  right: 0;
  border-right: 2px solid currentColor;
}
.eat-gap {
  position: absolute;
  height: 30px;
  background: var(--dm-error-bg);
  border-bottom: 2px dashed var(--dm-error);
}
.eat-playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 2px solid var(--dm-primary);
  pointer-events: none;
}
.eat-playhead-shield {
  position: absolute;
  top: 0;
  left: -1px;
  width: 12px;
  height: 16px;
  transform: translateX(-50%);
  box-sizing: border-box;
  border: 2px solid var(--dm-primary);
  border-radius: 2px 2px 6px 6px;
  background: var(--dm-bg-container);
}
.eat-playhead-time {
  position: absolute;
  top: 0;
  height: 18px;
  padding: 1px 4px;
  background: var(--dm-primary);
  color: white;
  white-space: nowrap;
  left: 16px;
}
.eat-keyframe {
  position: absolute;
  top: 0;
  bottom: 0;
  border-left: 1px dashed #528bff;
  pointer-events: none;
}
.eat-keyframe i {
  position: absolute;
  top: 35px;
  left: -4px;
  width: 8px;
  height: 8px;
  background: white;
  border: 2px solid #528bff;
  transform: rotate(45deg);
}
.eat-keyframe span {
  position: absolute;
  top: 42px;
  left: 5px;
  padding: 2px 5px;
  color: #175cd3;
  background: #eff8fff0;
  white-space: nowrap;
}
.eat-handle {
  opacity: 0;
}
.eat-clip:hover .eat-handle,
.eat-clip--selected .eat-handle {
  opacity: 1;
}
@media (max-height: 850px) {
  .embodied-action-timeline {
    height: 166px;
  }
  .eat-ruler {
    height: 28px;
  }
  .eat-thumbnails {
    height: 40px;
  }
  .eat-clips {
    height: calc(100% - 68px);
  }
}
/* 无原视频时整条时间轴使用中性色，避免误呈现可操作的彩色标注。 */
.eat-canvas--unbound {
  filter: grayscale(1);
}
.eat-canvas--unbound .eat-thumbnails--local span,
.eat-canvas--unbound .eat-clips {
  background: var(--dm-fill-1, #f5f5f5);
}
.eat-canvas--unbound .eat-playhead,
.eat-canvas--unbound .eat-playhead-shield {
  border-color: var(--dm-text-3);
}
.eat-canvas--unbound .eat-playhead-time {
  background: var(--dm-text-3);
}
.eat-thumbnails--local span {
  background: var(--dm-bg-layout);
}
</style>
