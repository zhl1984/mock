<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { theme } from "ant-design-vue";
import type { CheckboxChangeEvent } from "ant-design-vue/es/checkbox/interface";
import {
  FastBackwardFilled,
  FastForwardFilled,
  StepBackwardFilled,
  StepForwardFilled,
  ReloadOutlined,
  CaretRightFilled,
  PauseOutlined,
} from "@ant-design/icons-vue";

const props = withDefaults(
  defineProps<{
    currentFrame: number;
    light?: boolean;
    totalFrames: number;
    loading?: boolean;
    loadFailed?: boolean;
    canInterpolate?: boolean;
    readonly?: boolean;
    overlay?: boolean;
    keyframe?: boolean;
    canToggleKeyframe?: boolean;
  }>(),
  {
    loading: false,
    light: false,
    loadFailed: false,
    canInterpolate: false,
    readonly: false,
    overlay: false,
    keyframe: false,
    canToggleKeyframe: false,
  },
);
const emit = defineEmits<{
  frameChange: [frame: number];
  interpolate: [];
  overlayChange: [enabled: boolean];
  keyframeChange: [enabled: boolean];
}>();
const { t } = useI18n();
// 工作台主题独立于管理端，Ant 控件需显式切换算法及禁用色，避免继承浅色文字。
const controlTheme = computed(() => ({
  algorithm: props.light ? theme.defaultAlgorithm : theme.darkAlgorithm,
  token: props.light
    ? {}
    : {
        colorBgContainer: "#0b1220",
        colorBgContainerDisabled: "#111c2d",
        colorText: "#dce6f5",
        colorTextDisabled: "#4f5d72",
        colorBorder: "#2a405d",
        colorPrimary: "#1677ff",
      },
}));
const playing = ref(false);
const playbackSpeeds = [0.5, 1, 2, 4] as const;
const speedIndex = ref(1);
const playbackSpeed = computed(() => playbackSpeeds[speedIndex.value]);
const speedTitle = computed(() =>
  t("imageAnnotationTimeline.speed", { speed: playbackSpeed.value }),
);
const decreaseSpeedDisabled = computed(
  () => empty.value || speedIndex.value === 0,
);
const increaseSpeedDisabled = computed(
  () => empty.value || speedIndex.value === playbackSpeeds.length - 1,
);
const inputFrame = ref<string | number>(props.currentFrame);
let timer: number | undefined;
const empty = computed(() => props.totalFrames < 1);
const atStart = computed(() => empty.value || props.currentFrame <= 1);
const atEnd = computed(
  () => empty.value || props.currentFrame >= props.totalFrames,
);
const jumpDisabled = computed(() => empty.value || playing.value);
const backDisabled = computed(() => jumpDisabled.value || atStart.value);
const forwardDisabled = computed(() => jumpDisabled.value || atEnd.value);
const keyframeDisabled = computed(
  () =>
    !props.canToggleKeyframe ||
    props.readonly ||
    props.loading ||
    props.loadFailed ||
    playing.value ||
    empty.value,
);

/** 真实复选框事件统一转换为受控状态，避免点击文字与方框触发两次。 */
function handleKeyframeChange(event: CheckboxChangeEvent): void {
  emit("keyframeChange", Boolean(event.target.checked));
}

/** 叠帧仅更改展示开关，不更改当前对象或当前帧。 */
function handleOverlayChange(event: CheckboxChangeEvent): void {
  emit("overlayChange", Boolean(event.target.checked));
}
const playLabel = computed(() =>
  t(
    playing.value
      ? "imageAnnotationTimeline.pause"
      : "imageAnnotationTimeline.play",
  ),
);
const playIcon = computed(() =>
  playing.value ? PauseOutlined : CaretRightFilled,
);
const playTitle = computed(() =>
  t(
    playing.value
      ? "imageAnnotationTimeline.pauseAtSpeed"
      : "imageAnnotationTimeline.playAtSpeed",
    { speed: playbackSpeed.value },
  ),
);
const interpolationTitle = computed(() =>
  t(
    props.canInterpolate
      ? "imageAnnotationTimeline.interpolateTip"
      : "imageAnnotationTimeline.interpolateUnavailable",
  ),
);

/** 暂停及卸载共享清理入口，不允许隐藏的工作台继续推进帧号。 */
function stop(): void {
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
  playing.value = false;
}

/** 倍速变动时替换计时器，保持当前帧及播放状态，不累计多个推进任务。 */
function startTimer(): void {
  if (timer !== undefined) window.clearInterval(timer);
  timer = window.setInterval(tick, 250 / playbackSpeed.value);
}

/** 仅在四个离散倍速间逐档切换，播放中立即应用新的帧间隔。 */
function changeSpeed(direction: -1 | 1): void {
  if (empty.value) return;
  const nextIndex = speedIndex.value + direction;
  // 边界不循环，禁用按钮之外也防止越界调用。
  if (nextIndex < 0 || nextIndex >= playbackSpeeds.length) return;
  speedIndex.value = nextIndex;
  if (playing.value) startTimer();
}

/** 播放等待当前资源完成，失败或抵达末帧时停止，不跳过未显示的帧。 */
function tick(): void {
  if (props.loadFailed || empty.value) {
    stop();
    return;
  }
  if (props.loading) return;
  if (atEnd.value) {
    stop();
    return;
  }
  emit("frameChange", props.currentFrame + 1);
}

/** 末帧重新播放时返回首帧，普通暂停后从当前帧继续。 */
function play(): void {
  if (empty.value || props.loadFailed) return;
  stop();
  if (atEnd.value) emit("frameChange", 1);
  playing.value = true;
  startTimer();
}

/** 播放按钮在运行时变成暂停，始终占据同一个固定位置。 */
function handlePlay(): void {
  if (playing.value) stop();
  else play();
}

/** 重播固定从首帧开始，保留选中对象及现有标注。 */
function handleReplay(): void {
  stop();
  if (empty.value) return;
  emit("frameChange", 1);
  playing.value = true;
  startTimer();
}

/** 非播放状态下发出合法跳转；不会把空序列转换成虚构首帧。 */
function jump(frame: number): void {
  if (jumpDisabled.value) return;
  emit("frameChange", Math.max(1, Math.min(props.totalFrames, frame)));
}

/** 回车与失焦确认输入，非数值还原，越界和小数规范为合法整数帧。 */
function handleInputCommit(): void {
  const value = Number(inputFrame.value);
  if (
    !jumpDisabled.value &&
    String(inputFrame.value).trim() &&
    Number.isFinite(value)
  ) {
    jump(Math.floor(value));
  }
  inputFrame.value = props.currentFrame;
}

watch(
  () => props.currentFrame,
  (frame) => {
    inputFrame.value = frame;
  },
);
watch(
  () => props.loadFailed,
  (failed) => {
    if (failed) stop();
  },
);
watch(
  () => props.totalFrames,
  () => {
    if (empty.value) stop();
  },
);
onBeforeUnmount(stop);
</script>

<template>
  <a-config-provider :auto-insert-space-in-button="false" :theme="controlTheme">
    <div
      class="annotation-timeline-controls font-xs"
      :aria-label="t('imageAnnotationTimeline.controls')"
    >
      <a-tooltip :title="speedTitle">
        <span class="atc-tooltip-trigger">
          <a-button
            class="atc-icon font-md"
            :aria-label="t('imageAnnotationTimeline.decreaseSpeed')"
            :disabled="decreaseSpeedDisabled"
            @click="changeSpeed(-1)"
          >
            <template #icon><FastBackwardFilled /></template>
          </a-button>
        </span>
      </a-tooltip>
      <a-button
        class="atc-icon atc-replay font-md"
        :title="t('imageAnnotationTimeline.replay')"
        :aria-label="t('imageAnnotationTimeline.replay')"
        :disabled="empty"
        @click="handleReplay"
      >
        <template #icon><ReloadOutlined /></template>
      </a-button>
      <a-button
        class="atc-icon font-md"
        :title="t('imageAnnotationTimeline.previous')"
        :aria-label="t('imageAnnotationTimeline.previous')"
        :disabled="backDisabled"
        @click="jump(currentFrame - 1)"
      >
        <template #icon><StepBackwardFilled /></template>
      </a-button>
      <a-input
        v-model:value="inputFrame"
        class="atc-frame font-base"
        inputmode="numeric"
        :aria-label="t('imageAnnotationTimeline.current')"
        :disabled="jumpDisabled"
        @press-enter="handleInputCommit"
        @blur="handleInputCommit"
      />
      <span class="atc-total font-base">/ {{ totalFrames }}</span>
      <a-button
        class="atc-icon font-md"
        :title="t('imageAnnotationTimeline.next')"
        :aria-label="t('imageAnnotationTimeline.next')"
        :disabled="forwardDisabled"
        @click="jump(currentFrame + 1)"
      >
        <template #icon><StepForwardFilled /></template>
      </a-button>
      <a-tooltip :title="playTitle">
        <span class="atc-tooltip-trigger">
          <a-button
            class="atc-icon atc-play font-md"
            :aria-label="playLabel"
            :disabled="empty || loadFailed"
            @click="handlePlay"
          >
            <template #icon><component :is="playIcon" /></template>
          </a-button>
        </span>
      </a-tooltip>
      <a-tooltip :title="speedTitle">
        <span class="atc-tooltip-trigger">
          <a-button
            class="atc-icon font-md"
            :aria-label="t('imageAnnotationTimeline.increaseSpeed')"
            :disabled="increaseSpeedDisabled"
            @click="changeSpeed(1)"
          >
            <template #icon><FastForwardFilled /></template>
          </a-button>
        </span>
      </a-tooltip>
      <a-button
        v-if="!readonly"
        class="atc-command font-xs"
        :title="interpolationTitle"
        :aria-label="t('imageAnnotationTimeline.interpolate')"
        :disabled="!canInterpolate || playing"
        @click="emit('interpolate')"
        >{{ t("imageAnnotationTimeline.interpolate") }}</a-button
      >
      <a-checkbox
        v-if="!readonly"
        class="atc-toggle font-xs"
        :checked="keyframe"
        :disabled="keyframeDisabled"
        :aria-label="t('imageAnnotationTimeline.keyframe')"
        @change="handleKeyframeChange"
        >{{ t("imageAnnotationTimeline.keyframe") }}</a-checkbox
      >
      <a-checkbox
        class="atc-toggle font-xs"
        :checked="overlay"
        :disabled="empty"
        :aria-label="t('imageAnnotationTimeline.overlay')"
        @change="handleOverlayChange"
        >{{ t("imageAnnotationTimeline.overlay") }}</a-checkbox
      >
    </div>
  </a-config-provider>
</template>

<style scoped lang="less">
.annotation-timeline-controls {
  display: flex;
  width: max-content;
  max-width: 100%;
  align-items: center;
  gap: 6px;
  padding: 1px 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.annotation-timeline-controls::-webkit-scrollbar {
  display: none;
}
.atc-tooltip-trigger {
  display: inline-flex;
  flex-shrink: 0;
}
.atc-icon,
.atc-command,
.atc-toggle,
.atc-frame {
  box-sizing: border-box;
  height: 25px;
  flex-shrink: 0;
  border: 1px solid
    var(--atl-control-border, var(--iaw-control-border, #2a405d));
  border-radius: 5px;
  background: var(--atl-panel, #fff);
  color: var(--atl-text, #434343);
  box-shadow: 0 1px 2px rgb(0 0 0 / 8%);
  font-family: inherit;
  font-weight: 400;
}
.atc-icon {
  display: inline-flex;
  width: 25px;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.atc-icon :deep(.anticon) {
  font-size: inherit;
}
.atc-replay :deep(.anticon) {
  font-size: 14px;
}
.atc-icon:disabled,
.atc-command:disabled,
.atc-frame:disabled {
  color: var(--atl-disabled, var(--iaw-text-muted, #8798b1));
}
.atc-play:not(:disabled) {
  color: var(--dm-primary-hover, #69a9ff);
}
.atc-frame {
  width: 60px;
  padding: 0 8px;
  line-height: 23px;
  text-align: center;
}
.atc-total {
  display: inline-flex;
  height: 25px;
  min-width: 30px;
  align-items: center;
  flex-shrink: 0;
  color: var(--atl-muted, var(--iaw-text-secondary, #b7c4d7));
  line-height: 1;
  white-space: nowrap;
}
.atc-command {
  width: auto;
  padding: 0 10px;
  line-height: 23px;
  font-size: inherit;
}
.atc-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 0 5px;
  white-space: nowrap;
  font-size: inherit;
}
.atc-toggle :deep(.ant-checkbox) {
  top: 0;
}
.atc-toggle :deep(.ant-checkbox-inner) {
  width: 14px;
  height: 14px;
}
.atc-toggle :deep(.ant-checkbox + span) {
  padding: 0;
}
.atc-toggle :deep(.ant-checkbox-inner::after) {
  width: 4px;
  height: 7px;
}
.atc-toggle.ant-checkbox-wrapper-disabled {
  color: var(--atl-disabled, var(--iaw-text-muted, #8798b1));
}
</style>
