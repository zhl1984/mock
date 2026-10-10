<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  CaretRightOutlined,
  FastBackwardOutlined,
  FastForwardOutlined,
  NodeIndexOutlined,
  PauseOutlined,
  ReloadOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
} from "@ant-design/icons-vue";

import type { ImageAnnotationResult } from "../types";

const props = withDefaults(
  defineProps<{
    selectedResult?: ImageAnnotationResult;
    resultPanelOpen?: boolean;
    totalFrames?: number;
  }>(),
  {
    selectedResult: undefined,
    resultPanelOpen: true,
    totalFrames: 16,
  },
);

const currentFrame = ref(1);
const autoLoad = ref(true);
const playing = ref(false);
const timelineZoom = ref(1);
const keyframeKeys = ref<string[]>([]);
const insertedFrameKeys = ref<string[]>([]);
const stackFrames = ref(false);
let playTimer: number | undefined;

const frames = computed(() =>
  Array.from({ length: props.totalFrames }, (_, index) => index + 1),
);
const trackAreaStyle = computed(() => ({
  width: `${(timelineZoom.value * 100).toFixed(0)}%`,
}));
const trackLabel = computed(() => {
  const result = props.selectedResult;
  return result ? `${result.label}${result.order}` : "请选择一个对象";
});
const selectedFrameKey = computed(() =>
  props.selectedResult
    ? `${props.selectedResult.id}:${currentFrame.value}`
    : undefined,
);
const currentFrameIsKeyframe = computed(() =>
  selectedFrameKey.value
    ? keyframeKeys.value.includes(selectedFrameKey.value)
    : false,
);
const currentFrameIsInserted = computed(() =>
  selectedFrameKey.value
    ? insertedFrameKeys.value.includes(selectedFrameKey.value)
    : false,
);

/** 停止帧播放并释放定时器，避免组件卸载后继续写入状态。 */
function stopPlaying(): void {
  playing.value = false;
  if (playTimer !== undefined) window.clearInterval(playTimer);
  playTimer = undefined;
}

/** 将目标帧限制在时间轴范围内，所有帧切换入口统一复用。 */
function moveToFrame(frame: number): void {
  currentFrame.value = Math.min(props.totalFrames, Math.max(1, frame));
}

/** 根据播放状态启动或暂停连续帧切换，播放到末帧后自动停止。 */
function togglePlaying(): void {
  if (playing.value) {
    stopPlaying();
    return;
  }
  if (currentFrame.value >= props.totalFrames) moveToFrame(1);
  playing.value = true;
  playTimer = window.setInterval(() => {
    if (currentFrame.value >= props.totalFrames) {
      stopPlaying();
      return;
    }
    moveToFrame(currentFrame.value + 1);
  }, 700);
}

/** 从首帧开始重新播放，行为与点云设计器的重播入口一致。 */
function replay(): void {
  stopPlaying();
  moveToFrame(1);
  togglePlaying();
}

/** 切换当前对象在当前帧的关键帧标记，仅维护原型页面内状态。 */
function toggleKeyframe(): void {
  const frameKey = selectedFrameKey.value;
  if (!frameKey) return;
  keyframeKeys.value = currentFrameIsKeyframe.value
    ? keyframeKeys.value.filter((key) => key !== frameKey)
    : [...keyframeKeys.value, frameKey];
}

/** 记录当前对象的插帧操作，重复点击保持该帧为已插帧状态。 */
function insertCurrentFrame(): void {
  const frameKey = selectedFrameKey.value;
  if (!frameKey || currentFrameIsInserted.value) return;
  insertedFrameKeys.value = [...insertedFrameKeys.value, frameKey];
}

/** 切换叠帧查看状态；原型阶段不改变画布数据。 */
function toggleStackFrames(): void {
  stackFrames.value = !stackFrames.value;
}

/** 在时间轴上滚动滚轮调整横向刻度密度，不传递到页面滚动。 */
function handleTimelineWheel(event: WheelEvent): void {
  const step = event.deltaY < 0 ? 0.1 : -0.1;
  timelineZoom.value = Math.min(
    2.5,
    Math.max(0.65, Number((timelineZoom.value + step).toFixed(2))),
  );
}

watch(
  () => props.totalFrames,
  () => moveToFrame(currentFrame.value),
);
onBeforeUnmount(stopPlaying);
</script>

<template>
  <section
    class="annotation-timeline"
    :class="{ 'annotation-timeline--panel-open': resultPanelOpen }"
    aria-label="2D 标注时间轴"
  >
    <div class="atl-toolbar">
      <strong class="atl-title font-md">时间轴</strong>
      <div class="atl-navigation" aria-label="帧播放控制">
        <a-button
          size="small"
          title="首帧"
          :disabled="currentFrame === 1 || playing"
          @click="moveToFrame(1)"
        >
          <FastBackwardOutlined />
        </a-button>
        <a-button size="small" title="重播" @click="replay">
          <ReloadOutlined />
        </a-button>
        <a-button
          size="small"
          title="上一帧"
          :disabled="currentFrame === 1 || playing"
          @click="moveToFrame(currentFrame - 1)"
        >
          <StepBackwardOutlined />
        </a-button>
        <a-input-number
          v-model:value="currentFrame"
          class="atl-frame-input"
          size="small"
          :min="1"
          :max="totalFrames"
          :precision="0"
          :disabled="playing"
        />
        <span class="atl-frame-total">/ {{ totalFrames }}</span>
        <a-button
          size="small"
          title="下一帧"
          :disabled="currentFrame === totalFrames || playing"
          @click="moveToFrame(currentFrame + 1)"
        >
          <StepForwardOutlined />
        </a-button>
        <a-button
          size="small"
          :title="playing ? '暂停' : '播放'"
          class="atl-play-button"
          :aria-pressed="playing"
          @click="togglePlaying"
        >
          <PauseOutlined v-if="playing" />
          <CaretRightOutlined v-else />
        </a-button>
        <a-button
          size="small"
          title="末帧"
          :disabled="currentFrame === totalFrames || playing"
          @click="moveToFrame(totalFrames)"
        >
          <FastForwardOutlined />
        </a-button>
      </div>
      <div class="atl-actions" aria-label="帧编辑控制">
        <a-button
          size="small"
          :disabled="!selectedResult"
          :class="{ 'atl-action--active': currentFrameIsKeyframe }"
          :aria-pressed="currentFrameIsKeyframe"
          @click="toggleKeyframe"
        >
          <span>关键帧</span>
        </a-button>
        <a-button
          size="small"
          :disabled="!selectedResult"
          :class="{ 'atl-action--active': currentFrameIsInserted }"
          :aria-pressed="currentFrameIsInserted"
          @click="insertCurrentFrame"
        >
          <span>插帧</span>
        </a-button>
        <a-button
          size="small"
          :class="{ 'atl-action--active': stackFrames }"
          :aria-pressed="stackFrames"
          @click="toggleStackFrames"
        >
          <span>叠帧</span>
        </a-button>
      </div>
    </div>

    <div class="atl-body">
      <div class="atl-labels">
        <label class="atl-auto-load">
          <span>自动加载</span>
          <a-switch v-model:checked="autoLoad" size="small" />
        </label>
        <span
          class="atl-object-label"
          :class="{ 'atl-object-label--empty': !selectedResult }"
        >
          <NodeIndexOutlined v-if="selectedResult" />{{ trackLabel }}
        </span>
      </div>
      <div class="atl-track-scroll" @wheel.prevent="handleTimelineWheel">
        <div class="atl-track-area" :style="trackAreaStyle">
          <div class="atl-ruler">
            <button
              v-for="frame in frames"
              :key="frame"
              type="button"
              :class="{
                'atl-frame--active': frame === currentFrame,
              }"
              :aria-label="`第 ${frame} 帧`"
              @click="moveToFrame(frame)"
            >
              <span>{{ frame }}</span>
            </button>
          </div>
          <div class="atl-object-track">
            <span
              class="atl-progress-line"
              :style="{ width: `${(currentFrame / totalFrames) * 100}%` }"
            />
            <button
              v-for="frame in frames"
              :key="`track-${frame}`"
              type="button"
              :class="{
                'atl-track-cell--active': frame === currentFrame,
              }"
              :aria-label="`切换到第 ${frame} 帧`"
              @click="moveToFrame(frame)"
            />
          </div>
          <span
            class="atl-playhead"
            :style="{ left: `${((currentFrame - 0.5) / totalFrames) * 100}%` }"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="less">
.annotation-timeline {
  box-sizing: border-box;
  display: flex;
  min-height: 126px;
  flex: 0 0 126px;
  flex-direction: column;
  margin-right: 58px;
  overflow: hidden;
  border: 1px solid #20314a;
  border-radius: 8px;
  background: #0d1829;
  box-shadow: 0 3px 12px rgb(0 0 0 / 18%);
  color: #b9c9da;
  transition: margin-right 0.2s ease;
}
.annotation-timeline--panel-open {
  margin-right: 368px;
}
.atl-toolbar {
  display: grid;
  min-height: 46px;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 12px;
  padding: 0 12px;
  border-bottom: 1px solid #20314a;
}
.atl-title,
.atl-auto-load,
.atl-navigation,
.atl-actions {
  display: flex;
  align-items: center;
}
.atl-title {
  color: #dbe7f6;
}
.atl-labels .atl-auto-load {
  justify-content: space-between;
  gap: 10px;
  padding: 0 8px;
  font-size: 12px;
}
.atl-navigation {
  gap: 5px;
}
.atl-actions {
  justify-content: flex-start;
  gap: 6px;
}
.atl-actions :deep(.ant-btn) {
  min-width: 54px;
  padding: 0 8px;
  border-color: #30445f;
  background: #121f32;
  color: #b9c9da;
}
.atl-actions :deep(.ant-btn:hover:not(:disabled)) {
  border-color: #00c7a8;
  color: #45e7ca;
}
.atl-actions :deep(.ant-btn:disabled) {
  color: #50637a;
}
.atl-actions :deep(.atl-action--active) {
  border-color: #00c7a8;
  background: rgb(0 201 170 / 14%);
  color: #45e7ca;
}
.atl-navigation :deep(.ant-btn) {
  width: 28px;
  padding: 0;
  border-color: #30445f;
  background: #121f32;
  color: #b9c9da;
}
.atl-navigation :deep(.ant-btn:hover:not(:disabled)) {
  border-color: #00c7a8;
  color: #45e7ca;
}
.atl-navigation :deep(.ant-btn:disabled) {
  color: #50637a;
}
.atl-play-button {
  color: #00c9aa !important;
}
.atl-frame-input {
  width: 62px;
  border-color: #30445f;
  background: #121f32;
}
.atl-frame-input :deep(.ant-input-number-input) {
  height: 26px;
  color: #dbe7f6;
  text-align: center;
}
.atl-frame-total {
  min-width: 30px;
  color: #7f93ac;
  font-size: 12px;
}
.atl-body {
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-columns: 112px minmax(0, 1fr);
}
.atl-labels {
  display: grid;
  grid-template-rows: 32px 46px;
  border-right: 1px solid #20314a;
}
.atl-labels > label,
.atl-labels > span {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
  overflow: hidden;
  padding: 0 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.atl-labels > label {
  background: #111e31;
  color: #dbe7f6;
  font-size: 12px;
}
.atl-labels > span {
  color: #91a5bd;
  font-size: 12px;
}
.atl-labels .atl-object-label--empty {
  justify-content: flex-start;
  padding: 0 8px;
}
.atl-track-scroll {
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-color: #53667e transparent;
  scrollbar-width: thin;
}
.atl-track-area {
  position: relative;
  min-width: 520px;
  height: 100%;
}
.atl-ruler,
.atl-object-track {
  display: grid;
  grid-template-columns: repeat(16, minmax(0, 1fr));
}
.atl-ruler {
  height: 32px;
  background: #111e31;
}
.atl-ruler button {
  position: relative;
  border: 0;
  border-left: 1px solid #263750;
  background: transparent;
  color: #7287a1;
  cursor: pointer;
  font-size: 10px;
}
.atl-ruler button::after {
  position: absolute;
  bottom: 0;
  left: 50%;
  width: 1px;
  height: 6px;
  background: #53667e;
  content: "";
}
.atl-ruler .atl-frame--active {
  background: rgb(0 201 170 / 10%);
  color: #e6fffb;
}
.atl-object-track {
  position: relative;
  height: 46px;
  background: #0f1a2a;
}
.atl-object-track button {
  z-index: 2;
  border: 0;
  border-left: 1px solid #20314a;
  background: transparent;
  cursor: pointer;
}
.atl-object-track .atl-track-cell--active {
  background: rgb(0 201 170 / 8%);
}
.atl-progress-line {
  position: absolute;
  z-index: 1;
  top: 21px;
  left: 0;
  height: 3px;
  background: rgb(0 201 170 / 42%);
  pointer-events: none;
}
.atl-playhead {
  position: absolute;
  z-index: 3;
  top: 0;
  bottom: 0;
  width: 2px;
  background: #f3b72e;
  box-shadow: 0 0 7px rgb(243 183 46 / 52%);
  pointer-events: none;
}
.atl-playhead::before {
  position: absolute;
  top: 0;
  left: 50%;
  width: 9px;
  height: 7px;
  border-radius: 2px 2px 5px 5px;
  background: #f3b72e;
  content: "";
  transform: translateX(-50%);
}
</style>
