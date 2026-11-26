<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { TimelinePlayback, TimelineTranslate } from "../timeline-types";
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
    totalFrames: number;
    loading?: boolean;
    loadFailed?: boolean;
    canInterpolate?: boolean;
    readonly?: boolean;
    overlay?: boolean;
    keyframe?: boolean;
    canToggleKeyframe?: boolean;
    navigationDisabled?: boolean;
    overlayDisabled?: boolean;
    playback?: TimelinePlayback;
    translate?: TimelineTranslate;
    interpolationHint?: string;
  }>(),
  {
    loading: false,
    loadFailed: false,
    canInterpolate: false,
    readonly: false,
    overlay: false,
    keyframe: false,
    canToggleKeyframe: false,
    playback: undefined,
    translate: undefined,
    interpolationHint: undefined,
  },
);
const emit = defineEmits<{
  frameChange: [frame: number];
  interpolate: [];
  overlayChange: [enabled: boolean];
  keyframeChange: [enabled: boolean];
}>();
const i18n = props.translate ? undefined : useI18n();
const t: TimelineTranslate = (key, values = {}) =>
  props.translate?.(key, values) ?? i18n?.t(key, values) ?? key;
const localPlaying = ref(false);
const playing = computed(() => props.playback?.playing ?? localPlaying.value);
const playbackSpeeds = [0.5, 1, 2, 4] as const;
const speedIndex = ref(1);
const playbackSpeed = computed(
  () => props.playback?.speed ?? playbackSpeeds[speedIndex.value],
);
const playbackDisabled = computed(
  () => empty.value || props.loadFailed || Boolean(props.playback?.disabled),
);
const speedTitle = computed(() =>
  t("imageAnnotationTimeline.speed", { speed: playbackSpeed.value }),
);
const decreaseSpeedDisabled = computed(
  () => empty.value || props.playback?.disabled || playbackSpeed.value <= 0.5,
);
const increaseSpeedDisabled = computed(
  () => empty.value || props.playback?.disabled || playbackSpeed.value >= 4,
);
const inputFrame = ref<string | number>(props.currentFrame);
let timer: number | undefined;
const empty = computed(() => props.totalFrames < 1);
const atStart = computed(() => empty.value || props.currentFrame <= 1);
const atEnd = computed(
  () => empty.value || props.currentFrame >= props.totalFrames,
);
const jumpDisabled = computed(
  () => empty.value || playing.value || props.navigationDisabled,
);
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
function handleKeyframeChange(event: Event): void {
  emit("keyframeChange", (event.currentTarget as HTMLInputElement).checked);
}

/** 叠帧仅更改展示开关，不更改当前对象或当前帧。 */
function handleOverlayChange(event: Event): void {
  emit("overlayChange", (event.currentTarget as HTMLInputElement).checked);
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
const interpolationTitle = computed(
  () =>
    props.interpolationHint ??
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
  localPlaying.value = false;
}

/** 倍速变动时替换计时器，保持当前帧及播放状态，不累计多个推进任务。 */
function startTimer(): void {
  if (timer !== undefined) window.clearInterval(timer);
  timer = window.setInterval(tick, 250 / playbackSpeed.value);
}

/** 仅在四个离散倍速间逐档切换，播放中立即应用新的帧间隔。 */
function changeSpeed(direction: -1 | 1): void {
  if (empty.value) return;
  if (props.playback) {
    props.playback.changeSpeed(direction);
    return;
  }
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
  localPlaying.value = true;
  startTimer();
}

/** 播放按钮在运行时变成暂停，始终占据同一个固定位置。 */
function handlePlay(): void {
  if (props.playback) {
    props.playback.toggle();
    return;
  }
  if (playing.value) stop();
  else play();
}

/** 重播固定从首帧开始，保留选中对象及现有标注。 */
function handleReplay(): void {
  if (props.playback) {
    props.playback.replay();
    return;
  }
  stop();
  if (empty.value) return;
  emit("frameChange", 1);
  localPlaying.value = true;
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
  <div
    class="annotation-timeline-controls font-sm"
    :aria-label="t('imageAnnotationTimeline.controls')"
  >
    <a-tooltip :title="speedTitle">
      <span class="atc-tooltip-trigger">
        <button
          type="button"
          class="atc-icon font-md"
          :aria-label="t('imageAnnotationTimeline.decreaseSpeed')"
          :disabled="decreaseSpeedDisabled"
          @click="changeSpeed(-1)"
        >
          <FastBackwardFilled />
        </button>
      </span>
    </a-tooltip>
    <button
      type="button"
      class="atc-icon atc-replay font-md"
      :title="t('imageAnnotationTimeline.replay')"
      :aria-label="t('imageAnnotationTimeline.replay')"
      :disabled="empty || playback?.disabled"
      @click="handleReplay"
    >
      <ReloadOutlined />
    </button>
    <button
      type="button"
      class="atc-icon font-md"
      :title="t('imageAnnotationTimeline.previous')"
      :aria-label="t('imageAnnotationTimeline.previous')"
      :disabled="backDisabled"
      @click="jump(currentFrame - 1)"
    >
      <StepBackwardFilled />
    </button>
    <input
      v-model="inputFrame"
      class="atc-frame font-sm"
      inputmode="numeric"
      :aria-label="t('imageAnnotationTimeline.current')"
      :disabled="jumpDisabled"
      @keydown.enter.prevent="handleInputCommit"
      @blur="handleInputCommit"
    />
    <span class="atc-total font-sm">/ {{ totalFrames }}</span>
    <button
      type="button"
      class="atc-icon font-md"
      :title="t('imageAnnotationTimeline.next')"
      :aria-label="t('imageAnnotationTimeline.next')"
      :disabled="forwardDisabled"
      @click="jump(currentFrame + 1)"
    >
      <StepForwardFilled />
    </button>
    <a-tooltip :title="playTitle">
      <span class="atc-tooltip-trigger">
        <button
          type="button"
          class="atc-icon atc-play font-md"
          :aria-label="playLabel"
          :disabled="playbackDisabled"
          @click="handlePlay"
        >
          <component :is="playIcon" />
        </button>
      </span>
    </a-tooltip>
    <a-tooltip :title="speedTitle">
      <span class="atc-tooltip-trigger">
        <button
          type="button"
          class="atc-icon font-md"
          :aria-label="t('imageAnnotationTimeline.increaseSpeed')"
          :disabled="increaseSpeedDisabled"
          @click="changeSpeed(1)"
        >
          <FastForwardFilled />
        </button>
      </span>
    </a-tooltip>
    <button
      v-if="!readonly"
      type="button"
      class="atc-command font-sm"
      :title="interpolationTitle"
      :aria-label="t('imageAnnotationTimeline.interpolate')"
      :disabled="!canInterpolate || playing"
      @click="emit('interpolate')"
    >
      {{ t("imageAnnotationTimeline.interpolate") }}
    </button>
    <label v-if="!readonly" class="atc-toggle font-sm">
      <input
        type="checkbox"
        :checked="keyframe"
        :disabled="keyframeDisabled"
        :aria-label="t('imageAnnotationTimeline.keyframe')"
        @change="handleKeyframeChange"
      />
      <span>{{ t("imageAnnotationTimeline.keyframe") }}</span>
    </label>
    <label class="atc-toggle font-sm">
      <input
        type="checkbox"
        :checked="overlay"
        :disabled="empty || overlayDisabled"
        :aria-label="t('imageAnnotationTimeline.overlay')"
        @change="handleOverlayChange"
      />
      <span>{{ t("imageAnnotationTimeline.overlay") }}</span>
    </label>
  </div>
</template>

<style lang="less" src="../workbench-timeline-controls.less"></style>
