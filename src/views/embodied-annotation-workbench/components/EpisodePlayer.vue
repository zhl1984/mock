<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  FastBackwardOutlined,
  FastForwardOutlined,
  PlayCircleFilled,
  PauseOutlined,
  ExpandOutlined,
  SyncOutlined,
  SoundOutlined,
} from "@ant-design/icons-vue";
import type {
  ActionSegment,
  TargetObject,
  TargetKeyframe,
} from "@/api/embodied-annotation-workbench/types";
import { formatTime } from "@/api/embodied-annotation-workbench/validation";

const props = defineProps<{
  episodeId: string;
  durationMs: number;
  fps: number;
  currentMs: number;
  action?: ActionSegment;
  target?: TargetObject;
  locked: boolean;
}>();
const emit = defineEmits<{
  seek: [ms: number];
  target: [];
  boundary: [patch: Partial<ActionSegment>];
}>();
const { t } = useI18n();
const playing = ref(false);
const speed = ref(1);
const loop = ref(false);
const mode = ref("rgb");
const visual = ref<HTMLElement | null>(null);
const video = ref<HTMLVideoElement | null>(null);
let timer: number | undefined;
let lastPlaybackMs: number | undefined;
const modes = computed(() =>
  ["rgb", "depth", "trajectory", "joint"].map((value) => ({
    value,
    label: t(`embodiedWorkbench.${value}`),
  })),
);
const modeName = computed(
  () => modes.value.find((item) => item.value === mode.value)?.label,
);
const modeClass = computed(() => `ep-visual ep-visual--${mode.value}`);
const source = `${import.meta.env.BASE_URL}media/embodied-annotation/ego-retail-item-grasping.mp4`;
const frameCaption = computed(() =>
  t("embodiedWorkbench.frameCount", {
    current: Math.round((props.currentMs * props.fps) / 1000),
    total: Math.round((props.durationMs * props.fps) / 1000),
  }),
);
const speeds = [0.25, 0.5, 1, 1.5, 2].map((value) => ({
  value,
  label: `${value}x`,
}));
const nearestBox = computed(() =>
  props.target?.keyframes.reduce<TargetKeyframe | undefined>(
    (best, frame) =>
      !best ||
      Math.abs(frame.timeMs - props.currentMs) <
        Math.abs(best.timeMs - props.currentMs)
        ? frame
        : best,
    undefined,
  ),
);
const boxStyle = computed(() =>
  nearestBox.value
    ? {
        left: `${nearestBox.value.box.x}%`,
        top: `${nearestBox.value.box.y}%`,
        width: `${nearestBox.value.box.width}%`,
        height: `${nearestBox.value.box.height}%`,
      }
    : {},
);

/** 定位同时更新真实视频和父级时间轴，保持逐帧及动作跳转一致。 */
function handleSeek(value: unknown) {
  if (typeof value !== "number") return;
  const ms = Math.max(0, Math.min(props.durationMs, Math.round(value)));
  if (video.value) video.value.currentTime = ms / 1000;
  emit("seek", ms);
}
/** 从结束位置播放时回到起点，动作循环优先使用所选动作范围。 */
async function handlePlay() {
  if (playing.value) {
    playing.value = false;
    return;
  }
  if (!video.value) return;
  if (props.currentMs >= props.durationMs)
    handleSeek(loop.value && props.action ? props.action.startMs : 0);
  try {
    await video.value.play();
    playing.value = true;
  } catch {
    handleMediaError();
  }
}
/** 元数据就绪后恢复初始定位和倍速，不修改已保存的标注范围。 */
function handleMediaReady() {
  if (!video.value) return;
  video.value.currentTime = props.currentMs / 1000;
  video.value.playbackRate = speed.value;
}
/** 解码或播放失败时停止时间推进并反馈，避免展示虚假播放状态。 */
function handleMediaError() {
  playing.value = false;
  message.error(t("embodiedWorkbench.mediaFailed"));
}
/** 视频自然结束时维持动作循环，否则停在现有标注终点。 */
async function handleMediaEnded() {
  if (loop.value && props.action && video.value) {
    handleSeek(props.action.startMs);
    try {
      await video.value.play();
    } catch {
      handleMediaError();
    }
    return;
  }
  playing.value = false;
  handleSeek(props.durationMs);
}
/** 快进与快退限定在视频范围内。 */
function handleSkip(direction: number) {
  handleSeek(props.currentMs + direction * 5000);
}
/** 倍速只接收已公开的可选值。 */
function handleSpeed(value: unknown) {
  if (typeof value === "number") {
    speed.value = value;
    if (video.value) video.value.playbackRate = value;
  }
}
/** 循环当前动作，不改变保存的标注数据。 */
function handleLoop() {
  loop.value = !loop.value;
}
/** 媒体标签切换保留当前时间和目标选择。 */
function handleMode(value: string) {
  mode.value = value;
}
/** 目标框点击打开目标属性，标注数据仍由父级负责更新。 */
function handleTarget() {
  emit("target");
}
/** 全屏只放大媒体画面，浏览器拒绝时提供可见反馈。 */
async function handleFullscreen() {
  try {
    await visual.value?.requestFullscreen();
  } catch {
    message.warning(t("embodiedWorkbench.fullscreenFailed"));
  }
}
/** 清理上一播放会话，避免切换样本或组件销毁后继续推进时间。 */
function stopTimer() {
  if (timer !== undefined) {
    window.clearInterval(timer);
    timer = undefined;
  }
}
watch(playing, (active) => {
  stopTimer();
  if (!active) {
    video.value?.pause();
    // 停回最后显示的标注时刻，避免暂停画面与帧号相差一帧。
    handleSeek(props.currentMs);
    return;
  }
  timer = window.setInterval(() => {
    if (!video.value || video.value.seeking) return;
    // 以视频时钟驱动标注，缓冲期间不自行累加时间。
    const next = Math.round(video.value.currentTime * 1000);
    if (loop.value && props.action && next >= props.action.endMs) {
      handleSeek(props.action.startMs);
      return;
    }
    if (next >= props.durationMs) {
      handleSeek(props.durationMs);
      playing.value = false;
      return;
    }
    lastPlaybackMs = next;
    emit("seek", next);
  }, 1000 / props.fps);
});
watch(
  () => props.currentMs,
  (ms) => {
    // 播放器自己的时间回传无需重新 seek，外部时间轴和逐帧定位则立即同步。
    if (video.value && ms !== lastPlaybackMs)
      video.value.currentTime = ms / 1000;
  },
);
watch(
  () => props.episodeId,
  () => {
    playing.value = false;
    lastPlaybackMs = undefined;
  },
);

/** 输入框、下拉与组合输入正在编辑时不抢占键盘快捷键。 */
function handleKeyboard(event: KeyboardEvent) {
  if (
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (event.target instanceof Element &&
      event.target.closest(
        "input, textarea, select, [contenteditable='true'], [role='combobox']",
      ))
  )
    return;
  if (event.code === "Space") {
    event.preventDefault();
    handlePlay();
  }
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    handleSeek(
      props.currentMs +
        ((event.key === "ArrowLeft" ? -1 : 1) * 1000) / props.fps,
    );
  }
  if (!props.locked && props.action && event.key.toLowerCase() === "i")
    emit("boundary", { startMs: props.currentMs });
  if (!props.locked && props.action && event.key.toLowerCase() === "o")
    emit("boundary", { endMs: props.currentMs });
}
onMounted(() => window.addEventListener("keydown", handleKeyboard));
onBeforeUnmount(() => {
  stopTimer();
  window.removeEventListener("keydown", handleKeyboard);
});
</script>

<template>
  <section class="episode-player flex flex-column">
    <div class="ep-stage flex flex-column">
      <div class="ep-heading items-center gap-8 pd-x-12 font-xs">
        <i />{{ modeName }}
      </div>
      <div ref="visual" :class="modeClass">
        <video
          ref="video"
          :src="source"
          :aria-label="t('embodiedWorkbench.demoMedia')"
          class="ep-video"
          preload="auto"
          muted
          playsinline
          @loadedmetadata="handleMediaReady"
          @ended="handleMediaEnded"
          @error="handleMediaError"
        />
        <div v-if="mode === 'depth'" class="ep-depth" />
        <svg
          v-if="mode === 'trajectory'"
          class="ep-trajectory"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <path d="M22 82 C35 62,44 68,51 48 S68 30,81 22" />
          <circle cx="51" cy="48" r="1.5" />
        </svg>
        <div
          v-if="mode === 'joint'"
          class="ep-joints flex flex-column gap-8 pd-12"
        >
          <span>{{ t("embodiedWorkbench.shoulder") }}</span
          ><span>{{ t("embodiedWorkbench.elbow") }}</span
          ><span>{{ t("embodiedWorkbench.wrist") }}</span>
        </div>
        <button
          v-if="nearestBox?.visible"
          type="button"
          class="ep-target"
          :style="boxStyle"
          :aria-label="t('embodiedWorkbench.targetTab')"
          @click="handleTarget"
        >
          <span class="font-xs"
            >{{ target?.name }} · {{ target?.trackId }}</span
          >
        </button>
        <div class="ep-caption flex-between pd-x-12 font-xs">
          <span>{{ formatTime(currentMs) }} / {{ formatTime(durationMs) }}</span
          ><span>{{ frameCaption }}</span>
        </div>
      </div>
      <div class="ep-controls items-center gap-8 pd-x-12">
        <a-button
          type="text"
          :aria-label="t('embodiedWorkbench.backFive')"
          @click="handleSkip(-1)"
          ><template #icon><FastBackwardOutlined /></template
        ></a-button>
        <a-button
          type="primary"
          shape="circle"
          :aria-label="
            t(playing ? 'embodiedWorkbench.pause' : 'embodiedWorkbench.play')
          "
          @click="handlePlay"
          ><template #icon
            ><PauseOutlined v-if="playing" /><PlayCircleFilled
              v-else /></template
        ></a-button>
        <a-button
          type="text"
          :aria-label="t('embodiedWorkbench.forwardFive')"
          @click="handleSkip(1)"
          ><template #icon><FastForwardOutlined /></template
        ></a-button>
        <a-slider
          class="ep-progress flex-1"
          :min="0"
          :max="durationMs"
          :value="currentMs"
          :tooltip-open="false"
          :aria-label="t('embodiedWorkbench.timeline')"
          @change="handleSeek"
        />
        <a-select
          :value="speed"
          :options="speeds"
          class="ep-speed"
          :aria-label="t('embodiedWorkbench.speed')"
          @change="handleSpeed"
        />
        <a-button
          type="text"
          :aria-label="t('embodiedWorkbench.fullscreen')"
          @click="handleFullscreen"
          ><template #icon><ExpandOutlined /></template
        ></a-button>
        <a-button
          :type="loop ? 'primary' : 'text'"
          :aria-label="t('embodiedWorkbench.loop')"
          :aria-pressed="loop"
          @click="handleLoop"
          ><template #icon><SyncOutlined /></template></a-button
        ><SoundOutlined class="ep-muted" />
      </div>
    </div>
    <div
      class="ep-modes items-center flex-wrap gap-8 pd-12"
      role="tablist"
      :aria-label="t('embodiedWorkbench.demoMedia')"
    >
      <a-button
        v-for="item in modes"
        :key="item.value"
        :type="mode === item.value ? 'primary' : 'default'"
        :ghost="mode === item.value"
        role="tab"
        :aria-selected="mode === item.value"
        @click="handleMode(item.value)"
      >
        {{ item.label }}
      </a-button>
    </div>
  </section>
</template>

<style scoped>
.episode-player {
  min-height: 280px;
  flex: 1;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ep-stage {
  flex: 1;
  min-height: 0;
  background: #0d1724;
  color: #d7dfec;
}
.ep-heading {
  flex: 0 0 36px;
}
.ep-heading i {
  width: 7px;
  height: 7px;
  background: var(--dm-success);
  border-radius: 50%;
}
.ep-visual {
  position: relative;
  flex: 1;
  min-height: 160px;
  overflow: hidden;
  background: #0b141f;
}
.ep-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.ep-target {
  position: absolute;
  background: transparent;
  border: 2px solid #18a9ff;
  cursor: pointer;
  z-index: 2;
}
.ep-target span {
  position: absolute;
  bottom: 100%;
  left: -2px;
  padding: 3px 6px;
  color: #fff;
  background: #1677ff;
  white-space: nowrap;
}
.ep-caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 10px;
  color: #fff;
  text-shadow: 0 1px 3px #000;
}
.ep-controls {
  flex: 0 0 50px;
}
.ep-controls :deep(.ant-btn-text) {
  color: #cfdaea;
}
.ep-progress {
  margin-inline: 8px;
}
.ep-speed {
  width: 72px;
}
.ep-muted {
  color: #77859a;
}
.ep-modes {
  flex: 0 0 auto;
  min-height: 48px;
}
.ep-depth {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    130deg,
    rgb(21 63 255 / 50%),
    rgb(0 221 190 / 40%),
    rgb(255 166 0 / 40%)
  );
  mix-blend-mode: color;
  pointer-events: none;
}
.ep-trajectory {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.ep-trajectory path {
  fill: none;
  stroke: #66f7c2;
  stroke-width: 0.7;
  stroke-dasharray: 2 1;
}
.ep-trajectory circle {
  fill: #66f7c2;
}
.ep-joints {
  position: absolute;
  right: 20px;
  top: 20px;
  background: rgb(5 17 31 / 85%);
  border: 1px solid #31445a;
  border-radius: 6px;
  color: #88f9dc;
}
.ep-visual:fullscreen {
  min-height: 100vh;
}
@media (max-width: 1100px) {
  .ep-controls {
    gap: 4px;
    padding-inline: 8px;
  }
}
</style>
