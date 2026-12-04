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
  LeftOutlined,
  MinusOutlined,
  PlusOutlined,
  RightOutlined,
  ScissorOutlined,
  StepBackwardOutlined,
  StepForwardOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons-vue";
import {
  detectTimelineGaps,
  type TimelineGap,
} from "@/api/embodied-annotation-workbench/ai-segmentation";
import type {
  ActionSegment,
  EmbodiedVideo,
  GripperSamplePoint,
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
  gripperSeries?: GripperSamplePoint[];
  openVocabulary?: boolean;
  aiLoading?: boolean;
  aiProgressText?: string;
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
  target: [id: string];
  update: [id: string, patch: Partial<ActionSegment>];
  fillGap: [gap: TimelineGap];
  aiPreCut: [];
  snapGaps: [];
  copy: [];
  remove: [];
}>();
const { t } = useI18n();
const key = "embodiedWorkbench.nextUi.timeline.";
const scroll = ref<HTMLElement | null>(null);
const viewportWidth = ref(650);
const scrollLeft = ref(0);
const zoom = ref(100);
const panning = ref(false);
const scrubbing = ref(false);
const dragResize = ref<{
  id: string;
  field: "startMs" | "endMs";
  startMs: number;
  endMs: number;
} | null>(null);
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
let resizeSession: {
  id: string;
  field: "startMs" | "endMs";
  track: HTMLElement;
  pointerId: number;
  minStart: number;
  maxEnd: number;
  fixedStart: number;
  fixedEnd: number;
} | null = null;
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
const playheadCaption = computed(
  () =>
    `${t(`${key}frameTick`, { value: currentFrame.value })} · ${formatTime(props.currentMs)}`,
);
// 为播放头标记和完整读数在当前可视区内预留空间。
const playheadOnLeft = computed(() => {
  const visibleEnd = scrollLeft.value + viewportWidth.value - labelWidth;
  const ratio = Math.max(0, Math.min(1, props.currentMs / axisDuration.value));
  const position = ratio * axisWidth.value;
  return visibleEnd - position < 126;
});
const ticks = computed(() => {
  const end = frameMode.value ? lastFrame.value : props.durationMs;
  const fps = Math.max(1, Math.round(props.fps));
  const step = frameMode.value ? Math.max(1, Math.round(fps / 5)) : 1000;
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
  props.actions.map((action) => {
    const activePreview =
      dragResize.value?.id === action.id ? dragResize.value : null;
    const startMs = activePreview ? activePreview.startMs : action.startMs;
    const endMs = activePreview ? activePreview.endMs : action.endMs;
    const displayLabel = props.openVocabulary
      ? action.verb || action.label || action.code
      : action.label || action.code;
    return {
      id: action.id,
      label: displayLabel,
      ai: action.source === "ai",
      failed: action.qualityStatus === "failed",
      skip: action.qualityStatus === "skip" || action.status === "已跳过",
      className: [
        "at-segment",
        {
          "at-segment--selected": action.id === props.actionId,
          "at-segment--ai": action.source === "ai",
          "at-segment--failed": action.qualityStatus === "failed",
          "at-segment--skip":
            action.qualityStatus === "skip" || action.status === "已跳过",
        },
      ],
      selected: action.id === props.actionId,
      title: t(`${key}segment`, {
        id: action.code,
        label: displayLabel,
        start: formatTime(startMs),
        end: formatTime(endMs),
      }),
      style: {
        ...positionStyle(startMs),
        width: `${(Math.max(0, Math.min(props.durationMs, endMs) - Math.max(0, startMs)) / axisDuration.value) * 100}%`,
      },
    };
  }),
);
/** 未覆盖时间空白块（仅秒级开放/多动作视图渲染），便于直接点选补全间隙。 */
const timelineGaps = computed(() => {
  if (!props.openVocabulary || frameMode.value || !props.actions.length) {
    return [];
  }
  return detectTimelineGaps(props.actions, props.durationMs, 150).map(
    (gap) => ({
      ...gap,
      style: {
        ...positionStyle(gap.startMs),
        width: `${((gap.endMs - gap.startMs) / axisDuration.value) * 100}%`,
      },
      label: t(`${key}gapLabel`, {
        duration: ((gap.endMs - gap.startMs) / 1000).toFixed(1),
      }),
      title: t(`${key}fillGap`, {
        start: formatTime(gap.startMs),
        end: formatTime(gap.endMs),
      }),
    }),
  );
});
const hasGripper = computed(() => (props.gripperSeries?.length ?? 0) > 1);
/** 线性插值当前时刻左右夹爪开合度，供轨道标签实时显示。 */
const currentGripperReading = computed(() => {
  const series = props.gripperSeries;
  if (!series || !series.length) return null;
  const ms = props.currentMs;
  const sorted = [...series].sort((a, b) => a.timeMs - b.timeMs);
  if (ms <= sorted[0]!.timeMs) return sorted[0]!;
  if (ms >= sorted[sorted.length - 1]!.timeMs)
    return sorted[sorted.length - 1]!;
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1]!;
    const curr = sorted[i]!;
    if (ms <= curr.timeMs) {
      const span = Math.max(1, curr.timeMs - prev.timeMs);
      const ratio = (ms - prev.timeMs) / span;
      return {
        timeMs: ms,
        left: prev.left + (curr.left - prev.left) * ratio,
        right: prev.right + (curr.right - prev.right) * ratio,
      };
    }
  }
  return sorted[sorted.length - 1]!;
});
const gripperSvgPaths = computed(() => {
  const series = props.gripperSeries;
  if (!series || series.length < 2) return { left: "", right: "" };
  const sorted = [...series].sort((a, b) => a.timeMs - b.timeMs);
  const toPoint = (timeMs: number, val: number) => {
    const x = Math.max(
      0,
      Math.min(1000, (timeMs / Math.max(1, axisDuration.value)) * 1000),
    );
    const y = Math.max(3, Math.min(33, 33 - val * 28));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  return {
    left: sorted.map((p) => toPoint(p.timeMs, p.left)).join(" "),
    right: sorted.map((p) => toPoint(p.timeMs, p.right)).join(" "),
  };
});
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
function handleFillGap(gap: TimelineGap) {
  if (!suppressClick && !props.locked)
    emit("fillGap", { startMs: gap.startMs, endMs: gap.endMs });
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
function computeResizedBoundary(event: PointerEvent): number | null {
  if (!resizeSession) return null;
  const rect = resizeSession.track.getBoundingClientRect();
  if (!rect.width) return null;
  const raw = Math.round(
    ((event.clientX - rect.left) / rect.width) * axisDuration.value,
  );
  const clamped = Math.max(
    resizeSession.minStart,
    Math.min(resizeSession.maxEnd, raw),
  );
  // 靠近相邻动作边缘或首尾 80ms 内自动磁性贴合，减少零碎毫秒间隙。
  if (Math.abs(clamped - resizeSession.minStart) <= 80)
    return resizeSession.minStart;
  if (Math.abs(clamped - resizeSession.maxEnd) <= 80)
    return resizeSession.maxEnd;
  return clamped;
}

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
  if (target instanceof Element) {
    const handle = target.closest<HTMLElement>("[data-resize-id]");
    if (handle && !props.locked && !frameMode.value && scroll.value) {
      const id = handle.dataset.resizeId ?? "";
      const field =
        handle.dataset.resizeField === "endMs" ? "endMs" : "startMs";
      const action = props.actions.find((item) => item.id === id);
      const track = handle.closest<HTMLElement>("[data-seek-track]");
      if (action && track) {
        event.preventDefault();
        event.stopPropagation();
        const others = props.actions
          .filter((item) => item.id !== id)
          .sort((a, b) => a.startMs - b.startMs);
        const minGap = 100;
        const prevNeighbor = [...others]
          .reverse()
          .find((item) => item.endMs <= action.startMs + 2);
        const nextNeighbor = others.find(
          (item) => item.startMs >= action.endMs - 2,
        );
        const minStart =
          field === "startMs"
            ? Math.max(0, prevNeighbor ? prevNeighbor.endMs + 1 : 0)
            : Math.min(props.durationMs, action.startMs + minGap);
        const maxEnd =
          field === "endMs"
            ? Math.min(
                props.durationMs,
                nextNeighbor ? nextNeighbor.startMs - 1 : props.durationMs,
              )
            : Math.max(0, action.endMs - minGap);
        resizeSession = {
          id,
          field,
          track,
          pointerId: event.pointerId,
          minStart,
          maxEnd,
          fixedStart: action.startMs,
          fixedEnd: action.endMs,
        };
        dragResize.value = {
          id,
          field,
          startMs: action.startMs,
          endMs: action.endMs,
        };
        suppressClick = true;
        scroll.value.setPointerCapture?.(event.pointerId);
        return;
      }
    }
  }
  if (target instanceof Element && target.closest(".at-playhead")) {
    const track = target.closest<HTMLElement>("[data-seek-track], .at-ruler");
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
  if (resizeSession && event.pointerId === resizeSession.pointerId) {
    const value = computeResizedBoundary(event);
    if (value !== null && dragResize.value) {
      dragResize.value = {
        ...dragResize.value,
        [resizeSession.field]: value,
      };
      emit("seek", value);
    }
    return;
  }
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
  if (resizeSession && event.pointerId === resizeSession.pointerId) {
    if (event.type === "pointerup" && dragResize.value) {
      const next = dragResize.value;
      if (
        next.endMs > next.startMs &&
        (next.startMs !== resizeSession.fixedStart ||
          next.endMs !== resizeSession.fixedEnd)
      ) {
        emit("update", next.id, {
          startMs: next.startMs,
          endMs: next.endMs,
        });
      }
    }
    resizeSession = null;
    dragResize.value = null;
    if (scroll.value?.hasPointerCapture?.(event.pointerId))
      scroll.value.releasePointerCapture(event.pointerId);
    return;
  }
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
  handleScroll();
}
/** 横移后用可视区右边界确定播放头标签的展开方向。 */
function handleScroll() {
  scrollLeft.value = scroll.value?.scrollLeft ?? 0;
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
        <a-button
          v-if="openVocabulary"
          type="primary"
          ghost
          size="small"
          :loading="aiLoading"
          :disabled="locked || aiLoading"
          :aria-label="t(`${key}aiPreCut`)"
          @click="emit('aiPreCut')"
        >
          <template #icon><ThunderboltOutlined /></template
          >{{ t(`${key}aiPreCut`) }}
        </a-button>
        <a-button
          v-if="openVocabulary"
          size="small"
          :disabled="locked || aiLoading || !actions.length"
          :aria-label="t(`${key}snapGaps`)"
          @click="emit('snapGaps')"
        >
          {{ t(`${key}snapGaps`) }}
        </a-button>
        <a-tag
          v-if="aiLoading && aiProgressText"
          color="processing"
          class="m-0 font-xs"
          aria-live="polite"
        >
          {{ aiProgressText }}
        </a-tag>
      </div>
      <span class="at-legend items-center gap-8 font-xs">
        <i class="at-action-dot" />{{ t(`${key}actions`)
        }}<i class="at-object-dot" />{{ t(`${key}legend`) }}
        <template v-if="hasGripper">
          <i class="at-gripper-dot" />{{ t(`${key}gripperLegend`) }}
        </template>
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
      @scroll.passive="handleScroll"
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
            <div
              class="at-playhead at-playhead--ruler"
              :style="playheadStyle"
              aria-hidden="true"
            >
              <span
                class="at-playhead-caption"
                :class="{ 'at-playhead-caption--left': playheadOnLeft }"
                >{{ playheadCaption }}</span
              >
            </div>
          </div>
        </div>
        <div v-if="hasGripper" class="at-row at-row--gripper">
          <div class="at-label font-sm" :title="t(`${key}gripperTrack`)">
            <span>{{ t(`${key}gripperTrack`) }}</span>
            <span
              v-if="currentGripperReading"
              class="at-gripper-readout font-xxs"
            >
              L:{{ currentGripperReading.left.toFixed(2) }}
            </span>
          </div>
          <div class="at-track at-track--gripper" data-seek-track>
            <div class="at-gripper-card">
              <svg
                class="at-gripper-svg"
                viewBox="0 0 1000 36"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <line
                  x1="0"
                  y1="18"
                  x2="1000"
                  y2="18"
                  stroke="var(--dm-border-2)"
                  stroke-dasharray="3 3"
                  stroke-width="1"
                />
                <polyline
                  v-if="gripperSvgPaths.left"
                  fill="none"
                  stroke="#13c2c2"
                  stroke-width="2"
                  :points="gripperSvgPaths.left"
                />
                <polyline
                  v-if="gripperSvgPaths.right"
                  fill="none"
                  stroke="var(--dm-warning)"
                  stroke-dasharray="4 2"
                  stroke-width="1.6"
                  :points="gripperSvgPaths.right"
                />
              </svg>
            </div>
            <i class="at-playhead" :style="playheadStyle" />
          </div>
        </div>
        <div :class="actionRowClass">
          <div class="at-label font-sm">
            {{ t(`${key}actions`)
            }}<span class="font-xs">{{ actions.length }}</span>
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
              :class="[
                'at-thumbnail-error font-xs',
                { 'at-thumbnail-error--muted': !atlas },
              ]"
              :role="thumbnailsFailed ? 'alert' : undefined"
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
            <template v-else>
              <button
                v-for="gap in timelineGaps"
                :key="`gap-${gap.startMs}-${gap.endMs}`"
                type="button"
                class="at-gap font-xxs"
                :style="gap.style"
                :title="gap.title"
                :aria-label="gap.title"
                :disabled="locked"
                @click="handleFillGap(gap)"
              >
                + {{ gap.label }}
              </button>
              <button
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
                <span
                  v-if="!locked"
                  class="at-handle at-handle--start"
                  :data-resize-id="segment.id"
                  data-resize-field="startMs"
                  :title="t(`${key}resizeStart`)"
                />
                <span class="at-segment-text">{{ segment.label }}</span>
                <span
                  v-if="!locked"
                  class="at-handle at-handle--end"
                  :data-resize-id="segment.id"
                  data-resize-field="endMs"
                  :title="t(`${key}resizeEnd`)"
                />
              </button>
            </template>
            <div
              class="at-playhead"
              :style="playheadStyle"
              role="slider"
              tabindex="0"
              :aria-label="t(`${key}playhead`)"
              :aria-valuemin="0"
              :aria-valuemax="durationMs"
              :aria-valuenow="currentMs"
              :aria-valuetext="playheadCaption"
              @keydown="handlePlayheadKeyboard"
            />
          </div>
        </div>
        <div v-for="row in targetRows" :key="row.id" class="at-row">
          <div class="at-label font-sm" :title="row.title">{{ row.title }}</div>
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
          <div class="at-label font-sm">{{ t(`${key}objects`) }}</div>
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
  min-height: 50px;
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
  top: 24px;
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
.at-thumbnail-error--muted {
  color: var(--dm-text-3);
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
  background: rgb(22 119 255 / 18%);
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
  border: 1px solid var(--dm-border-2);
  border-radius: 4px;
  background: var(--dm-fill-3);
  color: var(--dm-text-2);
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.at-segment--selected {
  border: 2px solid var(--dm-primary);
  background: var(--dm-primary-bg);
  color: var(--dm-primary);
  z-index: 1;
}
.at-segment--ai {
  border-style: dashed;
}
.at-segment--failed {
  box-shadow: inset 0 -2px 0 var(--dm-error);
}
.at-segment--skip {
  border-style: dotted;
}
.at-segment--skip:not(.at-segment--selected) {
  color: var(--dm-text-3);
}
.at-segment-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}
.at-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 6px;
  cursor: ew-resize;
}
.at-handle--start {
  left: 0;
}
.at-handle--end {
  right: 0;
}
.at-handle:hover {
  background: var(--dm-primary-border);
}
.at-gap {
  position: absolute;
  top: 10px;
  height: 28px;
  padding-inline: 4px;
  border: 1px dashed var(--dm-border);
  border-radius: 4px;
  background: transparent;
  color: var(--dm-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.at-gap:hover:not(:disabled) {
  border-color: var(--dm-primary);
  color: var(--dm-primary);
  background: var(--dm-primary-bg);
}
.at-row--gripper {
  min-height: 44px;
}
.at-track--gripper {
  background: var(--dm-bg-container);
  padding: 4px 0;
}
.at-gripper-card {
  position: relative;
  height: 100%;
  min-height: 36px;
  border: 1px solid var(--dm-border-2);
  border-radius: 6px;
  background: var(--dm-bg-container);
  overflow: hidden;
}
.at-gripper-readout {
  margin-left: auto;
  color: var(--dm-text-3);
  font-variant-numeric: tabular-nums;
}
.at-gripper-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
}
.at-gripper-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #13c2c2;
}
/* 稀疏关键帧和图例共用圆形，不表示连续跟踪。 */
.at-keyframe {
  position: absolute;
  top: 18px;
  width: 12px;
  height: 12px;
  padding: 0;
  transform: translateX(-50%);
  border: 1px solid var(--dm-bg-container);
  border-radius: 50%;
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
.at-playhead--ruler::before {
  top: 10px;
}
.at-playhead--ruler::after {
  position: absolute;
  top: 3px;
  left: 50%;
  transform: translateX(-50%);
  border: 7px solid transparent;
  border-top-color: var(--dm-primary);
  content: "";
}
.at-playhead-caption {
  position: absolute;
  top: 2px;
  left: 100%;
  padding-inline: 5px;
  line-height: 18px;
  border-radius: 3px;
  background: var(--dm-primary);
  color: var(--dm-text-bg);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  pointer-events: none;
}
.at-playhead-caption--left {
  right: 100%;
  left: auto;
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
