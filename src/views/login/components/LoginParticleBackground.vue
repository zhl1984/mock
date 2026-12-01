<script lang="ts">
// 模块注册跨组件实例缓存，避免重复注册。
let registration: Promise<void> | undefined;
</script>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import {
  tsParticles,
  type Container,
  type ISourceOptions,
} from "@tsparticles/engine";
import { loadHexColorPlugin } from "@tsparticles/plugin-hex-color";
import { loadBaseMover } from "@tsparticles/move-base";
import { loadCircleShape } from "@tsparticles/shape-circle";
import { loadColorUpdater } from "@tsparticles/updater-color";
import { loadOpacityUpdater } from "@tsparticles/updater-opacity";
import { loadOutModesUpdater } from "@tsparticles/updater-out-modes";
import { loadSizeUpdater } from "@tsparticles/updater-size";
import { loadExternalRepulseInteraction } from "@tsparticles/interaction-external-repulse";
import { loadParticlesLinksInteraction } from "@tsparticles/interaction-particles-links";

const host = ref<HTMLDivElement>();
let container: Container | undefined;
let motionQuery: MediaQueryList | undefined;
let disposed = false;
let resizeTimer: ReturnType<typeof setTimeout> | undefined;
let revision = 0;
// 串行启动避免旧异步实例与新实例复用同一个画布。
let initialization = Promise.resolve();

/** 仅注册本背景需要的模块。 */
function registerModules(): Promise<void> {
  registration ??= Promise.all([
    // 十六进制颜色必须注册解析器，否则粒子有实例但无可绘制颜色。
    loadHexColorPlugin(tsParticles, false),
    loadBaseMover(tsParticles, false),
    loadCircleShape(tsParticles, false),
    loadColorUpdater(tsParticles, false),
    loadOpacityUpdater(tsParticles, false),
    loadSizeUpdater(tsParticles, false),
    loadOutModesUpdater(tsParticles, false),
    loadExternalRepulseInteraction(tsParticles, false),
    loadParticlesLinksInteraction(tsParticles, false),
  ]).then(() => undefined);
  return registration;
}

/** 系统偏好控制静态模式，触屏不启用悬浮。 */
function createOptions(reducedMotion: boolean): ISourceOptions {
  return {
    fullScreen: { enable: false },
    // 固定画布密度，避免高分屏成倍增加绘制成本。
    detectRetina: false,
    fpsLimit: 45,
    // 静态模式只手动绘制一帧，恢复可见时也不启动循环。
    autoPlay: !reducedMotion,
    pauseOnBlur: !reducedMotion,
    pauseOnOutsideViewport: !reducedMotion,
    interactivity: {
      // 装饰层通过窗口检测鼠标，不截获表单操作。
      detectsOn: "window",
      events: {
        onHover: {
          enable: !reducedMotion && matchMedia("(hover: hover)").matches,
          mode: "repulse",
        },
        onClick: { enable: false },
      },
      modes: {
        repulse: { distance: 150, speed: 0.35, factor: 8, maxSpeed: 2 },
      },
    },
    particles: {
      // 按参考分辨率控制密度，大屏仍限制粒子总数。
      number: {
        value: 180,
        limit: { value: 320, mode: "wait" },
        density: { enable: true, width: 1920, height: 1080 },
      },
      color: { value: "#5687f5" },
      shape: { type: "circle" },
      opacity: { value: { min: 0.4, max: 0.8 } },
      size: { value: { min: 1.8, max: 3.2 } },
      // 连线随距离衰减，维持轻量背景而不干扰表单。
      links: {
        enable: true,
        distance: 155,
        color: "#91bbff",
        opacity: 0.48,
        width: 1,
      },
      move: {
        enable: !reducedMotion,
        speed: { min: 0.15, max: 0.45 },
        direction: "none",
        random: true,
        straight: false,
        outModes: { default: "out" },
      },
    },
    // 小屏固定更少粒子，避免面积密度导致完全没有连线。
    responsive: [
      {
        maxWidth: 640,
        options: {
          particles: {
            number: { value: 35, density: { enable: false } },
            links: { distance: 110 },
          },
        },
      },
    ],
  };
}

/** 偏好变化后重建画面，序号隔离迟到任务。 */
function handleMotionChange(): Promise<void> {
  const current = ++revision;
  container?.destroy();
  container = undefined;
  initialization = initialization.then(async () => {
    try {
      await registerModules();
      // 等待期间可能已卸载或切换偏好。
      if (disposed || current !== revision || !host.value) return;
      const reducedMotion = motionQuery?.matches ?? false;
      const loaded = await tsParticles.load({
        element: host.value,
        options: createOptions(reducedMotion),
      });
      if (disposed || current !== revision) {
        loaded?.destroy();
        return;
      }
      container = loaded;
      // 静态模式先暂停再安排单帧绘制。
      if (reducedMotion && container) {
        container.pause();
        container.draw(true);
      }
    } catch (error: unknown) {
      // 装饰失败记录诊断信息，不阻断登录。
      console.error("Login particle background initialization failed", error);
    }
  });
  return initialization;
}

/** 仅背景点击补充粒子，沿用引擎密度上限且不设置生命周期。 */
function handleBackgroundClick(event: MouseEvent): void {
  // 表单整块排除，避免输入、切换模式和提交时触发背景效果。
  if (motionQuery?.matches || !container || !(event.target instanceof Element))
    return;
  if (
    !event.target.closest(".login-page") ||
    event.target.closest(".form-panel, .login-footer")
  )
    return;
  const bounds = host.value?.getBoundingClientRect();
  // 固定 1 倍像素密度，窗口坐标转换为画布局部坐标即可。
  const quantity = Math.min(5, 320 - container.particles.count);
  if (quantity <= 0) return;
  container.particles.push(quantity, {
    position: {
      x: event.clientX - (bounds?.left ?? 0),
      y: event.clientY - (bounds?.top ?? 0),
    },
    clicking: false,
    inside: true,
  });
}

/** 静态画布缩放后重建并补绘，避免清空尺寸后保持空白。 */
function handleResize(): void {
  if (!motionQuery?.matches) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    void handleMotionChange();
  }, 600);
}

onMounted(() => {
  motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  motionQuery.addEventListener("change", handleMotionChange);
  window.addEventListener("resize", handleResize);
  window.addEventListener("click", handleBackgroundClick);
  void handleMotionChange();
});
onUnmounted(() => {
  disposed = true;
  clearTimeout(resizeTimer);
  window.removeEventListener("resize", handleResize);
  window.removeEventListener("click", handleBackgroundClick);
  revision += 1;
  motionQuery?.removeEventListener("change", handleMotionChange);
  container?.destroy();
});
</script>

<template>
  <div ref="host" class="login-particle-background" aria-hidden="true"></div>
</template>

<style scoped lang="less">
/* 仅作为装饰层；鼠标由窗口监听，表单操作穿透。 */
.login-particle-background {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
</style>
