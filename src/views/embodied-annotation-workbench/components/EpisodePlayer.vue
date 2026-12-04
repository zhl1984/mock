<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { message } from "ant-design-vue";
import {
  ControlOutlined,
  ClockCircleOutlined,
  EditOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  FullscreenOutlined,
  FullscreenExitOutlined,
  PauseOutlined,
  PlayCircleFilled,
  StepBackwardOutlined,
  StepForwardOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons-vue";
import type {
  ActionSegment,
  BoundingBox,
  EmbodiedCameraView,
  TargetObject,
} from "@/api/embodied-annotation-workbench/types";
import { formatTime } from "@/api/embodied-annotation-workbench/validation";
import {
  frameIndex,
  lastFrameIndex,
  stepFrameTime,
} from "@/views/embodied-annotation-workbench/time-utils";

const props = defineProps<{
  episodeId: string;
  videoUrl?: string;
  cameras?: EmbodiedCameraView[];
  activeCameraId?: string;
  openVocabulary?: boolean;
  durationMs: number;
  fps: number;
  currentMs: number;
  action?: ActionSegment;
  targets: TargetObject[];
  targetColors?: Record<string, string>;
  activeTargetId?: string;
  drawing: boolean;
  locked: boolean;
}>();
const emit = defineEmits<{
  seek: [ms: number];
  target: [id: string];
  addObject: [];
  draw: [box: BoundingBox];
  cancelDraw: [];
  boundary: [patch: Partial<ActionSegment>];
  cameraChange: [cameraId: string];
}>();
const { t } = useI18n();
const key = "embodiedWorkbench.nextUi.player.";
const selectedCameraId = ref<string>("");
const railCollapsed = ref(false);
const subviewVideos = ref<Record<string, HTMLVideoElement | null>>({});

function resolveMediaUrl(url?: string): string {
  const target =
    url ?? "media/embodied-annotation/ego-retail-item-grasping.mp4";
  return target.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(target)
    ? target
    : `${import.meta.env.BASE_URL}${target}`;
}

const hasMultiview = computed(() => (props.cameras?.length ?? 0) > 1);
const showCameraRail = computed(
  () => (hasMultiview.value || !!props.openVocabulary) && !railCollapsed.value,
);
const activeCamera = computed(
  () =>
    props.cameras?.find((item) => item.id === selectedCameraId.value) ??
    props.cameras?.[0],
);
const source = computed(() =>
  resolveMediaUrl(activeCamera.value?.url ?? props.videoUrl),
);
const mainVideoClass = computed(() => [
  "ep-video",
  {
    "ep-video--left": activeCamera.value?.viewportCrop === "left_wrist",
    "ep-video--right": activeCamera.value?.viewportCrop === "right_wrist",
  },
]);
const headingLabel = computed(() =>
  activeCamera.value ? activeCamera.value.label : t(`${key}heading`),
);
const subviews = computed(() =>
  (props.cameras ?? []).map((camera) => ({
    ...camera,
    resolvedUrl: resolveMediaUrl(camera.url),
    active: camera.id === (activeCamera.value?.id ?? ""),
    cropClass: [
      "ep-subview-video",
      {
        "ep-video--left": camera.viewportCrop === "left_wrist",
        "ep-video--right": camera.viewportCrop === "right_wrist",
      },
    ],
  })),
);
const auxiliaryViews = computed(() => {
  const activeId = activeCamera.value?.id;
  return subviews.value.filter((item) => item.id !== activeId);
});
const emptySlots = computed(() => [
  { id: "slot-left", label: t(`${key}emptySideSlotLeft`) },
  { id: "slot-right", label: t(`${key}emptySideSlotRight`) },
]);

/** 展开或收起右侧腕部/辅助相机走廊，单视角样本也可保留多视角结构提示。 */
function handleToggleRail(): void {
  railCollapsed.value = !railCollapsed.value;
}

/** 记录辅视角播放器引用，随主视口同步进度与启停。 */
function setSubviewVideo(id: string, element: unknown): void {
  subviewVideos.value[id] =
    element instanceof HTMLVideoElement ? element : null;
}

/** 将主画面的当前秒数与倍速同步给所有辅视角缩略流。 */
function syncSubviewsTime(ms: number): void {
  const seconds = ms / 1000;
  for (const element of Object.values(subviewVideos.value)) {
    if (!element || element.readyState < 1) continue;
    element.playbackRate = speed.value;
    if (Math.abs(element.currentTime - seconds) > 0.04) {
      element.currentTime = seconds;
    }
  }
}

/** 切换主画布视角，保留当前帧时间和播放状态不中断标注上下文。 */
function handleCameraSelect(cameraId: string): void {
  selectedCameraId.value = cameraId;
  emit("cameraChange", cameraId);
}
const visual = ref<HTMLElement | null>(null);
const video = ref<HTMLVideoElement | null>(null);
const playing = ref(false);
const speed = ref(1);
const loop = ref(false);
const showObjects = ref(true);
const showProgress = ref(false);
const fullscreen = ref(false);
const mediaFailed = ref(false);
const resolution = ref({ width: 0, height: 0 });
const imageRect = ref({ left: 0, top: 0, width: 0, height: 0 });
const draft = ref<BoundingBox | null>(null);
let origin: { x: number; y: number } | null = null;
let observer: ResizeObserver | undefined;
let timer: number | undefined;
let lastPlaybackMs: number | undefined;
// 异步 play 完成时可能已经取消或切换样本，令牌防止过期结果重启播放。
let playbackRequest = 0;
const speeds = computed(() =>
  [0.5, 1, 1.5, 2].map((value) => ({
    value,
    label: t(`${key}speedOption`, { value }),
  })),
);
const playLabel = computed(() =>
  t(`${key}${playing.value ? "pause" : "play"}`),
);
const drawType = computed(() => (props.drawing ? "primary" : "text"));
const layerClass = computed(() => [
  "ep-layer",
  { "ep-layer--drawing": props.drawing && !props.locked },
]);
const imageStyle = computed(() => ({
  left: `${imageRect.value.left}px`,
  top: `${imageRect.value.top}px`,
  width: `${imageRect.value.width}px`,
  height: `${imageRect.value.height}px`,
}));
const draftStyle = computed(() => (draft.value ? boxStyle(draft.value) : {}));
// 相机信息与播放读数共用末帧索引，避免总数和从0编号的末帧混用。
const lastFrame = computed(() => lastFrameIndex(props.durationMs, props.fps));
const frameCaption = computed(() =>
  t(`${key}frames`, {
    current: frameIndex(props.currentMs, props.durationMs, props.fps),
    last: lastFrame.value,
  }),
);
const resolutionCaption = computed(() =>
  resolution.value.width
    ? t(`${key}resolution`, {
        ...resolution.value,
        last: lastFrame.value,
      })
    : "",
);
const fullscreenLabel = computed(() =>
  t(`${key}${fullscreen.value ? "exitFullscreen" : "fullscreen"}`),
);
const annotationIcon = computed(() =>
  showObjects.value ? EyeOutlined : EyeInvisibleOutlined,
);
const fullscreenIcon = computed(() =>
  fullscreen.value ? FullscreenExitOutlined : FullscreenOutlined,
);

/** 播放进度条显隐仅改变播放器界面，当前播放位置保持。 */
function handleToggleProgress(): void {
  showProgress.value = !showProgress.value;
}
/** 对象显隐只控制叠加层，不修改身份、关键帧或已存答案。 */
function handleToggleObjects(): void {
  showObjects.value = !showObjects.value;
}
/** 与浏览器原生退出全屏同步按钮状态，并重新测量绘框坐标。 */
function handleFullscreenChange(): void {
  fullscreen.value = document.fullscreenElement === visual.value;
  measureImage();
}
/** 全屏限定当前视频窗口，失败给出提示且不改变标注草稿。 */
async function handleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement === visual.value)
      await document.exitFullscreen();
    else if (visual.value?.requestFullscreen)
      await visual.value.requestFullscreen();
    else message.error(t(`${key}fullscreenFailed`));
  } catch {
    message.error(t(`${key}fullscreenFailed`));
  }
}
// 每个对象仅取当前帧的最后一个显式记录，且按当前主画布视角隔离渲染 2D 框。
const boxes = computed(() => {
  const current = frameIndex(props.currentMs, props.durationMs, props.fps);
  const activeCamId = activeCamera.value?.id;
  const defaultCamId = props.cameras?.[0]?.id;
  return props.targets.flatMap((target) => {
    if (activeCamId) {
      const targetCamId = target.cameraId || defaultCamId;
      if (targetCamId !== activeCamId) return [];
    }
    const frame = target.keyframes
      .slice()
      .reverse()
      .find(
        (item) =>
          frameIndex(item.timeMs, props.durationMs, props.fps) === current,
      );
    if (!frame?.visible) return [];
    return [
      {
        id: target.id,
        label: t(`${key}target`, {
          name: target.name,
          id: target.trackId || target.id,
        }),
        className: [
          "ep-target",
          { "ep-target--active": target.id === props.activeTargetId },
        ],
        style: {
          ...boxStyle(frame.box),
          "--ep-object-color":
            props.targetColors?.[target.id] || "var(--dm-primary)",
        },
      },
    ];
  });
});

/**
 * 将 API 的百分比框映射为 CSS 百分比，不转换为容器像素。
 * 叠加层严格贴合原画面，因此黑边大小不会进入保存的数据。
 */
function boxStyle(box: BoundingBox) {
  return {
    left: `${box.x}%`,
    top: `${box.y}%`,
    width: `${box.width}%`,
    height: `${box.height}%`,
  };
}
/**
 * 根据原始分辨率和视口计算 contain 图像边界，返回值相对视频容器。
 * 元数据前没有可信宽高，不创建可绘制区域；ResizeObserver 负责后续重算。
 */
function measureImage() {
  const rect = visual.value?.getBoundingClientRect();
  const { width, height } = resolution.value;
  if (!rect || !width || !height) return;
  const scale = Math.min(rect.width / width, rect.height / height);
  imageRect.value = {
    left: (rect.width - width * scale) / 2,
    top: (rect.height - height * scale) / 2,
    width: width * scale,
    height: height * scale,
  };
}
/**
 * value 来自进度条或内部循环，保留小数毫秒以维持真实帧边界。
 * 元数据之前仅回传父级时间，避免浏览器对未初始化媒体执行 seek。
 * 标记这次内部定位，防止父级回传同一值时误判为外部暂停操作。
 */
function handleSeek(value: unknown) {
  if (typeof value !== "number") return;
  const ms = Math.max(0, Math.min(props.durationMs, value));
  if (video.value && video.value.readyState >= 1)
    video.value.currentTime = ms / 1000;
  syncSubviewsTime(ms);
  lastPlaybackMs = ms;
  emit("seek", ms);
}
/** 用户拖动进度条先暂停；循环内部仍通过 handleSeek 保持连续播放。 */
function handleScrub(value: unknown) {
  pausePlayback();
  handleSeek(value);
}
/**
 * 同时终止媒体播放、轮询器与未完成的 play 请求。
 * 令牌递增使样本切换或绘框开始前发起的异步播放结果失效。
 */
function pausePlayback() {
  playbackRequest += 1;
  playing.value = false;
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
  video.value?.pause();
  for (const element of Object.values(subviewVideos.value)) {
    element?.pause();
  }
}
/**
 * 进度只读取解码器 currentTime，缓冲或 seeking 期间不累加虚假帧。
 * 有效片段循环优先于样本终点；到达终点后停止轮询并保留最终时刻。
 * 父级接收精确毫秒，但不应将每次播放回传记录为草稿编辑。
 */
function syncClock() {
  if (!video.value || video.value.seeking || !playing.value) return;
  const ms = Math.min(props.durationMs, video.value.currentTime * 1000);
  // 循环只约束有效的已选片段，不为无效边界制造播放区间。
  if (
    loop.value &&
    props.action &&
    props.action.endMs > props.action.startMs &&
    ms >= props.action.endMs
  ) {
    handleSeek(props.action.startMs);
    return;
  }
  lastPlaybackMs = ms;
  emit("seek", ms);
  if (ms >= props.durationMs) pausePlayback();
}
/**
 * 媒体 play 事件和 Promise 共用入口，重复调用不会创建第二个计时器。
 * 绘框中必须暂停，保证框写入的帧号对应用户看到的静止画面。
 */
function handlePlaying() {
  if (props.drawing || mediaFailed.value) {
    pausePlayback();
    return;
  }
  playing.value = true;
  for (const element of Object.values(subviewVideos.value)) {
    if (!element) continue;
    element.playbackRate = speed.value;
    void element.play?.().catch(() => {});
  }
  if (timer === undefined)
    timer = window.setInterval(syncClock, 1000 / props.fps);
}
/**
 * 处理媒体自身发出的暂停事件，只回收 UI 状态和计时器。
 * 这里不再次调用 pause，避免浏览器事件与命令之间形成递归。
 */
function handlePaused() {
  playing.value = false;
  if (timer !== undefined) window.clearInterval(timer);
  timer = undefined;
}
/**
 * 从样本终点重播时回到开头；循环开启且越出片段时回到该片段起点。
 * 浏览器可能异步拒绝播放，只有当前请求可以更新错误或播放状态。
 * 过期 Promise 不允许重启已经取消的播放会话。
 */
async function handlePlay() {
  if (playing.value) {
    pausePlayback();
    return;
  }
  if (!video.value || props.drawing || mediaFailed.value) return;
  if (
    props.currentMs >= props.durationMs ||
    (loop.value &&
      props.action &&
      (props.currentMs < props.action.startMs ||
        props.currentMs >= props.action.endMs))
  )
    handleSeek(loop.value && props.action ? props.action.startMs : 0);
  const request = ++playbackRequest;
  try {
    await video.value.play();
    if (request === playbackRequest) handlePlaying();
  } catch {
    if (request === playbackRequest) handleMediaError();
  }
}
/**
 * 元数据就绪后恢复父级定位和当前倍速，不重新加载或修改标注。
 * 使用视频真实宽高测量绘图边界，避免假定所有素材都有固定比例。
 */
function handleMediaReady() {
  if (!video.value) return;
  mediaFailed.value = false;
  resolution.value = {
    width: video.value.videoWidth,
    height: video.value.videoHeight,
  };
  measureImage();
  video.value.currentTime = props.currentMs / 1000;
  video.value.playbackRate = speed.value;
}
/** 失败直接呈现于播放器，不伪装为正在播放或继续推进时间。 */
function handleMediaError() {
  mediaFailed.value = true;
  pausePlayback();
}
/**
 * 原视频可能短于标注窗口，自然 ended 也需清理播放状态。
 * 循环时重新发起有效播放请求，否则保留现有标注终点。
 */
function handleEnded() {
  pausePlayback();
  if (loop.value && props.action) {
    handleSeek(props.action.startMs);
    void handlePlay();
  } else handleSeek(props.durationMs);
}
/** 逐帧先暂停，从非整帧时间向指定方向找相邻真实帧。 */
function handleFrame(direction: number) {
  pausePlayback();
  handleSeek(
    stepFrameTime(props.currentMs, direction, props.durationMs, props.fps),
  );
}
/** 倍速选项来自控件的明确枚举，防止传入数组或标签值。 */
function handleSpeed(value: unknown) {
  if (
    typeof value !== "number" ||
    !speeds.value.some((item) => item.value === value)
  )
    return;
  speed.value = value;
  if (video.value) video.value.playbackRate = value;
  for (const element of Object.values(subviewVideos.value)) {
    if (element) element.playbackRate = value;
  }
}
/** 全屏时弹层必须留在视频窗口内，普通模式沿用页面弹层。 */
function getSpeedPopupContainer() {
  return fullscreen.value && visual.value ? visual.value : document.body;
}
/** 循环状态属于播放器，不修改动作数据或撤销历史。 */
function handleLoop() {
  loop.value = !loop.value;
}
/** 绘制前由父级选择模板标签；组件只发起添加请求。 */
function handleAddObject() {
  if (!props.locked) emit("addObject");
}
/** 清除未完成的框，并让父级退出绘框模式。 */
function handleCancelDraw() {
  origin = null;
  draft.value = null;
  emit("cancelDraw");
}
/** 点击已有对象只切换身份，不借用该对象其他时刻的框。 */
function handleTarget(id: string) {
  if (!props.drawing) emit("target", id);
}
/**
 * 将屏幕坐标转为相对真实视频图像的 0..100 百分比。
 * clamp=false 用于起笔，拒绝黑边；clamp=true 用于拖动，裁剪越界部分。
 * 没有媒体几何信息时返回 null，防止除零或保存无效坐标。
 */
function imagePoint(event: PointerEvent, clamp: boolean) {
  const rect = visual.value?.getBoundingClientRect();
  const image = imageRect.value;
  if (!rect || !image.width || !image.height) return null;
  const x = ((event.clientX - rect.left - image.left) / image.width) * 100;
  const y = ((event.clientY - rect.top - image.top) / image.height) * 100;
  if (!clamp && (x < 0 || x > 100 || y < 0 || y > 100)) return null;
  return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
}
/**
 * 仅接受未锁定绘框模式下的主指针，选择模式仍由对象按钮处理。
 * 起笔后捕获指针，用户移出画面再松手也能结束完整手势。
 */
function handleDrawStart(event: PointerEvent) {
  if (
    !props.drawing ||
    props.locked ||
    event.button !== 0 ||
    !video.value ||
    video.value.readyState < 1
  )
    return;
  measureImage();
  origin = imagePoint(event, false);
  if (!origin) return;
  event.preventDefault();
  pausePlayback();
  if (event.currentTarget instanceof HTMLElement)
    event.currentTarget.setPointerCapture?.(event.pointerId);
  draft.value = null;
}
/**
 * 起点和当前点取最小坐标，支持从任意角落反向拖动。
 * 预览只保留在组件内，避免每次 pointermove 形成一条撤销历史。
 */
function handleDrawMove(event: PointerEvent) {
  if (!origin || props.locked) return;
  const point = imagePoint(event, true);
  if (!point) return;
  draft.value = {
    x: Math.min(origin.x, point.x),
    y: Math.min(origin.y, point.y),
    width: Math.abs(point.x - origin.x),
    height: Math.abs(point.y - origin.y),
  };
}
/**
 * pointerup 的坐标也是最终边界，不能依赖最后一次 pointermove 已送达。
 * 三像素以下的宽或高视为误触，避免创建肉眼不可编辑的框。
 * 一次有效手势只发送一个 BoundingBox，由父级分配对象和帧信息。
 */
function handleDrawEnd(event: PointerEvent) {
  if (!origin) return;
  handleDrawMove(event);
  // 预览ref内是响应式对象，对外仅发送普通坐标，避免草稿克隆/文件保存失败。
  const box = draft.value ? { ...draft.value } : null;
  if (
    !props.locked &&
    props.drawing &&
    box &&
    (box.width * imageRect.value.width) / 100 >= 3 &&
    (box.height * imageRect.value.height) / 100 >= 3
  )
    emit("draw", box);
  resetDraft();
}
/** 系统取消、样本切换与绘框模式变化都不能遗留半个矩形。 */
function resetDraft() {
  origin = null;
  draft.value = null;
}
/** 编辑和逐帧快捷键由父级处理；这里只接管播放、循环及绘框取消。 */
function handleKeyboard(event: KeyboardEvent) {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey)
    return;
  // 绘框工具按钮仍可能持有焦点，Esc 必须在过滤交互控件前处理。
  if (event.key === "Escape" && props.drawing) {
    event.preventDefault();
    event.stopImmediatePropagation();
    handleCancelDraw();
    return;
  }
  if (
    event.target instanceof Element &&
    event.target.closest(
      "input, textarea, select, button, [contenteditable='true'], [role='combobox']",
    )
  )
    return;
  if (event.code === "Space") {
    event.preventDefault();
    void handlePlay();
  }
  if (event.key.toLowerCase() === "l") {
    event.preventDefault();
    handleLoop();
  }
}
// 检查器通过组件引用控制循环，避免额外监听自定义全局事件。
defineExpose({ loop: handleLoop });
// 自身回传只刷新时间读数，不重新 seek 以免浏览器不断进入缓冲。
// 外部时间轴或父级快捷键定位则暂停视频，确保选中的帧不会立刻被覆盖。
watch(
  () => props.currentMs,
  (ms) => {
    if (video.value && video.value.readyState >= 1 && ms !== lastPlaybackMs) {
      pausePlayback();
      resetDraft();
      video.value.currentTime = ms / 1000;
      syncSubviewsTime(ms);
    }
  },
);
watch(
  () => [props.episodeId, props.cameras, props.activeCameraId] as const,
  ([, cameras, controlledId]) => {
    if (controlledId && cameras?.some((item) => item.id === controlledId)) {
      selectedCameraId.value = controlledId;
      return;
    }
    if (!cameras?.some((item) => item.id === selectedCameraId.value)) {
      selectedCameraId.value = cameras?.[0]?.id ?? "";
    }
  },
  { immediate: true },
);
// 进入绘框时固定视频时刻；锁定变化取消当前手势而不影响浏览。
watch(
  () => [props.drawing, props.locked],
  () => {
    resetDraft();
    if (props.drawing) pausePlayback();
  },
);
// 换源后不能使用上一份视频的尺寸画框，等待新素材元数据到达。
watch(source, () => {
  resolution.value = { width: 0, height: 0 };
  imageRect.value = { left: 0, top: 0, width: 0, height: 0 };
  mediaFailed.value = false;
});
// 相同素材可用于不同样本，但播放会话与未完成手势不可跨样本复用。
watch(
  () => [props.episodeId, source.value],
  () => {
    pausePlayback();
    lastPlaybackMs = undefined;
    resetDraft();
  },
);
onMounted(() => {
  window.addEventListener("keydown", handleKeyboard);
  window.addEventListener("resize", measureImage);
  document.addEventListener("fullscreenchange", handleFullscreenChange);
  if (typeof ResizeObserver !== "undefined" && visual.value) {
    observer = new ResizeObserver(measureImage);
    observer.observe(visual.value);
  }
});
onBeforeUnmount(() => {
  pausePlayback();
  observer?.disconnect();
  window.removeEventListener("keydown", handleKeyboard);
  window.removeEventListener("resize", measureImage);
  document.removeEventListener("fullscreenchange", handleFullscreenChange);
});
</script>

<template>
  <section class="episode-player flex-column">
    <div
      :class="[
        'ep-stage',
        {
          'ep-stage--multiview': showCameraRail,
          'ep-stage--fill': hasMultiview || openVocabulary,
        },
      ]"
    >
      <div ref="visual" class="ep-visual">
        <div class="ep-heading items-center gap-12 font-xs">
          <strong class="font-base">{{ headingLabel }}</strong>
          <a-tag
            v-if="hasMultiview || openVocabulary"
            color="processing"
            class="m-0 font-xs"
          >
            {{ t(`${key}mainViewTag`) }}
          </a-tag>
          <span>{{ resolutionCaption }}</span>
        </div>
        <div class="ep-quick-actions items-center gap-8 font-lg">
          <a-tooltip
            v-if="hasMultiview || openVocabulary"
            :title="t(`${key}toggleSideViews`)"
          >
            <a-button
              type="text"
              :aria-label="t(`${key}toggleSideViews`)"
              :aria-pressed="showCameraRail"
              @click="handleToggleRail"
            >
              <template #icon><VideoCameraOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}annotations`)">
            <a-button
              type="text"
              :aria-label="t(`${key}annotations`)"
              :aria-pressed="showObjects"
              @click="handleToggleObjects"
            >
              <template #icon><component :is="annotationIcon" /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip
            :title="t(`${key}${action ? 'draw' : 'drawRequiresAction'}`)"
          >
            <a-button
              :type="drawType"
              :disabled="locked || !action || mediaFailed"
              :aria-label="t(`${key}draw`)"
              :aria-pressed="drawing"
              @click="handleAddObject"
            >
              <template #icon><EditOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>
        <video
          ref="video"
          :src="source"
          :aria-label="t(`${key}video`)"
          :class="mainVideoClass"
          preload="auto"
          muted
          playsinline
          @loadedmetadata="handleMediaReady"
          @resize="measureImage"
          @play="handlePlaying"
          @pause="handlePaused"
          @ended="handleEnded"
          @error="handleMediaError"
          @timeupdate="syncClock"
        />
        <div
          :class="layerClass"
          :style="imageStyle"
          :aria-label="t(`${key}canvas`)"
          @pointerdown="handleDrawStart"
          @pointermove="handleDrawMove"
          @pointerup="handleDrawEnd"
          @pointercancel="resetDraft"
        >
          <template v-if="showObjects"
            ><button
              v-for="box in boxes"
              :key="box.id"
              type="button"
              :class="box.className"
              :style="box.style"
              :aria-label="box.label"
              @click="handleTarget(box.id)"
            >
              <span class="font-xs">{{ box.label }}</span>
            </button></template
          >
          <div v-if="draft" class="ep-draft" :style="draftStyle" />
        </div>
        <div
          v-if="drawing && !locked"
          class="ep-instruction items-center gap-8 pd-8 font-xs"
        >
          <span>{{ t(`${key}drawing`) }}</span
          ><a-button
            size="small"
            :aria-label="t(`${key}cancel`)"
            @click="handleCancelDraw"
            >{{ t(`${key}cancel`) }}</a-button
          >
        </div>
        <div v-if="mediaFailed" class="ep-error pd-16" role="alert">
          {{ t(`${key}mediaFailed`) }}
        </div>
        <div class="ep-controls pd-x-12 pd-y-8 font-lg">
          <a-slider
            v-if="showProgress"
            class="ep-progress"
            :min="0"
            :max="durationMs"
            :step="0.001"
            :value="currentMs"
            :tooltip-open="false"
            :aria-label="t(`${key}position`)"
            @change="handleScrub"
          />
          <div class="ep-control-row">
            <span class="ep-time font-xs"
              >{{ formatTime(currentMs) }} · {{ frameCaption }}</span
            >
            <div class="ep-transport items-center gap-4">
              <a-button
                type="text"
                :aria-label="t(`${key}previousFrame`)"
                @click="handleFrame(-1)"
                ><template #icon><StepBackwardOutlined /></template
              ></a-button>
              <a-button
                type="text"
                shape="circle"
                :disabled="drawing || mediaFailed"
                :aria-label="playLabel"
                @click="handlePlay"
                ><template #icon
                  ><PauseOutlined v-if="playing" /><PlayCircleFilled
                    v-else /></template
              ></a-button>
              <a-button
                type="text"
                :aria-label="t(`${key}nextFrame`)"
                @click="handleFrame(1)"
                ><template #icon><StepForwardOutlined /></template
              ></a-button>
            </div>
            <div class="ep-options items-center gap-8">
              <a-tooltip :title="t(`${key}progress`)">
                <a-button
                  type="text"
                  :aria-label="t(`${key}progress`)"
                  :aria-pressed="showProgress"
                  @click="handleToggleProgress"
                >
                  <template #icon><ControlOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-tooltip :title="t(`${key}loop`)">
                <a-button
                  type="text"
                  :aria-label="t(`${key}loop`)"
                  :aria-pressed="loop"
                  @click="handleLoop"
                >
                  <template #icon><ClockCircleOutlined /></template>
                </a-button>
              </a-tooltip>
              <a-select
                :value="speed"
                :options="speeds"
                :show-arrow="false"
                :get-popup-container="getSpeedPopupContainer"
                placement="topRight"
                popup-class-name="embodied-episode-speed-popup"
                class="ep-speed"
                :aria-label="t(`${key}speed`)"
                @change="handleSpeed"
              />
              <a-tooltip :title="fullscreenLabel">
                <a-button
                  type="text"
                  :aria-label="fullscreenLabel"
                  @click="handleFullscreen"
                >
                  <template #icon><component :is="fullscreenIcon" /></template>
                </a-button>
              </a-tooltip>
            </div>
          </div>
        </div>
      </div>
      <aside
        v-if="showCameraRail"
        class="ep-side-views"
        :aria-label="t(`${key}subViewsTitle`)"
      >
        <template v-if="auxiliaryViews.length">
          <button
            v-for="camera in auxiliaryViews"
            :key="camera.id"
            type="button"
            class="ep-subview-card"
            :aria-label="camera.label"
            @click="handleCameraSelect(camera.id)"
          >
            <video
              :ref="(el) => setSubviewVideo(camera.id, el)"
              :src="camera.resolvedUrl"
              :class="camera.cropClass"
              preload="metadata"
              muted
              playsinline
            />
            <span class="ep-subview-caption font-sm">{{ camera.label }}</span>
          </button>
        </template>
        <template v-else>
          <div
            v-for="slot in emptySlots"
            :key="slot.id"
            class="ep-subview-card ep-subview-card--empty flex-column"
          >
            <span class="ep-subview-caption font-sm">{{ slot.label }}</span>
            <span class="ep-subview-empty font-xs">{{
              t(`${key}emptySideHint`)
            }}</span>
          </div>
        </template>
      </aside>
    </div>
  </section>
</template>

<style scoped>
/* 播放器外框和工具条跟随平台主题，视频区域保留原始黑色底。 */
.episode-player {
  min-height: 280px;
  min-width: 0;
  flex: 1;
  overflow: hidden;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
}
.ep-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.ep-stage--fill {
  height: 100%;
}
.ep-stage--fill .ep-visual {
  flex: 1;
  aspect-ratio: auto;
  height: 100%;
}
.ep-stage--multiview {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(220px, 28%, 340px);
  gap: 8px;
  padding: 8px;
  background: var(--dm-video-bg, #080b10);
}
.ep-stage--multiview .ep-visual {
  aspect-ratio: auto;
  height: 100%;
  border-radius: 6px;
  border: 1px solid rgb(255 255 255 / 12%);
}
.ep-side-views {
  display: grid;
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 8px;
  min-height: 0;
}
.ep-heading {
  position: absolute;
  top: 16px;
  left: 16px;
  right: 100px;
  z-index: 5;
  color: #fff;
  white-space: nowrap;
  text-shadow: 0 1px 4px rgb(0 0 0 / 65%);
  pointer-events: none;
}
.ep-heading strong {
  font-weight: 500;
}
.ep-quick-actions {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 6;
}
/* 三个图像层共用同一绝对坐标系，避免容器比例变化带来框偏移。 */
.ep-visual {
  --ep-control-bg: rgb(0 0 0 / 60%);
  --ep-control-active-bg: rgb(0 0 0 / 82%);
  position: relative;
  flex: 0 0 auto;
  width: 100%;
  aspect-ratio: 16 / 9;
  container-type: inline-size;
  min-height: 0;
  overflow: hidden;
  background: var(--dm-video-bg, #080b10);
}
.ep-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transition: transform 0.2s ease;
}
.ep-video--left {
  transform: scale(1.65);
  transform-origin: 24% 62%;
}
.ep-video--right {
  transform: scale(1.65);
  transform-origin: 76% 58%;
}
.ep-subview-card {
  position: relative;
  height: 100%;
  min-height: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgb(255 255 255 / 16%);
  border-radius: 6px;
  background: #111622;
  cursor: pointer;
}
.ep-subview-card:hover:not(.ep-subview-card--empty) {
  border-color: var(--dm-primary);
}
.ep-subview-card--empty {
  border-style: dashed;
  cursor: default;
  justify-content: center;
  align-items: center;
  padding: 8px;
}
.ep-subview-empty {
  color: rgb(255 255 255 / 45%);
  text-align: center;
}
.ep-subview-video {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.ep-subview-caption {
  position: absolute;
  left: 6px;
  top: 6px;
  max-width: calc(100% - 12px);
  padding: 2px 6px;
  border-radius: 4px;
  background: rgb(0 0 0 / 68%);
  color: #fff;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ep-layer {
  position: absolute;
  pointer-events: none;
}
.ep-layer--drawing {
  pointer-events: auto;
  cursor: crosshair;
  touch-action: none;
}
/* 人工框允许逐对象选择；绘框模式由覆盖层统一接管手势。 */
.ep-target {
  position: absolute;
  background: transparent;
  border: 2px solid var(--ep-object-color);
  cursor: pointer;
  pointer-events: auto;
  color: var(--dm-text-bg);
  padding: 0;
}
.ep-target--active {
  box-shadow: 0 0 0 1px var(--dm-text-bg);
}
.ep-target span {
  position: absolute;
  bottom: 100%;
  left: -2px;
  max-width: 300px;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 3px 6px;
  background: var(--ep-object-color);
  white-space: nowrap;
}
.ep-layer--drawing .ep-target {
  pointer-events: none;
}
.ep-draft {
  position: absolute;
  border: 2px dashed var(--dm-primary);
  background: transparent;
  pointer-events: none;
}
/* 画面工具保持固定位置，不参与图像归一化或标注命中计算。 */
.ep-instruction {
  position: absolute;
  bottom: 92px;
  left: 50%;
  transform: translateX(-50%);
  border-radius: 6px;
  background: var(--dm-bg-container);
  color: var(--dm-text);
  white-space: nowrap;
}
.ep-error {
  position: absolute;
  inset: 35% 15% auto;
  border: 1px solid var(--dm-error);
  border-radius: 6px;
  background: var(--dm-bg-container);
  color: var(--dm-error);
  text-align: center;
}
/* 悬浮层只接收自身操作，视频与绘框仍共享完整16:9区域。 */
.ep-controls {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 5;
  border-radius: 0;
  background: transparent;
  color: #fff;
  text-shadow: 0 1px 4px rgb(0 0 0 / 65%);
}
.ep-control-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 8px;
}
.ep-time {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.ep-options {
  justify-content: flex-end;
  min-width: max-content;
}
.ep-controls :deep(.ant-btn),
.ep-quick-actions :deep(.ant-btn) {
  width: 32px;
  height: 32px;
  padding: 0;
  color: #fff;
  background: var(--ep-control-bg);
  border-color: transparent;
  box-shadow: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.ep-controls :deep(.anticon),
.ep-quick-actions :deep(.anticon) {
  font-size: inherit;
}
.ep-controls :deep(.ant-btn:hover:not(:disabled)),
.ep-controls :deep(.ant-btn:focus-visible:not(:disabled)),
.ep-quick-actions :deep(.ant-btn:hover:not(:disabled)),
.ep-quick-actions :deep(.ant-btn:focus-visible:not(:disabled)) {
  background: var(--ep-control-active-bg);
}
.ep-controls :deep(.ant-btn[aria-pressed="true"]),
.ep-quick-actions :deep(.ant-btn[aria-pressed="true"]) {
  border-color: rgb(255 255 255 / 45%);
}
.ep-controls :deep(.ant-btn:disabled),
.ep-quick-actions :deep(.ant-btn:disabled) {
  color: rgb(255 255 255 / 40%);
}
.ep-progress {
  margin: 0 3px 4px;
}
.ep-progress :deep(.ant-slider-rail) {
  background: rgb(255 255 255 / 30%);
}
.ep-progress :deep(.ant-slider-track) {
  background: #fff;
}
.ep-progress :deep(.ant-slider-handle::after) {
  box-shadow: 0 0 0 2px #fff;
}
.ep-speed {
  width: 56px;
  flex: 0 0 56px;
  text-align: center;
}
.ep-speed :deep(.ant-select-selector) {
  background: var(--ep-control-bg);
  color: #fff;
  border-color: transparent;
  box-shadow: none;
  padding-inline: 4px;
}
/* Ant Select adds a border on hover and a shadow when the trigger gains focus. */
.ep-controls .ep-options .ep-speed.ant-select:hover :deep(.ant-select-selector),
.ep-controls
  .ep-options
  .ep-speed.ant-select-focused
  :deep(.ant-select-selector),
.ep-controls .ep-options .ep-speed.ant-select-open :deep(.ant-select-selector) {
  background: var(--ep-control-active-bg);
  border-color: transparent;
  box-shadow: none;
}
.ep-speed:has(:focus-visible) :deep(.ant-select-selector) {
  outline: 2px solid #fff;
  outline-offset: 2px;
}
.ep-speed.ant-select-open :deep(.ant-select-selection-item) {
  color: inherit;
}
:global(.embodied-episode-speed-popup.ant-select-dropdown) {
  background: rgb(0 0 0 / 82%);
  text-shadow: none;
}
:global(.embodied-episode-speed-popup .ant-select-item-option) {
  color: #fff;
  padding-inline: 4px;
  text-align: center;
}
:global(.embodied-episode-speed-popup .ant-select-item-option-active) {
  background: rgb(255 255 255 / 15%);
}
:global(
  .embodied-episode-speed-popup.ant-select-dropdown
    .ant-select-item-option-selected:not(.ant-select-item-option-disabled)
) {
  color: var(--dm-link-hover);
  background: transparent;
}
/* 窄视频把居中播放键单独成行，时间、倍速和辅助按钮不互相遮挡。 */
@container (max-width: 620px) {
  .ep-control-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .ep-transport {
    grid-column: 1 / -1;
    grid-row: 1;
    justify-self: center;
  }
  .ep-options {
    gap: 4px;
  }
}
.ep-visual:fullscreen {
  width: 100vw;
  height: 100vh;
  aspect-ratio: auto;
}
@media (max-width: 1100px) {
  .ep-controls {
    padding-inline: 8px;
  }
  .ep-control-row {
    gap: 4px;
  }
}
</style>
