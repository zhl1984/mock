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
  ClockCircleOutlined,
  TableOutlined,
  VerticalRightOutlined,
  VerticalLeftOutlined,
  LeftOutlined,
  MinusOutlined,
  PlusOutlined,
  RightOutlined,
  ScissorOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
} from "@ant-design/icons-vue";
import type {
  ActionSegment,
  EmbodiedVideo,
  TargetObject,
} from "@/api/embodied-annotation-workbench/types";
import { formatTime } from "@/api/embodied-annotation-workbench/validation";
import {
  frameIndex,
  frameTime,
  lastFrameIndex,
  stepFrameTime,
} from "@/views/embodied-annotation-workbench/time-utils";

const props = defineProps<{
  actions: ActionSegment[];
  thumbnailAtlas?: EmbodiedVideo["thumbnailAtlas"] | null;
  targets?: TargetObject[];
  actionId?: string;
  currentMs: number;
  durationMs: number;
  fps: number;
  locked: boolean;
  unit: "seconds" | "frames";
}>();
const emit = defineEmits<{
  select: [id: string];
  seek: [ms: number];
  unit: [value: "seconds" | "frames"];
  add: [];
  split: [];
  boundary: [field: "startMs" | "endMs"];
  target: [id: string];
  update: [id: string, patch: Partial<ActionSegment>];
  copy: [];
  remove: [];
}>();
const { t } = useI18n();
const key = "embodiedWorkbench.nextUi.timeline.";
const scroll = ref<HTMLElement | null>(null);
const viewportWidth = ref(650);
const zoom = ref(100);
const panning = ref(false);
const scrubbing = ref(false);
const thumbnailsFailed = ref(false);
// 默认图集仅用于旧调用；任务未提供匹配图集时显式传null，不能借用其他视频画面。
const atlas = computed(() =>
  props.thumbnailAtlas === undefined
    ? {
        url: "media/embodied-annotation/ego-retail-frames.jpg",
        columns: 10,
        rows: 27,
        frameCount: 269,
      }
    : props.thumbnailAtlas,
);
const thumbnailsSource = computed(() => {
  const url = atlas.value?.url ?? "";
  return url.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(url)
    ? url
    : `${import.meta.env.BASE_URL}${url}`;
});
let observer: ResizeObserver | undefined;
let pan: { x: number; left: number } | null = null;
let suppressClick = false;
let scrub: { track: HTMLElement; pointerId: number } | null = null;
const labelWidth = 126;
const frameMode = computed(() => props.unit === "frames");
const minimumZoom = computed(() => (frameMode.value ? 50 : 100));
const lastFrame = computed(() => lastFrameIndex(props.durationMs, props.fps));
const currentFrame = computed(() =>
  frameIndex(props.currentMs, props.durationMs, props.fps),
);
const current = computed(() =>
  props.actions.find((action) => action.id === props.actionId),
);
// 帧模式按真实帧数平均铺开，末帧保留完整单元宽度。
// 秒模式严格使用原始标注时长，不因切换显示单位修改边界。
// 126px 标签列不参与时间比例，所有轨道仅使用右侧轴宽。
const axisDuration = computed(() =>
  frameMode.value
    ? frameTime(lastFrame.value + 1, props.fps)
    : Math.max(1, props.durationMs),
);
const axisWidth = computed(
  () =>
    ((frameMode.value
      ? (lastFrame.value + 1) * 16
      : Math.max(1, viewportWidth.value - labelWidth)) *
      zoom.value) /
    100,
);
const sheetStyle = computed(() => ({
  width: `${axisWidth.value + labelWidth}px`,
  "--at-frame-width": `${(16 * zoom.value) / 100}px`,
}));
// 显示密度随缩放调整，透明的单帧命中层仍保留逐帧定位能力。
const thumbnails = computed(() => {
  const imageAtlas = atlas.value;
  if (!imageAtlas) return [];
  const frameWidth = (16 * zoom.value) / 100;
  const step = Math.max(1, Math.ceil(128 / frameWidth));
  return Array.from(
    { length: Math.ceil((lastFrame.value + 1) / step) },
    (_, index) => {
      // 视频末尾不足一帧时使用图集最后一个可解码源帧，不采样空格。
      const frame = Math.min(index * step, imageAtlas.frameCount - 1);
      const width = step * frameWidth;
      const height = (width * 9) / 16;
      return {
        frame,
        style: {
          left: `${index * step * frameWidth}px`,
          width: `${width}px`,
          height: `${height}px`,
          backgroundImage: `url("${thumbnailsSource.value}")`,
          backgroundSize: `${width * imageAtlas.columns}px ${height * imageAtlas.rows}px`,
          backgroundPosition: `-${(frame % imageAtlas.columns) * width}px -${Math.floor(frame / imageAtlas.columns) * height}px`,
        },
      };
    },
  );
});
const actionRowClass = computed(() => [
  "at-row",
  { "at-row--filmstrip": frameMode.value },
]);
const scrollClass = computed(() => [
  "at-scroll",
  { "at-scroll--panning": panning.value },
]);
const secondsType = computed(() => (frameMode.value ? "default" : "primary"));
const framesType = computed(() => (frameMode.value ? "primary" : "default"));
const editDisabled = computed(() => props.locked || !current.value);
const positionCaption = computed(() =>
  frameMode.value
    ? t(`${key}framePosition`, { frame: currentFrame.value, fps: props.fps })
    : t(`${key}position`, { time: formatTime(props.currentMs) }),
);
const emptyCaption = computed(() =>
  t(`${key}${current.value ? "emptyTargets" : "selectAction"}`),
);
const playheadStyle = computed(() => positionStyle(props.currentMs));
const ticks = computed(() => {
  const end = frameMode.value ? lastFrame.value : props.durationMs;
  const fps = Math.max(1, Math.round(props.fps));
  const step = frameMode.value ? Math.max(1, Math.round(fps / 5)) : 2000;
  const values = Array.from(
    { length: Math.ceil(end / step) },
    (_, index) => index * step,
  );
  values.push(end);
  return values.map((value, index) => ({
    value,
    // 帧级使用全局源帧号，避免秒内偏移与当前帧读数含义不一致。
    label: t(`${key}${frameMode.value ? "frameTick" : "secondTick"}`, {
      value: frameMode.value ? value : value / 1000,
    }),
    style: positionStyle(frameMode.value ? frameTime(value, props.fps) : value),
    className: [
      "at-tick",
      {
        "at-tick--first": index === 0,
        "at-tick--last": index === values.length - 1,
      },
    ],
  }));
});
// 条形定位只使用动作原始毫秒，不用展示字符串计算范围。
// 非法边界的条宽裁剪为零，数据本身保留给父级校验和人工修复。
// 片段长短不决定文本长度，完整名称在可访问标签和提示中保留。
const segments = computed(() =>
  props.actions.map((action) => ({
    id: action.id,
    label: action.label || action.code,
    className: [
      "at-segment",
      {
        "at-segment--selected": action.id === props.actionId,
        "at-segment--confirmed": action.status === "已完成",
      },
    ],
    selected: action.id === props.actionId,
    title: t(`${key}segment`, {
      id: action.code,
      label: action.label,
      start: formatTime(action.startMs),
      end: formatTime(action.endMs),
    }),
    style: {
      ...positionStyle(action.startMs),
      width: `${(Math.max(0, Math.min(props.durationMs, action.endMs) - Math.max(0, action.startMs)) / axisDuration.value) * 100}%`,
    },
  })),
);
// 每个源帧独立判断所属动作，连续格不以动作数量替代实际帧数。
// 边界采用左闭右开，首尾相接的动作不会重复拥有同一帧。
// 重叠时优先当前片段但保留冲突提示；空白帧也可明确定位。
// 前一帧的所有者只用于显示分隔线，不改变任何动作时间。
const cells = computed(() => {
  const sorted = [...props.actions].sort((a, b) => a.startMs - b.startMs);
  let previousOwner: string | undefined;
  return Array.from({ length: lastFrame.value + 1 }, (_, index) => {
    const ms = frameTime(index, props.fps);
    const owners = sorted.filter(
      (action) => ms >= action.startMs - 1e-6 && ms < action.endMs - 1e-6,
    );
    const owner =
      owners.find((action) => action.id === props.actionId) ?? owners[0];
    const boundary = owner?.id !== previousOwner;
    previousOwner = owner?.id;
    const label = t(`${key}frame`, {
      frame: index,
      time: formatTime(ms),
      owner: owner ? `${owner.code} ${owner.label}` : t(`${key}unannotated`),
    });
    return {
      index,
      ms,
      ownerId: owner?.id,
      active: index === currentFrame.value,
      label,
      title: owners.length > 1 ? `${label} · ${t(`${key}conflict`)}` : label,
      className: [
        "at-cell",
        {
          "at-cell--confirmed": owner?.status === "已完成",
          "at-cell--selected": owner?.id === props.actionId && !!owner,
          "at-cell--boundary": boundary,
          "at-cell--empty": !owner,
          "at-cell--conflict": owners.length > 1,
          "at-cell--current": index === currentFrame.value,
        },
      ],
    };
  });
});
// 只有当前片段显式关联的对象才产生轨道，避免混入其他动作对象。
// 过滤段外关键帧只影响显示，不从对象全局记录中删除数据。
// 没有关键帧的关联对象仍保留空轨道，方便发现需要补充的帧。
const targetRows = computed(() =>
  (props.targets ?? [])
    .filter((target) => current.value?.targetIds.includes(target.id))
    .map((target) => ({
      id: target.id,
      title: t(`${key}target`, {
        action: current.value?.code,
        target: target.trackId || target.id,
      }),
      markers: target.keyframes
        .filter(
          (frame) =>
            current.value &&
            frame.timeMs >= current.value.startMs &&
            frame.timeMs <= current.value.endMs,
        )
        .map((frame, index) => ({
          key: index,
          ms: frame.timeMs,
          style: positionStyle(frame.timeMs),
          label: t(`${key}keyframe`, {
            name: target.name,
            time: formatTime(frame.timeMs),
          }),
        })),
    })),
);

/**
 * 将源毫秒转换为轴内百分比，所有图层共用这一变换。
 * 播放指针和历史异常时间在可视边界内裁剪，不修改原始标注。
 */
function positionStyle(ms: number) {
  return {
    left: `${(Math.max(0, Math.min(axisDuration.value, ms)) / axisDuration.value) * 100}%`,
  };
}
/** 缩略图失败时保留逐帧定位，并明确区分未加载图像与已解码帧。 */
function handleThumbnailsError(): void {
  thumbnailsFailed.value = true;
}
/**
 * 单位由父级拥有，点击当前单位无需重复发送事件。
 * 单位切换只改变刻度和输入方式，动作起止值保持原始毫秒。
 */
function handleUnit(unit: "seconds" | "frames") {
  if (unit !== props.unit) emit("unit", unit);
}
/**
 * 秒级片段按钮只发送稳定动作 ID，属性面板由父级负责切换。
 * Shift 平移之后浏览器仍可能合成 click，该次事件不能选择动作。
 */
function handleSelect(id: string) {
  if (!suppressClick) emit("select", id);
}
/**
 * cell.ms 是该源帧的真实起始毫秒，不读取四舍五入后的展示文本。
 * 已归属帧先切换片段再定位，保证父级导航不会覆盖这次精确 seek。
 * 空白帧只发送定位事件，不能凭空创建或关联动作。
 */
function handleCell(cell: { ms: number; ownerId?: string }) {
  if (suppressClick) return;
  if (cell.ownerId) emit("select", cell.ownerId);
  emit("seek", cell.ms);
}
/**
 * 选择显式关键帧先传回对象身份，父级可继续展示其模板属性。
 * 帧模式吸附最近源帧；秒模式保留历史关键帧原始时间。
 * 这里不补帧、不插值，也不改变记录在对象上的关键帧值。
 */
function handleMarker(targetId: string, ms: number) {
  if (suppressClick) return;
  emit("target", targetId);
  emit(
    "seek",
    frameMode.value
      ? frameTime(frameIndex(ms, props.durationMs, props.fps), props.fps)
      : ms,
  );
}
/**
 * direction 的正负决定寻找前后真实帧，与播放器使用同一时间工具。
 * 即使当前时刻不是整帧边界，也不累加固定的取整毫秒偏移。
 */
function handleFrame(direction: number) {
  emit(
    "seek",
    stepFrameTime(props.currentMs, direction, props.durationMs, props.fps),
  );
}
/**
 * field 仅表示设定起点或终点，当前时间和单位的规则由父级统一处理。
 * 无当前动作或提交锁定时不发送修改，浏览操作仍保持可用。
 */
function handleBoundary(field: "startMs" | "endMs") {
  if (!editDisabled.value) emit("boundary", field);
}
/**
 * 只请求创建下一片段；ID、结束后 1ms 和冲突检查由草稿模型负责。
 * 锁定后保留浏览与缩放，但不能从工具栏入口创建标注。
 */
function handleAdd() {
  if (!props.locked) emit("add");
}
/**
 * 拆分需要当前可编辑片段，不能对整段语义或空选择执行。
 * 帧边界和剩余时长由父级校验，时间轴不复制或拼接动作记录。
 */
function handleSplit() {
  if (!editDisabled.value) emit("split");
}
/**
 * 每次缩放增减 25%，帧模式最小 50%，秒模式最小 100%，上限均为 400%。
 * 等待新轴宽渲染后重新显示当前时刻，避免基于旧几何位置滚动。
 * 缩放只改变组件视图状态，不发送业务 update 或 seek。
 */
async function handleZoom(direction: number) {
  zoom.value = Math.max(
    minimumZoom.value,
    Math.min(400, zoom.value + direction * 25),
  );
  await nextTick();
  revealCurrent(true);
}
/**
 * 按视口约三分之二宽度滚动，小视口仍保证至少移动 80px。
 * 标尺和对象轨道位于同一容器，不需要分别同步各自滚动位置。
 * 左右边界限制到原生 scrollWidth，不能滚出虚假的额外时间范围。
 */
function handlePan(direction: number) {
  const element = scroll.value;
  if (!element) return;
  element.scrollLeft = Math.max(
    0,
    Math.min(
      element.scrollWidth - element.clientWidth,
      element.scrollLeft + direction * Math.max(80, element.clientWidth * 0.65),
    ),
  );
}
/**
 * force 用于缩放或单位切换，普通播放只在当前帧离开视口时跟随。
 * 固定标签列从可见轴宽中扣除，不能把标签下面误算为可见区域。
 * Shift 手势进行时不抢占用户平移；静止时手动滚动不会触发定位。
 */
function revealCurrent(force = false) {
  const element = scroll.value;
  if (!element || !element.clientWidth || panning.value || scrubbing.value)
    return;
  const x = (props.currentMs / axisDuration.value) * axisWidth.value;
  const visibleWidth = element.clientWidth - labelWidth;
  if (
    force ||
    x < element.scrollLeft ||
    x > element.scrollLeft + visibleWidth - 16
  )
    element.scrollLeft = Math.max(
      0,
      Math.min(element.scrollWidth - element.clientWidth, x - visibleWidth / 2),
    );
}
/**
 * 秒级空白背景可以定位任意毫秒，坐标来自缩放后的真实轨道矩形。
 * 动作和关键帧按钮负责自己的选择事件，背景逻辑不能再发一次 seek。
 * 帧模式必须点明确帧格，避免背景像素产生未吸附的帧时间。
 */
function seekPointer(event: PointerEvent) {
  if (!(event.target instanceof Element)) return;
  const track = event.target.closest<HTMLElement>("[data-seek-track]");
  if (!track || event.target.closest("button") || frameMode.value) return;
  const rect = track.getBoundingClientRect();
  if (!rect.width) return;
  emit(
    "seek",
    Math.max(
      0,
      Math.min(
        props.durationMs,
        Math.round(
          ((event.clientX - rect.left) / rect.width) * axisDuration.value,
        ),
      ),
    ),
  );
}
/** 用当前轨道实际矩形定位，缩放与横向偏移已包含在坐标中；帧级吸附源帧。 */
function seekPlayhead(event: PointerEvent): void {
  if (!scrub || event.pointerId !== scrub.pointerId) return;
  const rect = scrub.track.getBoundingClientRect();
  if (!rect.width) return;
  const value = Math.max(
    0,
    Math.min(
      props.durationMs,
      ((event.clientX - rect.left) / rect.width) * axisDuration.value,
    ),
  );
  emit(
    "seek",
    frameMode.value
      ? frameTime(frameIndex(value, props.durationMs, props.fps), props.fps)
      : Math.round(value),
  );
}
/** 键盘只定位视频，不触发父级编辑快捷键或调整片段范围。 */
function handlePlayheadKeyboard(event: KeyboardEvent): void {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  event.stopPropagation();
  emit(
    "seek",
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? props.durationMs
        : stepFrameTime(
            props.currentMs,
            event.key === "ArrowLeft" ? -1 : 1,
            props.durationMs,
            props.fps,
          ),
  );
}
/**
 * 捕获阶段识别 Shift + 主指针，使子按钮不会先执行选择或绘制。
 * 保存手势初始 scrollLeft，以整个手势位移计算，不累加每次事件误差。
 * 指针捕获允许拖到视口外结束；合成 click 要在手势后继续忽略。
 */
function handlePointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  suppressClick = false;
  if (event.shiftKey && scroll.value) {
    event.preventDefault();
    event.stopPropagation();
    pan = { x: event.clientX, left: scroll.value.scrollLeft };
    panning.value = true;
    suppressClick = true;
    scroll.value.setPointerCapture?.(event.pointerId);
    return;
  }
  const target = event.target;
  if (target instanceof Element && target.closest(".at-playhead")) {
    const track = target.closest<HTMLElement>("[data-seek-track]");
    if (!track || !scroll.value) return;
    event.preventDefault();
    event.stopPropagation();
    scrub = { track, pointerId: event.pointerId };
    scrubbing.value = true;
    suppressClick = true;
    scroll.value.setPointerCapture?.(event.pointerId);
    seekPlayhead(event);
    return;
  }
  seekPointer(event);
}
/**
 * 指针位移与内容移动方向相反，模拟抓住时间纸张拖动的行为。
 * 将目标位置裁剪到原生滚动范围，避免窄内容产生负位置。
 */
function handlePointerMove(event: PointerEvent) {
  if (scrub) {
    seekPlayhead(event);
    return;
  }
  if (!pan || !scroll.value) return;
  scroll.value.scrollLeft = Math.max(
    0,
    Math.min(
      scroll.value.scrollWidth - scroll.value.clientWidth,
      pan.left + pan.x - event.clientX,
    ),
  );
}
/**
 * pointerup 和 pointercancel 都结束手势，避免保持抓取样式。
 * 不立即清除 suppressClick，浏览器可能在 pointerup 后再生成 click。
 */
function handlePointerEnd(event: PointerEvent) {
  if (scrub && event.pointerId !== scrub.pointerId) return;
  if (scrub && event.type === "pointerup") seekPlayhead(event);
  scrub = null;
  scrubbing.value = false;
  if (scroll.value?.hasPointerCapture?.(event.pointerId))
    scroll.value.releasePointerCapture(event.pointerId);
  pan = null;
  panning.value = false;
}
/** 只拦截视口本身的方向键，按钮内部继续保留键盘可访问操作。 */
function handleKeyboard(event: KeyboardEvent) {
  if (
    event.target !== scroll.value ||
    (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
  )
    return;
  event.preventDefault();
  event.stopPropagation();
  handlePan(event.key === "ArrowLeft" ? -1 : 1);
}
/** 测量真实滚动宽度，使秒级 100% 正好填满可用区域。 */
function measureViewport() {
  if (scroll.value?.clientWidth) viewportWidth.value = scroll.value.clientWidth;
}
// 样本切换不沿用上一份图集错误状态，缺少图集时仍保留逐帧定位。
watch(thumbnailsSource, () => {
  thumbnailsFailed.value = false;
});
// 单位切换只修正缩放下限和可见位置，不触发 seek 或业务修改。
watch(
  () => props.unit,
  async () => {
    zoom.value = Math.max(minimumZoom.value, zoom.value);
    await nextTick();
    revealCurrent(true);
  },
);
// 时间变化后再滚动，确保高亮和几何布局已经刷新。
watch(
  () => props.currentMs,
  async () => {
    await nextTick();
    revealCurrent();
  },
);
onMounted(() => {
  measureViewport();
  window.addEventListener("resize", measureViewport);
  if (typeof ResizeObserver !== "undefined" && scroll.value) {
    observer = new ResizeObserver(measureViewport);
    observer.observe(scroll.value);
  }
});
onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("resize", measureViewport);
});
</script>

<template>
  <section class="action-timeline pd-x-12">
    <div class="at-heading items-center flex-wrap gap-8 pd-y-8">
      <div class="at-title items-center gap-12">
        <strong class="font-md">{{ t(`${key}title`) }}</strong>
        <span class="at-hint font-xs">{{ positionCaption }}</span>
        <a-button
          type="text"
          :disabled="locked"
          :aria-label="t(`${key}add`)"
          @click="handleAdd"
        >
          <template #icon><PlusOutlined /></template>{{ t(`${key}add`) }}
        </a-button>
      </div>
      <span class="at-legend items-center gap-8 font-xs">
        <i class="at-action-dot" />{{ t(`${key}actions`)
        }}<i class="at-object-dot" />{{ t(`${key}legend`) }}
      </span>
      <div class="at-tools items-center gap-8">
        <div
          class="at-tool-group items-center gap-4"
          role="group"
          :aria-label="t(`${key}unit`)"
        >
          <a-tooltip :title="t(`${key}seconds`)">
            <a-button
              :type="secondsType"
              :ghost="!frameMode"
              :aria-pressed="!frameMode"
              :aria-label="t(`${key}seconds`)"
              @click="handleUnit('seconds')"
            >
              <template #icon><ClockCircleOutlined /></template>
            </a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}frames`)">
            <a-button
              :type="framesType"
              :ghost="frameMode"
              :aria-pressed="frameMode"
              :aria-label="t(`${key}frames`)"
              @click="handleUnit('frames')"
            >
              <template #icon><TableOutlined /></template>
            </a-button>
          </a-tooltip>
        </div>
        <div class="at-tool-group items-center gap-4">
          <a-tooltip :title="t(`${key}previousFrame`)">
            <a-button
              :aria-label="t(`${key}previousFrame`)"
              @click="handleFrame(-1)"
              ><template #icon><StepBackwardOutlined /></template
            ></a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}nextFrame`)">
            <a-button :aria-label="t(`${key}nextFrame`)" @click="handleFrame(1)"
              ><template #icon><StepForwardOutlined /></template
            ></a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}setStart`)">
            <a-button
              :disabled="editDisabled"
              :aria-label="t(`${key}setStart`)"
              @click="handleBoundary('startMs')"
              ><template #icon><VerticalRightOutlined /></template
            ></a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}setEnd`)">
            <a-button
              :disabled="editDisabled"
              :aria-label="t(`${key}setEnd`)"
              @click="handleBoundary('endMs')"
              ><template #icon><VerticalLeftOutlined /></template
            ></a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}split`)">
            <a-button
              :disabled="editDisabled"
              :aria-label="t(`${key}split`)"
              @click="handleSplit"
              ><template #icon><ScissorOutlined /></template
            ></a-button>
          </a-tooltip>
        </div>
        <div
          class="at-tool-group items-center gap-4"
          role="group"
          :aria-label="t(`${key}zoomGroup`)"
        >
          <a-tooltip :title="t(`${key}panLeft`)">
            <a-button :aria-label="t(`${key}panLeft`)" @click="handlePan(-1)"
              ><template #icon><LeftOutlined /></template
            ></a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}panRight`)">
            <a-button :aria-label="t(`${key}panRight`)" @click="handlePan(1)"
              ><template #icon><RightOutlined /></template
            ></a-button>
          </a-tooltip>
          <a-tooltip :title="t(`${key}zoomOut`)">
            <a-button
              :disabled="zoom <= minimumZoom"
              :aria-label="t(`${key}zoomOut`)"
              @click="handleZoom(-1)"
              ><template #icon><MinusOutlined /></template
            ></a-button>
          </a-tooltip>
          <output class="at-zoom font-xs" aria-live="polite">{{
            t(`${key}zoomValue`, { value: zoom })
          }}</output>
          <a-tooltip :title="t(`${key}zoomIn`)">
            <a-button
              :disabled="zoom >= 400"
              :aria-label="t(`${key}zoomIn`)"
              @click="handleZoom(1)"
              ><template #icon><PlusOutlined /></template
            ></a-button>
          </a-tooltip>
        </div>
      </div>
    </div>
    <div
      ref="scroll"
      :class="scrollClass"
      data-timeline-scroll
      tabindex="0"
      role="region"
      :aria-label="t(`${key}scroll`)"
      @keydown="handleKeyboard"
      @pointerdown.capture="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="handlePointerEnd"
      @pointercancel="handlePointerEnd"
    >
      <div class="at-sheet" :style="sheetStyle">
        <div class="at-row at-row--ruler font-xs">
          <div class="at-label">{{ t(`${key}layers`) }}</div>
          <div class="at-ruler">
            <span
              v-for="tick in ticks"
              :key="tick.value"
              :class="tick.className"
              :style="tick.style"
              >{{ tick.label }}</span
            >
          </div>
        </div>
        <div :class="actionRowClass">
          <div class="at-label font-xs">
            {{ t(`${key}actions`) }}<span>{{ actions.length }}</span>
          </div>
          <div class="at-track" data-seek-track>
            <div
              v-if="frameMode && atlas && !thumbnailsFailed"
              class="at-filmstrip"
              role="img"
              :aria-label="t(`${key}thumbnails`)"
            >
              <span
                v-for="(thumbnail, index) in thumbnails"
                :key="index"
                :data-source-frame="thumbnail.frame"
                :style="thumbnail.style"
              />
              <img
                class="at-image-probe"
                :src="thumbnailsSource"
                alt=""
                @error="handleThumbnailsError"
              />
            </div>
            <span
              v-if="frameMode && (!atlas || thumbnailsFailed)"
              class="at-thumbnail-error font-xs"
              role="alert"
              >{{
                t(`${key}${atlas ? "thumbnailsFailed" : "noThumbnails"}`)
              }}</span
            >
            <div v-if="frameMode" class="at-grid">
              <button
                v-for="cell in cells"
                :key="cell.index"
                type="button"
                :class="cell.className"
                :aria-label="cell.label"
                :title="cell.title"
                :aria-current="cell.active"
                @click="handleCell(cell)"
              />
            </div>
            <template v-else
              ><button
                v-for="segment in segments"
                :key="segment.id"
                type="button"
                :class="segment.className"
                :style="segment.style"
                :title="segment.title"
                :aria-label="segment.title"
                :aria-pressed="segment.selected"
                @click="handleSelect(segment.id)"
              >
                {{ segment.label }}
              </button></template
            >
            <div
              class="at-playhead"
              :style="playheadStyle"
              role="slider"
              tabindex="0"
              :aria-label="t(`${key}playhead`)"
              :aria-valuemin="0"
              :aria-valuemax="durationMs"
              :aria-valuenow="currentMs"
              :aria-valuetext="formatTime(currentMs)"
              @keydown="handlePlayheadKeyboard"
            />
          </div>
        </div>
        <div v-for="row in targetRows" :key="row.id" class="at-row">
          <div class="at-label font-xs" :title="row.title">{{ row.title }}</div>
          <div class="at-track" data-seek-track>
            <button
              v-for="marker in row.markers"
              :key="marker.key"
              type="button"
              class="at-keyframe"
              :style="marker.style"
              :title="marker.label"
              :aria-label="marker.label"
              @click="handleMarker(row.id, marker.ms)"
            />
            <span v-if="!row.markers.length" class="at-empty font-xs">{{
              t(`${key}emptyFrames`)
            }}</span
            ><i class="at-playhead" :style="playheadStyle" />
          </div>
        </div>
        <div v-if="!targetRows.length" class="at-row">
          <div class="at-label font-xs">{{ t(`${key}objects`) }}</div>
          <div class="at-track" data-seek-track>
            <span class="at-empty font-xs">{{ emptyCaption }}</span
            ><i class="at-playhead" :style="playheadStyle" />
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* 单一滚动表面让所有图层共享相同源时间坐标。 */
.action-timeline {
  flex: 0 0 auto;
  min-width: 0;
  border: 1px solid var(--dm-border-2);
  border-radius: 8px;
  background: var(--dm-bg-container);
  color: var(--dm-text);
}
.at-heading {
  border-bottom: 1px solid var(--dm-border-2);
}
/* 标题、当前位置与新建同排；所有视图工具集中在右侧，省去独立底栏。 */
.at-heading strong {
  font-weight: 600;
}
.at-title,
.at-tools {
  flex-shrink: 0;
  white-space: nowrap;
}
.at-tools {
  margin-left: auto;
}
.at-legend {
  white-space: nowrap;
}
.at-tool-group + .at-tool-group {
  padding-left: 8px;
  border-left: 1px solid var(--dm-border-2);
}
.at-tools :deep(.ant-btn) {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.at-hint,
.at-ruler,
.at-legend {
  color: var(--dm-text-3);
}
.at-scroll {
  overflow-x: auto;
  overflow-y: hidden;
  touch-action: pan-x;
  scrollbar-width: thin;
}
.at-sheet {
  min-width: 100%;
}
.at-row {
  display: grid;
  grid-template-columns: 126px minmax(0, 1fr);
  min-height: 48px;
  border-bottom: 1px solid var(--dm-border-2);
}
.at-row--ruler {
  min-height: 34px;
}
.at-row--filmstrip {
  min-height: 72px;
}
/* 标签始终固定，原图帧格和全部关键帧轨道一起横移。 */
.at-label {
  position: sticky;
  left: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-inline: 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--dm-bg-container);
  border-right: 1px solid var(--dm-border-2);
}
.at-label span {
  color: var(--dm-text-3);
}
.at-ruler {
  position: relative;
}
.at-tick {
  position: absolute;
  top: 8px;
  transform: translateX(-50%);
  white-space: nowrap;
}
.at-tick--first {
  transform: none;
}
.at-tick--last {
  transform: translateX(-100%);
}
.at-tick::after {
  content: "";
  position: absolute;
  top: 18px;
  left: 50%;
  height: 7px;
  border-left: 1px solid var(--dm-border-2);
}
/* 网格采用固定帧宽，缩放 50% 仍有可点击的 8px 源帧。 */
.at-track {
  position: relative;
  min-width: 0;
  background: var(--dm-fill-4);
}
.at-grid {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
}
/* 图集只解码一次；完整缩略画面在连续命中层下按时间顺序铺开。 */
.at-filmstrip {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background: var(--dm-video-bg, #080b10);
}
.at-filmstrip span {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  background-repeat: no-repeat;
}
.at-image-probe {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}
.at-thumbnail-error {
  position: absolute;
  left: 12px;
  top: 20px;
  color: var(--dm-error);
}
.at-cell {
  flex: 0 0 var(--at-frame-width);
  width: var(--at-frame-width);
  height: 27px;
  padding: 0;
  border: 0;
  border-right: 2px solid var(--dm-bg-container);
  border-radius: 0;
  background: var(--dm-primary-bg);
  cursor: pointer;
}
.at-cell--confirmed {
  background: var(--dm-border-2);
}
.at-cell--selected {
  background: var(--dm-primary-border);
}
.at-cell--boundary {
  border-left: 2px solid var(--dm-text-3);
}
.at-cell--empty {
  background: var(--dm-fill-3);
}
.at-cell--conflict {
  box-shadow: inset 0 -3px 0 var(--dm-warning);
}
.at-cell--current,
.at-cell:hover {
  background: var(--dm-primary);
}
.at-cell:focus-visible {
  position: relative;
  z-index: 2;
  outline: 2px solid var(--dm-primary);
  outline-offset: 1px;
}
/* 帧格只保留状态线，避免纯色覆盖真实缩略图。 */
.at-row--filmstrip .at-cell {
  height: 100%;
  border-right: 0;
  background: transparent;
}
.at-row--filmstrip .at-cell--selected {
  box-shadow: inset 0 3px 0 var(--dm-primary);
}
.at-row--filmstrip .at-cell--conflict {
  box-shadow: inset 0 -3px 0 var(--dm-warning);
}
.at-row--filmstrip .at-cell--boundary {
  border-left-color: #fff;
}
.at-row--filmstrip .at-cell--current,
.at-row--filmstrip .at-cell:hover {
  box-shadow: inset 0 0 0 2px var(--dm-primary);
}
/* 秒级显示原始时间范围，标签溢出只省略文本而不改条长。 */
.at-segment {
  position: absolute;
  top: 8px;
  height: 32px;
  min-width: 1px;
  padding-inline: 6px;
  border: 1px solid var(--dm-primary-border);
  border-radius: 4px;
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.at-segment--confirmed {
  background: var(--dm-fill-3);
  border-color: var(--dm-border-2);
  color: var(--dm-text-2);
}
.at-segment--selected {
  border: 2px solid var(--dm-primary);
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
  z-index: 1;
}
/* 稀疏关键帧采用菱形，不能误读成连续对象跟踪条。 */
.at-keyframe {
  position: absolute;
  top: 18px;
  width: 12px;
  height: 12px;
  padding: 0;
  transform: translateX(-50%) rotate(45deg);
  border: 1px solid var(--dm-bg-container);
  background: var(--dm-success);
  cursor: pointer;
  z-index: 2;
}
.at-playhead {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 14px;
  transform: translateX(-50%);
  background: transparent;
  z-index: 3;
  cursor: ew-resize;
  touch-action: none;
}
/* 增大拖动命中宽度，视觉仍保留2px播放线。 */
.at-playhead::before {
  content: "";
  position: absolute;
  inset-block: 0;
  left: 50%;
  width: 2px;
  transform: translateX(-50%);
  background: var(--dm-primary);
}
.at-playhead:focus-visible {
  outline: 1px solid var(--dm-primary);
}
.at-empty {
  position: absolute;
  left: 12px;
  top: 15px;
  color: var(--dm-text-3);
  white-space: nowrap;
  pointer-events: none;
}
/* 平移手势中不允许浏览器文本选择，取消或松手恢复正常操作。 */
.at-scroll--panning,
.at-scroll--panning .at-track {
  cursor: grabbing;
  user-select: none;
}
.at-action-dot,
.at-object-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dm-primary);
}
.at-object-dot {
  background: var(--dm-success);
}
.at-zoom {
  min-width: 38px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
/* 操作区可以换行，轨道依然用自己的滚动条展示完整范围。 */
@media (max-width: 1300px) {
  .at-legend {
    display: none;
  }
}
</style>
