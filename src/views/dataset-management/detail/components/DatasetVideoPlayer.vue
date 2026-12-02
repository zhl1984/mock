<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import {
  CaretRightFilled,
  PauseOutlined,
  SoundOutlined,
} from "@ant-design/icons-vue";
import { useI18n } from "vue-i18n";

defineProps<{ src: string }>();
const emit = defineEmits<{
  dimensions: [value: { width: number; height: number }];
}>();
const { t } = useI18n();
const media = ref<HTMLVideoElement>();
const time = ref(0);
const duration = ref(0);
const paused = ref(true);
const muted = ref(false);
const volume = ref(1);
const speed = ref(1);
const failed = ref(false);
const rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
const progress = computed(() =>
  duration.value ? (time.value / duration.value) * 100 : 0,
);

/** 使用媒体事件回显实际状态；未读到元数据时不允许定位。 */
function handleMediaState(): void {
  const video = media.value;
  if (!video) return;
  time.value = video.currentTime;
  duration.value = Number.isFinite(video.duration) ? video.duration : 0;
  paused.value = video.paused || video.ended;
  muted.value = video.muted;
  volume.value = video.volume;
  speed.value = video.playbackRate;
}

/** 分辨率取原视频的元数据，避免使用缩略图的尺寸。 */
function handleMetadata(): void {
  handleMediaState();
  const video = media.value;
  if (video?.videoWidth && video.videoHeight)
    emit("dimensions", { width: video.videoWidth, height: video.videoHeight });
}

/** 点击画面、中央播放按钮与工具条共享真实播放状态。 */
async function handlePlayback(): Promise<void> {
  const video = media.value;
  if (!video || failed.value) return;
  if (!video.paused) {
    video.pause();
    return;
  }
  try {
    await video.play();
  } catch (cause) {
    // 切换样本期间中断播放是正常行为。
    if (
      media.value === video &&
      !(cause instanceof DOMException && cause.name === "AbortError")
    )
      failed.value = true;
  }
}

/** 进度滑杆的值直接对应视频秒数，支持鼠标拖动和键盘定位。 */
function handleSeek(event: Event): void {
  if (
    media.value &&
    event.currentTarget instanceof HTMLInputElement &&
    duration.value
  )
    media.value.currentTime = event.currentTarget.valueAsNumber;
  handleMediaState();
}

/** 修改倍速后由 ratechange 更新当前选择。 */
function handleSpeed(event: Event): void {
  if (media.value && event.currentTarget instanceof HTMLSelectElement)
    media.value.playbackRate = Number(event.currentTarget.value);
}

/** 静音状态独立于设置的音量，取消静音恢复声音。 */
function handleMute(): void {
  const video = media.value;
  if (!video) return;
  if (!video.volume) {
    video.volume = 1;
    video.muted = false;
  } else video.muted = !video.muted;
}

/** 主动调整音量时解除静音，零音量由控件如实回显。 */
function handleVolume(event: Event): void {
  if (!media.value || !(event.currentTarget instanceof HTMLInputElement))
    return;
  media.value.volume = event.currentTarget.valueAsNumber;
  media.value.muted = false;
}

/** 按实际时长展示分秒，长视频保留小时。 */
function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const pad = (part: number) => String(part).padStart(2, "0");
  const minutes = pad(Math.floor(whole / 60) % 60);
  return (
    (whole >= 3600 ? pad(Math.floor(whole / 3600)) + ":" : "") +
    minutes +
    ":" +
    pad(whole % 60)
  );
}

onBeforeUnmount(() => {
  if (media.value && !media.value.paused) media.value.pause();
});
</script>

<template>
  <div class="dataset-video-player">
    <video
      ref="media"
      class="dvp-media"
      :src="src"
      playsinline
      preload="metadata"
      @loadedmetadata="handleMetadata"
      @durationchange="handleMediaState"
      @timeupdate="handleMediaState"
      @play="handleMediaState"
      @pause="handleMediaState"
      @ended="handleMediaState"
      @volumechange="handleMediaState"
      @ratechange="handleMediaState"
      @error="failed = true"
      @click="handlePlayback"
    />
    <span v-if="failed" class="dvp-center" role="alert">{{
      t("datasetManagement.detail.videoLoadFailed")
    }}</span>
    <button
      v-else-if="paused"
      class="dvp-button dvp-center dvp-play"
      type="button"
      :aria-label="t('datasetManagement.detail.videoPlay')"
      @click="handlePlayback"
    >
      <CaretRightFilled />
    </button>
    <div class="dvp-controls">
      <input
        class="dvp-seek"
        :style="{ '--dvp-progress': progress + '%' }"
        type="range"
        min="0"
        :max="duration"
        :value="time"
        step="any"
        :disabled="!duration || failed"
        :aria-label="t('datasetManagement.detail.videoSeek')"
        @input="handleSeek"
      />
      <div class="dvp-actions flex-between items-center gap-12">
        <div class="items-center gap-8">
          <button
            class="dvp-button"
            type="button"
            :aria-label="
              t(
                paused
                  ? 'datasetManagement.detail.videoPlay'
                  : 'datasetManagement.detail.videoPause',
              )
            "
            :disabled="failed"
            @click="handlePlayback"
          >
            <CaretRightFilled v-if="paused" /><PauseOutlined v-else />
          </button>
          <span class="dvp-time"
            >{{ formatTime(time) }}
            <span>/ {{ formatTime(duration) }}</span></span
          >
        </div>
        <div class="items-center gap-8">
          <select
            class="dvp-rate font-base"
            :value="speed"
            :aria-label="t('datasetManagement.detail.videoSpeed')"
            :disabled="failed"
            @change="handleSpeed"
          >
            <option v-for="rate in rates" :key="rate" :value="rate">
              {{
                rate === 1
                  ? t("datasetManagement.detail.videoSpeed")
                  : rate + "×"
              }}
            </option>
          </select>
          <button
            class="dvp-button"
            :class="{ 'dvp-button--muted': muted || !volume }"
            type="button"
            :aria-label="
              t(
                muted || !volume
                  ? 'datasetManagement.detail.videoUnmute'
                  : 'datasetManagement.detail.videoMute',
              )
            "
            :disabled="failed"
            @click="handleMute"
          >
            <SoundOutlined />
          </button>
          <input
            class="dvp-volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            :value="muted ? 0 : volume"
            :disabled="failed"
            :aria-label="t('datasetManagement.detail.videoVolume')"
            @input="handleVolume"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dataset-video-player {
  position: absolute;
  inset: 0;
  color: white;
  background: #0e1012;
}
.dvp-media {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.dvp-controls {
  position: absolute;
  inset: auto 0 0;
  padding: 8px 16px;
  background: linear-gradient(transparent, rgb(0 0 0 / 78%));
}
.dvp-seek {
  appearance: none;
  display: block;
  width: 100%;
  height: 20px;
  margin: 0;
  background: transparent;
  cursor: pointer;
}
.dvp-seek::-webkit-slider-runnable-track,
.dvp-seek::-webkit-slider-thumb {
  appearance: none;
}
.dvp-seek::-webkit-slider-runnable-track {
  height: 4px;
  background: linear-gradient(
    to right,
    white var(--dvp-progress),
    rgb(255 255 255 / 45%) var(--dvp-progress)
  );
}
.dvp-seek::-webkit-slider-thumb {
  width: 12px;
  height: 12px;
  margin-top: -4px;
  border-radius: 50%;
  background: white;
}
.dvp-seek::-moz-range-track {
  height: 4px;
  background: rgb(255 255 255 / 45%);
}
.dvp-seek::-moz-range-progress {
  height: 4px;
  background: white;
}
.dvp-volume {
  width: clamp(28px, 6vw, 64px);
  accent-color: white;
}
.dvp-button,
.dvp-rate {
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
}
.dvp-button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--ant-border-radius, 6px);
}
.dvp-button :deep(svg) {
  display: block;
  width: 1em;
  height: 1em;
}
.dvp-button:hover:not(:disabled) {
  background: rgb(255 255 255 / 16%);
}
.dvp-button--muted {
  opacity: 0.5;
}
.dvp-rate option {
  color: var(--dm-text);
  background: var(--dm-bg-container);
}
.dvp-time {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.dvp-time > span {
  opacity: 0.65;
}
.dvp-center {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
}
.dvp-play {
  width: 56px;
  height: 56px;
  padding: 0;
  border-radius: 50%;
  background: rgb(0 0 0 / 45%);
}
/* 右指三角形的重心偏左，向右补偿以对齐圆形底座。 */
.dvp-play :deep(svg) {
  width: 32px;
  height: 32px;
  transform: translateX(2px);
}
</style>
