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
import {
  VideoTrack,
  extractVideoThumbnails,
  usePlaybackStore,
  useScaleStore,
  useTracksStore,
} from "vue-clip-track";
import type {
  MediaClip,
  Track,
  ThemeConfig,
  ClipTypeConfig,
} from "vue-clip-track";

const { t } = useI18n();
const editor = ref<InstanceType<typeof VideoTrack>>();
const video = ref<HTMLVideoElement>();
const playback = usePlaybackStore();
const scale = useScaleStore();
const tracks = useTracksStore();
const mode = ref("seconds");
const themeMode = ref("light");
const showObjects = ref(false);
const timelineElement = ref<HTMLElement>();
const trackHeight = ref(130);
const rulerWidth = ref(0);
const objectCenters = ref<number[]>([]);
const gutterRows = ref<Array<{ id: string; style: Record<string, string> }>>(
  [],
);
let trackObserver: ResizeObserver | undefined;
const fps = ref(30);
const source = ref("/flower.mp4");
const duration = ref(0);
// 100% 表示视频完整铺满轨道区，而不是固定每秒多少像素。
const basePixelsPerSecond = computed(() =>
  rulerWidth.value > 0 && duration.value > 0
    ? rulerWidth.value / duration.value
    : 160,
);
const thumbnails = ref<string[]>([]);
const status = ref("loading");
const scrollLeft = ref(0);
let fileUrl = "";
let generation = 0;
let animation = 0;

// 图片模式不提供 clip-content，让组件使用原生视频缩略图渲染。
const contentSlot = computed(() =>
  mode.value === "seconds" ? "clip-content" : "demo-unused",
);
const frameMode = computed(() => mode.value === "frames");
const rootClass = computed(() => ({ "td-editor--frames": frameMode.value }));
const currentFrame = computed(() =>
  Math.round(playback.currentTime * fps.value),
);
const currentDisplay = computed(
  () => `${playback.currentTime.toFixed(3)} s · ${currentFrame.value} f`,
);
const zoomDisplay = computed(() => `${Math.round(Number(scale.scale) * 100)}%`);
const statusText = computed(() => t(status.value));
const clipData = computed(() =>
  JSON.stringify(
    tracks.tracks.flatMap((track: Track) =>
      track.clips.map((clip) => ({
        id: clip.id,
        start: Number(clip.startTime.toFixed(3)),
        end: Number(clip.endTime.toFixed(3)),
      })),
    ),
    null,
    2,
  ),
);
/** 时间与帧模式统一格式化；时长末端保留毫秒精度。 */
function formatRulerLabel(time: number) {
  return frameMode.value
    ? `${Math.round(time * fps.value)}f`
    : `${Number(time.toFixed(3))}s`;
}

/** 将目标间隔取为 1、2、5 系列的易读数值；标签拥挤时只向上取整。 */
function selectNiceInterval(target: number, roundUp = false) {
  const unit = 10 ** Math.floor(Math.log10(target));
  const candidates = [1, 2, 5, 10].map((value) => value * unit);
  if (roundUp) return candidates.find((value) => value >= target) ?? unit * 10;
  return candidates.reduce((best, value) =>
    Math.abs(value - target) <= Math.abs(best - target) ? value : best,
  );
}

// 时间视图约分五段，缩放后使用可见时长；帧视图暂沿用既有间隔。
const majorInterval = computed(() => {
  const pixelsPerSecond = scale.actualPixelsPerSecond;
  if (frameMode.value) return scale.rulerConfig.majorInterval;
  if (duration.value <= 0 || pixelsPerSecond <= 0) return 1;
  const visibleDuration =
    rulerWidth.value > 0
      ? Math.min(duration.value, rulerWidth.value / pixelsPerSecond)
      : duration.value;
  const preferred = selectNiceInterval(visibleDuration / 5);
  // 72px 包含标签宽度与留白，窄视口避免标签挤在一起。
  return preferred * pixelsPerSecond >= 72
    ? preferred
    : selectNiceInterval(72 / pixelsPerSecond, true);
});

// 标签与刻度线共用时间坐标，末端文字由右侧留白容纳，不移动其中心。
const marks = computed(() => {
  const interval = majorInterval.value;
  const width = duration.value * scale.actualPixelsPerSecond;
  const count = Math.floor(duration.value / interval);
  const times = Array.from(
    { length: count + 1 },
    (_, index) => index * interval,
  ).filter((time) => time * scale.actualPixelsPerSecond < width - 72);
  const result = times.map((time) => ({
    label: formatRulerLabel(time),
    className: "td-mark",
    style: {
      left: `${time * scale.actualPixelsPerSecond}px`,
      "--td-tick-offset": "0px",
    },
  }));
  if (duration.value > 0) {
    result.push({
      label: formatRulerLabel(duration.value),
      className: "td-mark td-mark--end",
      style: {
        left: `${width}px`,
        "--td-tick-offset": "0px",
      },
    });
  }
  return result;
});
const rulerStyle = computed(() => ({
  transform: `translateX(${-scrollLeft.value}px)`,
}));
// 游标与对象标记共用当前缩放和滚动坐标，行高从实际 DOM 测量。
const timelineStyle = computed(() => ({
  "--td-content-width": `${Math.max(0, duration.value) * scale.actualPixelsPerSecond}px`,
  "--td-track-height": `${trackHeight.value}px`,
  "--td-action-count": `"${tracks.tracks[0]?.clips.length ?? 0}"`,
  height: `${36 + trackHeight.value + 12}px`,
}));
const exampleSegment = computed(() => tracks.tracks[0]?.clips[2]);
const objectMarks = computed(() =>
  objectCenters.value.map((top, index) => ({
    id: `T0${index + 3}`,
    style: {
      top: `${top}px`,
      left: `${(exampleSegment.value?.startTime ?? 0) * scale.actualPixelsPerSecond - scrollLeft.value}px`,
    },
  })),
);
const trackTypes = {
  video: { max: 3 },
  audio: { max: 0 },
  subtitle: { max: 0 },
};
// 验证页面只调整库提供的配置，不修改发布包源码。
const clipConfigs: ClipTypeConfig = {
  video: {
    draggable: false,
    resizable: true,
    height: 44,
    top: 10,
    backgroundColor: "var(--td-clip-bg)",
    borderColor: "var(--td-clip-border)",
    selected: {
      backgroundColor: "var(--td-clip-bg)",
      borderColor: "var(--td-primary)",
      boxShadow: "inset 0 0 0 1px var(--td-primary)",
    },
    hover: { borderColor: "var(--td-primary)" },
  },
};
// 公开主题 API 接受 CSS 变量；切换根变量即可更新库内部及自定义内容。
const timelineTheme: ThemeConfig = {
  primaryColor: "var(--td-primary)",
  primaryHue: 215,
  primarySaturation: 100,
  primaryLightness: 50,
  bgDark: "var(--td-bg)",
  bgMedium: "var(--td-surface)",
  bgLight: "var(--td-track-bg)",
  bgElevated: "var(--td-surface)",
  textPrimary: "var(--td-text)",
  textSecondary: "var(--td-muted)",
  textMuted: "var(--td-muted)",
  borderColor: "var(--td-border)",
};
const disabledMenu = { enabled: false };

/** 只替换演示对象行，保留已调整的片段边界及当前播放位置。 */
function handleObjectsChange() {
  const actionTrack = tracks.tracks.find(
    (track: Track) => track.id === "actions",
  );
  if (!actionTrack) return;
  const segment = exampleSegment.value?.name ?? "A03";
  const objectTracks: Track[] = showObjects.value
    ? ["T03", "T04"].map((id, index) => ({
        id,
        type: "video",
        name: t("objectRow", { segment, id }),
        visible: true,
        locked: false,
        order: index + 1,
        clips: [],
      }))
    : [
        {
          id: "objects",
          type: "video",
          name: t("keyframes"),
          visible: true,
          locked: false,
          order: 1,
          clips: [],
        },
      ];
  tracks.setTracks([actionTrack, ...objectTracks]);
}

/** 测量表格真实边界，避免硬编码行高导致游标越过最后一行。 */
function measureTracks() {
  const ruler =
    timelineElement.value?.querySelector<HTMLElement>(".ruler__wrapper");
  rulerWidth.value = ruler?.clientWidth ?? 0;
  const table =
    timelineElement.value?.querySelector<HTMLElement>(".tracks__table");
  if (!table) return;
  const rect = table.getBoundingClientRect();
  trackHeight.value = rect.height;
  // 逐行复制真实边界与样式，不按平均行高模拟；包含原生底部滚动条。
  const container = timelineElement.value;
  if (container) {
    const origin = container.getBoundingClientRect().top;
    const cells = Array.from(
      container.querySelectorAll<HTMLElement>(
        ".tracks__track-area-cell, .tracks__scrollbar",
      ),
    );
    gutterRows.value = cells.map((cell, index) => {
      const bounds = cell.getBoundingClientRect();
      const style = getComputedStyle(cell);
      const background = getComputedStyle(
        cell.querySelector(".track-area") ?? cell,
      ).backgroundColor;
      return {
        id: String(index),
        style: {
          top: `${bounds.top - origin}px`,
          height: `${bounds.height}px`,
          backgroundColor: background,
          borderTop: style.borderTop,
          borderBottom: style.borderBottom,
        },
      };
    });
  }
  objectCenters.value = showObjects.value
    ? Array.from(table.querySelectorAll<HTMLElement>(".tracks__track"))
        .slice(1)
        .map((row) => {
          const bounds = row.getBoundingClientRect();
          return bounds.top - rect.top + bounds.height / 2;
        })
    : [];
}

// 监听轨道集合替换与容器尺寸，视图切换不需要重建播放器。
// 发布包只在挂载时读取 pixelsPerSecond prop，动态变化需同步其公开 store。
watch(basePixelsPerSecond, (pixelsPerSecond) => {
  scale.pixelsPerSecond = pixelsPerSecond;
});
watch(
  () => tracks.tracks.length,
  async () => {
    await nextTick();
    measureTracks();
  },
);
onMounted(() => {
  // 避免库的 localStorage 缩放记录覆盖首次铺满展示。
  scale.setScale(1);
  measureTracks();
  trackObserver = new ResizeObserver(measureTracks);
  if (timelineElement.value) trackObserver.observe(timelineElement.value);
});

// 仅作用于独立 demo 文档；无需重建时间轴，保留拖拽结果与当前位置。
watch(
  themeMode,
  (mode) => {
    document.documentElement.dataset.timelineTheme = mode;
    // 根主题变量生效后重新采集原生底色和边框，保持右侧区域同步。
    void nextTick(measureTracks);
  },
  { immediate: true },
);

/** 释放本页拥有的抽帧 URL，避免反复选择素材累积内存。 */
function releaseThumbnails(urls: string[]) {
  urls.forEach((url) => URL.revokeObjectURL(url));
}

/** 用真实视频创建四个连续片段，trim 映射到各自的原素材区间。 */
function handleReset() {
  const clips: MediaClip[] = Array.from({ length: 4 }, (_, index) => ({
    id: `A${String(index + 1).padStart(2, "0")}`,
    type: "video",
    trackId: "actions",
    name: `A${String(index + 1).padStart(2, "0")}`,
    startTime: (duration.value * index) / 4,
    endTime: (duration.value * (index + 1)) / 4,
    selected: false,
    sourceUrl: source.value,
    originalDuration: duration.value,
    trimStart: (duration.value * index) / 4,
    trimEnd: (duration.value * (index + 1)) / 4,
    playbackRate: 1,
    thumbnails: thumbnails.value,
  }));
  editor.value?.importData({
    tracks: [
      {
        id: "actions",
        type: "video",
        name: t("track"),
        visible: true,
        locked: false,
        order: 0,
        clips,
      },
      {
        id: "objects",
        type: "video",
        name: t("keyframes"),
        visible: true,
        // locked: true,
        order: 1,
        clips: [],
      },
    ],
    currentTime: 0,
  });
  playback.setDuration(duration.value);
  handleObjectsChange();
}

/** metadata 到达后调用库自带抽帧函数；失败为空结果时明确显示失败。 */
async function handleMetadata() {
  const request = ++generation;
  duration.value = video.value?.duration ?? 0;
  // 不导入无效时长，避免直播/损坏文件生成无限范围片段。
  if (!Number.isFinite(duration.value) || duration.value <= 0) {
    status.value = "mediaError";
    return;
  }
  status.value = "extracting";
  const result = await extractVideoThumbnails(source.value, {
    count: 30,
    width: 180,
  });
  // 后选的视频优先；丢弃异步返回的旧素材抽帧结果。
  if (request !== generation) {
    releaseThumbnails(result.thumbnails);
    return;
  }
  thumbnails.value = result.thumbnails;
  status.value = result.thumbnails.length ? "ready" : "failed";
  // 空结果不导入视频片段，防止库再次自动抽帧掩盖失败状态。
  if (result.thumbnails.length) handleReset();
}

/** 播放期间以 video 为唯一时钟，库自己的播放循环保持暂停。 */
function handleVideoPlay() {
  cancelAnimationFrame(animation);
  playback.pause();
  const update = () => {
    const player = video.value;
    if (!player || player.paused) return;
    playback.seekTo(player.currentTime);
    animation = requestAnimationFrame(update);
  };
  update();
}

/** 暂停或原生 seek 完成后对齐游标，便于继续逐帧定位。 */
function handleVideoPosition() {
  if (video.value) playback.seekTo(video.value.currentTime);
}

/** 禁止整段拖动但保留选择；边界手柄与游标继续走库原生交互。 */
function handleTimelinePointer(event: MouseEvent) {
  video.value?.pause();
  const target = event.target;
  if (!(target instanceof Element) || target.closest(".clip__handle")) return;
  const clipElement = target.closest(".clip");
  const row = clipElement?.closest<HTMLElement>("[data-track-id]");
  if (!clipElement || !row) return;
  // 0.1.7 未实现 draggable 判断，捕获事件避免库启动整段拖拽。
  event.stopPropagation();
  if (event.button !== 0) return;
  const track = tracks.tracks.find(
    (item: Track) => item.id === row.dataset.trackId,
  );
  const index = Array.from(row.querySelectorAll(".clip")).indexOf(clipElement);
  const clip = track?.clips[index];
  if (clip) tracks.selectClip(clip.id);
}

/** 外部前后帧按钮验证组件是否接受受控播放位置。 */
function stepFrame(delta: number) {
  video.value?.pause();
  playback.seekTo(
    Math.max(
      0,
      Math.min(duration.value, (currentFrame.value + delta) / fps.value),
    ),
  );
}

/** 捕获原生 ruler 滚动，仅用于实验性的帧刻度标签覆盖。 */
function handleTimelineScroll(event: Event) {
  const target = event.target;
  if (
    target instanceof HTMLElement &&
    target.classList.contains("ruler__wrapper")
  ) {
    scrollLeft.value = target.scrollLeft;
  }
}

/** 本地文件不上传服务器，更换素材时使旧抽帧请求失效。 */
function handleFile(event: Event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.files?.[0]) return;
  generation++;
  video.value?.pause();
  releaseThumbnails(thumbnails.value);
  thumbnails.value = [];
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = URL.createObjectURL(input.files[0]);
  source.value = fileUrl;
  status.value = "loading";
  editor.value?.importData({ tracks: [], currentTime: 0 });
  playback.setDuration(0);
  input.value = "";
}

/** 暂停态的库游标变化反向驱动 video；播放态交给视频时钟。 */
watch(
  () => playback.currentTime,
  (time) => {
    const player = video.value;
    if (
      player?.paused &&
      player.readyState >= 1 &&
      Math.abs(player.currentTime - time) > 0.001
    ) {
      player.currentTime = Math.min(player.duration, time);
    }
  },
);

/** 离开独立 demo 时停止计时并释放本地资源。 */
onBeforeUnmount(() => {
  trackObserver?.disconnect();
  generation++;
  cancelAnimationFrame(animation);
  playback.pause();
  releaseThumbnails(thumbnails.value);
  if (fileUrl) URL.revokeObjectURL(fileUrl);
});
</script>

<template>
  <main class="timeline-demo p-24">
    <header class="flex-between flex-wrap gap-16">
      <div>
        <h1>{{ t("title") }}</h1>
        <p>{{ t("subtitle") }}</p>
      </div>
      <div class="flex items-center gap-12">
        <label
          >{{ t("theme") }}
          <select v-model="themeMode">
            <option value="light">{{ t("light") }}</option>
            <option value="dark">{{ t("dark") }}</option>
          </select></label
        >
        <label
          ><input
            v-model="showObjects"
            type="checkbox"
            @change="handleObjectsChange"
          />
          {{ t("showObjects") }}</label
        >
        <label class="td-upload"
          >{{ t("upload")
          }}<input type="file" accept="video/mp4" @change="handleFile"
        /></label>
      </div>
    </header>
    <section class="td-preview flex gap-24 mt-24">
      <video
        ref="video"
        :src="source"
        controls
        muted
        playsinline
        preload="auto"
        @loadedmetadata="handleMetadata"
        @play="handleVideoPlay"
        @pause="handleVideoPosition"
        @seeked="handleVideoPosition"
        @error="status = 'mediaError'"
      />
      <aside class="flex-column gap-12">
        <strong>{{ t("current") }}: {{ currentDisplay }}</strong>
        <span
          >{{ t("thumbnails") }}: {{ thumbnails.length }} ·
          {{ statusText }}</span
        >
        <label
          >{{ t("fps") }}
          <select v-model="fps">
            <option :value="24">24</option>
            <option :value="25">25</option>
            <option :value="30">30</option>
            <option :value="60">60</option>
          </select></label
        >
        <p>{{ t("native") }}</p>
        <p>{{ t("ruler") }}</p>
      </aside>
    </section>
    <section class="td-panel mt-24">
      <div class="td-toolbar flex-between flex-wrap gap-16 p-16">
        <div class="flex gap-8">
          <button :aria-pressed="!frameMode" @click="mode = 'seconds'">
            {{ t("seconds") }}
          </button>
          <button :aria-pressed="frameMode" @click="mode = 'frames'">
            {{ t("frames") }}
          </button>
        </div>
        <div class="flex items-center flex-wrap gap-8">
          <button @click="stepFrame(-1)">{{ t("previous") }}</button
          ><button @click="stepFrame(1)">{{ t("next") }}</button>
          <button @click="scale.zoomOut()">− {{ t("zoomOut") }}</button
          ><span>{{ zoomDisplay }}</span
          ><button @click="scale.zoomIn()">+ {{ t("zoomIn") }}</button>
          <button :disabled="!thumbnails.length" @click="handleReset">
            {{ t("reset") }}
          </button>
        </div>
      </div>
      <div
        ref="timelineElement"
        class="td-editor"
        :class="rootClass"
        :style="timelineStyle"
        @mousedown.capture="handleTimelinePointer"
        @scroll.capture="handleTimelineScroll"
      >
        <VideoTrack
          ref="editor"
          :show-tools-bar="false"
          :fps="fps"
          :pixels-per-second="basePixelsPerSecond"
          :track-control-width="160"
          :track-types="trackTypes"
          :clip-configs="clipConfigs"
          :theme="timelineTheme"
          :track-context-menu="disabledMenu"
          :clip-context-menu="disabledMenu"
          :max-duration="duration"
          locale="zh-CN"
        >
          <template #tracks-after>
            <div class="td-object-overlay" aria-hidden="true">
              <span
                v-for="mark in objectMarks"
                :key="mark.id"
                class="td-keyframe"
                :style="mark.style"
              />
              <span v-if="!showObjects" class="td-empty-objects">{{
                t("emptyObjects")
              }}</span>
            </div>
          </template>
          <template #[contentSlot]="{ clip }"
            ><div class="td-action">{{ clip.name }}</div></template
          >
          <template #ruler-after>
            <div class="td-frame-ruler" aria-hidden="true">
              <div class="td-marks" :style="rulerStyle">
                <span
                  v-for="mark in marks"
                  :key="mark.label"
                  :class="mark.className"
                  :style="mark.style"
                  >{{ mark.label }}</span
                >
              </div>
            </div>
          </template>
        </VideoTrack>
        <div
          v-for="row in gutterRows"
          :key="row.id"
          class="td-native-gutter"
          :style="row.style"
          aria-hidden="true"
        />
      </div>
    </section>
    <p>{{ t("hint") }}</p>
    <p>{{ t("fpsHint") }}</p>
    <details class="mt-16" open>
      <summary>{{ t("data") }}</summary>
      <pre>{{ clipData }}</pre>
    </details>
  </main>
</template>

<style>
/* Demo 自带主题，不向主应用注入全局令牌。 */
:root {
  color-scheme: light;
  --td-bg: #f5f7fa;
  --td-surface: #ffffff;
  --td-track-bg: #fafafa;
  --td-border: #e6e9ee;
  --td-text: #262626;
  --td-muted: #8c8c8c;
  --td-primary: #1677ff;
  --td-clip-bg: #e6f4ff;
  --td-clip-border: #91caff;
  --td-keyframe: #52c41a;
}
:root[data-timeline-theme="dark"] {
  color-scheme: dark;
  --td-bg: #121720;
  --td-surface: #1c2430;
  --td-border: #384759;
  --td-text: #edf2f9;
  --td-muted: #a7b7cb;
  --td-primary: #75b2ff;
  --td-track-bg: #19212e;
  --td-clip-bg: #183454;
  --td-clip-border: #3f638f;
  --td-keyframe: #73d13d;
}
body {
  margin: 0;
  background: var(--td-bg);
  color: var(--td-text);
  font-family: system-ui, sans-serif;
}
</style>
<style scoped>
.timeline-demo {
  width: 100%;
  max-width: 1600px;
  min-width: 0;
  box-sizing: border-box;
  margin: auto;
}
.timeline-demo h1 {
  margin: 0;
  font-size: 1.5rem;
}
.timeline-demo p {
  color: var(--td-muted);
  line-height: 1.6;
  margin: 8px 0;
}
.timeline-demo button,
.timeline-demo select,
.td-upload {
  background: var(--td-surface);
  color: var(--td-text);
  border: 1px solid var(--td-border);
  border-radius: 6px;
  padding: 8px 12px;
  cursor: pointer;
}
.timeline-demo button[aria-pressed="true"] {
  border-color: var(--td-primary);
  color: var(--td-primary);
}
.timeline-demo button:disabled {
  opacity: 0.5;
  cursor: default;
}
.td-upload input {
  display: none;
}
.td-preview video {
  width: 440px;
  height: 250px;
  background: var(--td-surface);
  border-radius: 8px;
  object-fit: contain;
}
.td-preview aside {
  max-width: 640px;
}
.td-panel {
  padding: 0 16px 12px;
  box-sizing: border-box;
  background: var(--td-surface);
  border: 1px solid var(--td-border);
  border-radius: 10px;
  overflow: hidden;
}
.td-toolbar {
  background: var(--td-surface);
}
.td-editor {
  position: relative;
  min-width: 0;
  width: 100%;
  padding-right: 40px;
  box-sizing: border-box;
}
/* 按原生轨道和滚动条的实际样式延伸，避免渐变模拟产生接缝。 */
.td-native-gutter {
  position: absolute;
  right: 0;
  width: 40px;
  box-sizing: border-box;
  pointer-events: none;
}
/* 发布包未透传 track-control 插槽，保留原名称，仅移除默认控制按钮。 */
.td-editor :deep(.track-control__actions) {
  display: none;
}
/* 片段本体可选择，整段移动已禁用；边界手柄保留库原本的调整光标。 */
.td-editor :deep(.clip) {
  cursor: pointer;
  box-sizing: border-box;
}
/* 固定刻度与滚动条的边框盒高度，保证游标起点和容器高度使用同一坐标。 */
.td-editor :deep(.ruler) {
  height: 36px;
  box-sizing: border-box;
}
.td-editor :deep(.tracks__scrollbar) {
  height: 12px;
  box-sizing: border-box;
}
/* 库内部最少生成 60 秒；同时约束三处内容宽度，移除超出视频的滚动范围。 */
.td-editor :deep(.ruler__content),
.td-editor :deep(.track-area__content),
.td-editor :deep(.tracks__scrollbar-content) {
  width: var(--td-content-width) !important;
  overflow: hidden;
}
/* 轨道只限制内容宽度，不裁切边界手柄；边框已计入片段像素宽度。 */
.td-editor :deep(.track-area__content) {
  overflow: visible;
}
.td-editor :deep(.track-control) {
  width: 160px;
  height: 64px;
  min-height: 64px;
  box-sizing: border-box;
}
.td-editor :deep(.track-control__name) {
  min-width: 0;
}
.td-editor :deep(.track-control__name-text) {
  overflow: hidden;
  text-overflow: ellipsis;
}
.td-editor :deep([data-track-id="actions"] .track-control__name-text)::after {
  content: var(--td-action-count);
  color: var(--td-muted);
  margin-left: 8px;
}
/* 使用真实轨道区域高度，不让库默认的整容器游标贯穿底部空白。 */
.td-editor :deep(.ruler__cursor-handle) {
  top: 36px;
  width: 2px;
  height: var(--td-track-height);
  border: none;
  transform: translateX(-50%);
}
.td-editor :deep(.ruler__cursor-handle:hover),
.td-editor :deep(.ruler__cursor-handle--dragging) {
  transform: translateX(-50%);
  filter: none;
}
.td-editor :deep(.ruler__cursor-line) {
  top: 0;
  height: 100% !important; /* 覆盖库计算并内联写入的整容器线长。 */
}
.td-object-overlay {
  position: absolute;
  top: 0;
  left: 160px;
  right: 0;
  height: var(--td-track-height);
  overflow: hidden;
  pointer-events: none;
}
.td-keyframe {
  position: absolute;
  width: 12px;
  height: 12px;
  background: var(--td-keyframe);
  transform: translate(-50%, -50%) rotate(45deg);
}
.td-empty-objects {
  position: absolute;
  top: 64px;
  left: 12px;
  line-height: 64px;
  color: var(--td-muted);
}
/* theme API 未覆盖的衍生色统一映射到 demo 令牌，避免亮色主题残留暗色背景。 */
.td-editor :deep(.video-track) {
  min-width: 0;
  max-width: 100%;
  --color-bg-lighter: var(--td-track-bg);
  --color-bg-hover: var(--td-clip-bg);
  --color-text-tertiary: var(--td-muted);
  --color-border-light: var(--td-border);
}
.td-action {
  width: 100%;
  height: 100%;
  padding: 12px;
  box-sizing: border-box;
  background: var(--td-clip-bg);
  color: var(--td-primary);
}
.td-frame-ruler {
  position: absolute;
  top: 0;
  left: 160px;
  right: 40px;
  height: 36px;
  overflow: visible;
  clip-path: inset(0 -40px 0 -16px);
  pointer-events: none;
  z-index: 3;
}
.td-marks {
  position: relative;
  height: 100%;
  width: var(--td-content-width);
  overflow: visible;
}
.td-marks span {
  position: absolute;
  top: 0;
  height: 36px;
  line-height: 20px;
  transform: translateX(-50%);
  color: var(--td-muted);
  font-size: 0.75rem;
  white-space: nowrap;
}
/* 刻度高度保持 12px；末端文字避让不改变实际时间位置。 */
.td-marks span::after {
  content: "";
  position: absolute;
  bottom: 0;
  left: calc(50% + var(--td-tick-offset));
  height: 12px;
  width: 1px;
  background: var(--td-border);
}
/* 库默认刻度与五等分规则不同，统一替换展示，保留其点击及拖动能力。 */
.td-editor :deep(.ruler__mark) {
  display: none;
}
/* 发布包没有刻度 formatter；两种模式均替换标签，保留原生点击及游标。 */
.td-editor :deep(.ruler__mark-label) {
  visibility: hidden;
}
.timeline-demo pre {
  overflow: auto;
  max-height: 220px;
  background: var(--td-surface);
  padding: 16px;
  border-radius: 8px;
}
@media (max-width: 800px) {
  .td-preview {
    flex-direction: column;
  }
  .td-preview video {
    width: 100%;
  }
}
</style>
