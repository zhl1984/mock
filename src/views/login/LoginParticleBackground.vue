<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  highlight: number;
}

const canvasRef = ref<HTMLCanvasElement>();
const linkDistance = 150;
const hoverDistance = 200;
const wrapMargin = 10;
let cleanup: (() => void) | undefined;

/** Start an isolated background renderer and return its lifecycle cleanup. */
function mountField(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const hover = window.matchMedia("(hover: hover) and (pointer: fine)");
  let width = 0;
  let height = 0;
  let particles: Particle[] = [];
  let pointer: { x: number; y: number } | undefined;
  let frame = 0;
  let lastTime = 0;

  /** Create a drifting particle at the supplied canvas position. */
  function spawn(x: number, y: number, highlight = 0): Particle {
    const angle = Math.random() * Math.PI * 2;
    return {
      x,
      y,
      vx: Math.cos(angle) * 6,
      vy: Math.sin(angle) * 6,
      radius: 1 + Math.random() * 2,
      highlight,
    };
  }

  /** Draw links behind the blue particles and temporary cyan highlights. */
  function draw() {
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = 1;
    for (let i = 0; i < particles.length; i++) {
      const a = particles[i]!;
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= linkDistance ** 2) continue;
        const alpha = 0.3 * (1 - Math.sqrt(distanceSquared) / linkDistance);
        ctx.strokeStyle = `rgba(96, 165, 250, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    for (const particle of particles) {
      ctx.fillStyle = particle.highlight
        ? `rgba(6, 182, 212, ${0.72 + 0.28 * particle.highlight})`
        : "rgba(37, 99, 235, 0.72)";
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Match the viewport in CSS pixels while capping backing-store resolution. */
  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const density = width < 768 ? 0.6 : 1;
    const count = Math.max(
      12,
      Math.min(240, Math.round((width * height * density) / 10000)),
    );
    particles = Array.from({ length: count }, () =>
      spawn(Math.random() * width, Math.random() * height),
    );
    draw();
  }

  /** Wrap particles just outside the edge so they do not blink in view. */
  function wrap(position: number, size: number) {
    if (position < -wrapMargin) return size + wrapMargin;
    if (position > size + wrapMargin) return -wrapMargin;
    return position;
  }

  /** Use elapsed time so motion stays consistent across refresh rates. */
  function animate(time: number) {
    const elapsed = lastTime ? Math.min((time - lastTime) / 1000, 0.04) : 0;
    lastTime = time;
    for (const particle of particles) {
      if (pointer) {
        const dx = particle.x - pointer.x;
        const dy = particle.y - pointer.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 0.01 && distance < hoverDistance) {
          const impulse = (1 - distance / hoverDistance) * 120 * elapsed;
          particle.x += (dx / distance) * impulse;
          particle.y += (dy / distance) * impulse;
        }
      }
      particle.x = wrap(particle.x + particle.vx * elapsed, width);
      particle.y = wrap(particle.y + particle.vy * elapsed, height);
      particle.highlight = Math.max(0, particle.highlight - elapsed);
    }
    draw();
    frame = requestAnimationFrame(animate);
  }

  /** Pause in a hidden tab and honor changes to the system motion preference. */
  function syncMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    pointer = undefined;
    if (!document.hidden && !motion.matches)
      frame = requestAnimationFrame(animate);
  }

  /** Track fine pointers over the background only. */
  function move(event: PointerEvent) {
    if (!hover.matches || motion.matches) return;
    pointer = { x: event.offsetX, y: event.offsetY };
  }

  /** Release repulsion when the pointer enters the form or leaves the canvas. */
  function leave() {
    pointer = undefined;
  }

  /** A background click adds a small burst without growing the draw cost unbounded. */
  function burst(event: MouseEvent) {
    if (motion.matches) return;
    const x = event.offsetX;
    const y = event.offsetY;
    if (particles.some((point) => Math.hypot(point.x - x, point.y - y) < 12))
      return;
    const added = Array.from({ length: 4 }, () =>
      spawn(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 20, 1),
    );
    const excess = Math.max(0, particles.length + added.length - 280);
    particles.splice(0, excess);
    particles.push(...added);
  }

  resize();
  syncMotion();
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("click", burst);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", syncMotion);
  motion.addEventListener?.("change", syncMotion);

  return () => {
    cancelAnimationFrame(frame);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerleave", leave);
    canvas.removeEventListener("click", burst);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", syncMotion);
    motion.removeEventListener?.("change", syncMotion);
  };
}

onMounted(() => {
  const canvas = canvasRef.value;
  if (!canvas || typeof CanvasRenderingContext2D === "undefined") return;
  const ctx = canvas.getContext("2d");
  if (ctx) cleanup = mountField(canvas, ctx);
});

onBeforeUnmount(() => cleanup?.());
</script>

<template>
  <canvas
    ref="canvasRef"
    class="login-particle-background"
    aria-hidden="true"
  />
</template>

<style scoped>
.login-particle-background {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
</style>
