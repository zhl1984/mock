<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch,
} from "vue";
import {
  PlusOutlined,
  MinusOutlined,
  AimOutlined,
} from "@ant-design/icons-vue";
import text from "@/locales/messages/salt";
import {
  sampleById,
  snapshots,
  type ClipSample,
  type Dimension,
  type RoundSnapshot,
} from "../model";
import {
  createCoverageLayer,
  project,
  render,
  type Camera,
} from "../rendering";
import { dimensionLabels } from "../labels";
import { interpolateCoverage } from "../motion";
const props = defineProps<{
  rows: ClipSample[];
  labelColors: Map<string, string>;
  stopped: boolean;
  completed: boolean;
  labelDimension: Dimension | "all";
  snapshot: RoundSnapshot;
  target: number;
  activeId: string | null;
  covered: Set<string>;
  circles: boolean;
  contours: boolean;
  labels: boolean;
  reduced: boolean;
  dark: boolean;
}>();
const clusterLabels = computed(() =>
  dimensionLabels(props.rows, props.labelDimension),
);
const emit = defineEmits<{ select: [id: string | null] }>();
const root = ref<HTMLDivElement>(),
  canvas = ref<HTMLCanvasElement>();
const size = reactive({ width: 0, height: 0 }),
  camera = reactive<Camera>({ x: 0, y: 0, zoom: 1 });
const active = computed(() =>
  props.activeId ? sampleById.get(props.activeId) : undefined,
);
const anchor = computed(() =>
  active.value
    ? project(active.value, size.width, size.height, camera)
    : undefined,
);
let observer: ResizeObserver | undefined,
  raf = 0;
let previous = props.snapshot,
  renderTarget = snapshots[props.target]!,
  started = 0;
let transitionStep = -1;
let transitionLayer: ReturnType<typeof createCoverageLayer> | undefined;
const layers = new Map<number, ReturnType<typeof createCoverageLayer>>();
/** 轮次几何缓存，纯相机和呼吸变化复用同一结果。 */
function layer(snapshot: RoundSnapshot) {
  let found = layers.get(snapshot.round);
  if (!found) {
    found = createCoverageLayer(snapshot);
    layers.set(snapshot.round, found);
  }
  return found;
}
/** 重置只改变相机，保留筛选、轮次与选中。 */
function reset() {
  camera.x = 0;
  camera.y = 0;
  camera.zoom = 1;
}
/** 围绕指定屏幕位置缩放，保持鼠标下的世界位置稳定。 */
function zoom(factor: number, x = size.width / 2, y = size.height / 2) {
  const before = project({ x: 0, y: 0 }, size.width, size.height, camera).scale;
  const next = Math.max(0.55, Math.min(6, camera.zoom * factor));
  camera.x += ((x - size.width / 2) / before) * (1 - camera.zoom / next);
  camera.y += ((y - size.height / 2) / before) * (1 - camera.zoom / next);
  camera.zoom = next;
}
/** 阻止浏览器滚动，仅缩放图形视口。 */
function wheel(event: WheelEvent) {
  event.preventDefault();
  const rect = canvas.value!.getBoundingClientRect();
  zoom(
    Math.exp(-event.deltaY * 0.0015),
    event.clientX - rect.left,
    event.clientY - rect.top,
  );
}
let drag:
  | { x: number; y: number; cx: number; cy: number; moved: boolean }
  | undefined;
/** 捕获指针，拖动后不触发选中。 */
function down(event: PointerEvent) {
  if (event.button !== 0) return;
  canvas.value?.setPointerCapture(event.pointerId);
  drag = {
    x: event.clientX,
    y: event.clientY,
    cx: camera.x,
    cy: camera.y,
    moved: false,
  };
}
/** 平移使用同一相机比例，命中距离保持屏幕像素。 */
function move(event: PointerEvent) {
  if (!drag) return;
  const dx = event.clientX - drag.x,
    dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) > 4) drag.moved = true;
  const scale = project({ x: 0, y: 0 }, size.width, size.height, camera).scale;
  camera.x = drag.cx - dx / scale;
  camera.y = drag.cy - dy / scale;
}
/** 仅当前筛选点可命中，空白点击清除查看。 */
function up(event: PointerEvent) {
  if (!drag) return;
  const moved = drag.moved;
  drag = undefined;
  if (moved) return;
  const rect = canvas.value!.getBoundingClientRect();
  let nearest: ClipSample | undefined,
    best = 11;
  for (const sample of props.rows) {
    const p = project(sample, size.width, size.height, camera);
    const d = Math.hypot(
      p.x - event.clientX + rect.left,
      p.y - event.clientY + rect.top,
    );
    if (d < best) {
      best = d;
      nearest = sample;
    }
  }
  emit("select", nearest?.id ?? null);
}
/** 取消手势不产生点击。 */
function cancel() {
  drag = undefined;
}
/** 列表选择离屏样本时，仅平移，不改变缩放。 */
function focusActive() {
  const point = anchor.value;
  if (
    active.value &&
    point &&
    (point.x < 35 ||
      point.x > size.width - 35 ||
      point.y < 35 ||
      point.y > size.height - 35)
  ) {
    camera.x = active.value.x;
    camera.y = active.value.y;
  }
}
watch(() => props.activeId, focusActive);
watch(
  () => props.target,
  () => {
    previous = props.snapshot;
    renderTarget = snapshots[props.target]!;
    started = performance.now();
    transitionStep = -1;
    transitionLayer = undefined;
  },
);
let lastFrame = 0;
let sampledFrames = 0,
  sampledStart = 0,
  drawTotal = 0;
/** 开发模式只暴露渲染观测值到DOM属性，正式构建不展示诊断UI。 */
function recordFrame(start: number, end: number) {
  if (!import.meta.env.DEV || !canvas.value) return;
  if (!sampledStart) sampledStart = start;
  sampledFrames++;
  drawTotal += end - start;
  if (!canvas.value.dataset.readyMs)
    canvas.value.dataset.readyMs = start.toFixed(1);
  if (end - sampledStart >= 2000) {
    canvas.value.dataset.fps = (
      (sampledFrames * 1000) /
      (end - sampledStart)
    ).toFixed(1);
    canvas.value.dataset.drawMs = (drawTotal / sampledFrames).toFixed(2);
    sampledFrames = 0;
    drawTotal = 0;
    sampledStart = end;
  }
}
/** 单个RAF协调所有圆呼吸；限制到约60fps，后台无需绘制。 */
function frame(time: number) {
  raf = requestAnimationFrame(frame);
  if (document.hidden || time - lastFrame < 16) return;
  lastFrame = time;
  const ctx = canvas.value?.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const linear = props.reduced ? 1 : Math.min(1, (time - started) / 720);
  const progress = linear * linear * (3 - 2 * linear);
  // 只在切换期按24个时间片更新几何；稳定轮次继续复用缓存，避免呼吸触发并集计算。
  if (props.contours && progress < 1 && previous !== renderTarget) {
    const step = Math.round(progress * 24);
    if (step !== transitionStep) {
      transitionStep = step;
      transitionLayer = createCoverageLayer(
        {
          ...renderTarget,
          coverageCircles: interpolateCoverage(
            previous.coverageCircles,
            renderTarget.coverageCircles,
            step / 24,
          ),
        },
        false,
      );
    }
  } else {
    transitionLayer = undefined;
  }
  const drawStart = performance.now();
  render(
    ctx,
    {
      ...size,
      camera,
      rows: props.rows,
      snapshot: renderTarget,
      previous,
      progress,
      activeId: props.activeId,
      showCircles: props.circles,
      showContours: props.contours,
      labels: props.labels,
      reduced: props.reduced,
      dark: props.dark,
      labelColors: props.labelColors,
      stopped: props.stopped,
      completed: props.completed,
      clusterLabels: clusterLabels.value,
      time,
    },
    layer(renderTarget),
    layer(previous),
    transitionLayer,
  );
  recordFrame(drawStart, performance.now());
}
onMounted(() => {
  observer = new ResizeObserver((entries) => {
    const rect = entries[0]!.contentRect;
    size.width = rect.width;
    size.height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.value!.width = Math.round(rect.width * dpr);
    canvas.value!.height = Math.round(rect.height * dpr);
  });
  observer.observe(root.value!);
  raf = requestAnimationFrame(frame);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  cancelAnimationFrame(raf);
  layers.clear();
});
defineExpose({ reset });
</script>
<template>
  <div class="salt-canvas">
    <div ref="root" class="sc-viewport">
      <canvas
        ref="canvas"
        :aria-label="text.map"
        @wheel="wheel"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="cancel"
      />
    </div>
    <slot />
    <div v-if="!rows.length" class="sc-empty">
      <strong>{{ text.empty }}</strong
      ><span>{{ text.emptyHint }}</span>
    </div>
    <div class="sc-zoom">
      <slot name="tools" />
      <a-tooltip :title="text.reset" placement="top" color="#000">
        <a-button type="text" :aria-label="text.reset" @click="reset"
          ><AimOutlined
        /></a-button>
      </a-tooltip>
      <a-tooltip title="缩小" placement="top" color="#000">
        <a-button type="text" aria-label="缩小" @click="zoom(0.8)"
          ><MinusOutlined
        /></a-button>
      </a-tooltip>
      <a-tooltip title="放大" placement="top" color="#000">
        <a-button type="text" aria-label="放大" @click="zoom(1.25)"
          ><PlusOutlined
        /></a-button>
      </a-tooltip>
    </div>
  </div>
</template>
<style scoped>
.salt-canvas {
  position: relative;
  flex: 1;
  min-height: 160px;
  overflow: hidden;
  background: var(--salt-panel);
}
.sc-viewport {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.salt-canvas canvas {
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
  cursor: crosshair;
}
.salt-canvas canvas:active {
  cursor: grabbing;
}
.sc-zoom {
  position: absolute;
  right: 80px;
  bottom: 128px;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.sc-zoom .ant-btn {
  height: 30px;
  width: 30px;
  background: transparent;
  border: 1px solid var(--salt-tool-border);
  border-radius: 5px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--salt-muted);
  transition:
    background-color 160ms,
    border-color 160ms,
    color 160ms;
}
.sc-zoom .ant-btn:hover {
  background: #000;
  border-color: #000;
  color: #fff;
}
.sc-zoom :deep(.anticon) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
}
.sc-zoom :deep(svg) {
  display: block;
}
.sc-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  pointer-events: none;
  color: var(--salt-muted);
}
.sc-empty span {
  font-size: 0.12rem;
  color: var(--salt-secondary);
}
</style>
