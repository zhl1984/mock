<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";

const props = defineProps<{
  active: boolean;
}>();

const MATRIX_GLYPHS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789{}[]<>/:;=+-*#@$";
const COLUMN_WIDTH = 16;
const FONT_SIZE = 14;
const STEP_INTERVAL_MS = 38;

const containerRef = ref<HTMLDivElement>();
const canvasRef = ref<HTMLCanvasElement>();

let animationFrameId: number | null = null;
let resizeObserver: ResizeObserver | null = null;
let lastStepTime = 0;
let logicalWidth = 0;
let logicalHeight = 0;
let drops: number[] = [];

/** 按列宽重建字符雨列位置，首帧随机错开高度以立即铺满可视区。 */
function resetColumns(width: number, height: number): void {
  const columnCount = Math.max(1, Math.floor(width / COLUMN_WIDTH));
  const maxRows = Math.max(1, Math.ceil(height / FONT_SIZE));
  drops = Array.from({ length: columnCount }, (_, index) =>
    drops[index] !== undefined
      ? Math.min(drops[index], maxRows + 4)
      : Math.floor(Math.random() * maxRows) - Math.floor(maxRows * 0.4),
  );
}

/** 同步画布像素尺寸与设备像素比，避免高分屏下字符发虚。 */
function syncCanvasSize(): CanvasRenderingContext2D | null {
  const container = containerRef.value;
  const canvas = canvasRef.value;
  if (!container || !canvas) return null;

  const rect = container.getBoundingClientRect();
  logicalWidth = Math.max(1, Math.floor(rect.width));
  logicalHeight = Math.max(1, Math.floor(rect.height));

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetWidth = Math.max(1, Math.floor(logicalWidth * dpr));
  const targetHeight = Math.max(1, Math.floor(logicalHeight * dpr));
  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    resetColumns(logicalWidth, logicalHeight);
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** 绘制单步绿色字符下落轨迹及高亮前导字符。 */
function drawStep(ctx: CanvasRenderingContext2D): void {
  // 半透明深色遮罩逐步衰减历史尾迹，形成黑客帝国字符雨效果。
  ctx.fillStyle = "rgba(11, 17, 24, 0.16)";
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);
  ctx.font = `${FONT_SIZE}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  ctx.textBaseline = "top";

  const glyphCount = MATRIX_GLYPHS.length;
  for (let i = 0; i < drops.length; i++) {
    const row = drops[i] ?? 0;
    const x = i * COLUMN_WIDTH + 2;
    const y = row * FONT_SIZE;

    if (y >= -FONT_SIZE && y <= logicalHeight) {
      const char = MATRIX_GLYPHS.charAt(Math.floor(Math.random() * glyphCount));
      const trailChar = MATRIX_GLYPHS.charAt(
        Math.floor(Math.random() * glyphCount),
      );
      // 先在上一行补绘亮绿色尾迹字符，再在当前行绘制高光绿白前导字符。
      if (row > 0) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = Math.random() > 0.35 ? "#22c55e" : "#4ade80";
        ctx.fillText(trailChar, x, y - FONT_SIZE);
      }
      ctx.shadowColor = "rgba(74, 222, 128, 0.75)";
      ctx.shadowBlur = 6;
      ctx.fillStyle = "#bbf7d0";
      ctx.fillText(char, x, y);
      ctx.shadowBlur = 0;
    }

    // 落出视口底部后按概率错峰重置到顶部继续下落。
    if (y > logicalHeight && Math.random() > 0.965) {
      drops[i] = 0;
    } else {
      drops[i] = row + 1;
    }
  }
}

/** 停止动画帧并释放容器尺寸监听，防止组件销毁后残留回调。 */
function stopOverlay(): void {
  if (animationFrameId !== null) {
    window.cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  drops = [];
  lastStepTime = 0;
}

/** 按目标步长驱动逐帧渲染；系统开启减弱动效时仅绘制静态展示帧。 */
function startOverlay(): void {
  stopOverlay();
  const ctx = syncCanvasSize();
  if (!ctx) return;

  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    for (let step = 0; step < 6; step++) {
      drawStep(ctx);
    }
    return;
  }

  resizeObserver = new ResizeObserver(() => {
    syncCanvasSize();
  });
  if (containerRef.value) {
    resizeObserver.observe(containerRef.value);
  }

  const tick = (timestamp: number): void => {
    if (!props.active) return;
    if (timestamp - lastStepTime >= STEP_INTERVAL_MS) {
      lastStepTime = timestamp;
      const currentCtx = syncCanvasSize();
      if (currentCtx) {
        drawStep(currentCtx);
      }
    }
    animationFrameId = window.requestAnimationFrame(tick);
  };
  animationFrameId = window.requestAnimationFrame(tick);
}

watch(
  () => props.active,
  async (isActive) => {
    if (!isActive) {
      stopOverlay();
      return;
    }
    // 等待 v-if 挂载画布后再初始化上下文与尺寸观测。
    await nextTick();
    if (props.active) {
      startOverlay();
    }
  },
  { immediate: true },
);

onBeforeUnmount(stopOverlay);
</script>

<template>
  <div
    v-if="active"
    ref="containerRef"
    class="prompt-matrix-overlay"
    aria-hidden="true"
  >
    <canvas ref="canvasRef" class="pmo-canvas" />
  </div>
</template>

<style scoped>
/* 覆盖代码区且不拦截事件，聚焦呈现一键优化期间的黑客帝国字符雨视觉反馈。 */
.prompt-matrix-overlay {
  position: absolute;
  inset: 0;
  z-index: 3;
  overflow: hidden;
  pointer-events: none;
  background: rgba(11, 17, 24, 0.72);
}

.pmo-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
