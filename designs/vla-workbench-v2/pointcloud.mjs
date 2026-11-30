import { clampAnnotationZoom } from "../../src/constants/annotation-zoom.ts";

const initialScale = 5.2;

/** Orthographic projection of source LiDAR coordinates; no camera extrinsics or ego pose are inferred. */
export function projectPoint(x, y, z, yaw, pitch, scale) {
  const u = x * Math.cos(yaw) - y * Math.sin(yaw),
    depth = x * Math.sin(yaw) + y * Math.cos(yaw);
  return {
    x: u * scale,
    y: (depth * Math.sin(pitch) - z * Math.cos(pitch)) * scale,
  };
}
/** Render actual sampled PCD points. Pointer gestures only change the view, never annotation state. */
export function createPointCloudViewer(canvas) {
  const ctx = canvas?.getContext("2d");
  if (!ctx) return { setFrame() {}, command() {} };
  let active = true;
  let points = null,
    frame = -1,
    request = 0,
    yaw = -0.8,
    pitch = 0.75,
    scale = initialScale,
    color = "height",
    grid = true,
    ground = true,
    drag = null,
    density = 1;
  const cache = new Map();
  const status = document.querySelector("#lidar-status");
  const colors = Array.from(
    { length: 32 },
    (_, i) => `hsl(${210 - i * 5} 76% ${48 + i * 0.6}%)`,
  );
  const intensity = Array.from(
    { length: 32 },
    (_, i) => `hsl(190 25% ${25 + i * 2}%)`,
  );
  function draw() {
    if (!active) return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0e1724";
    ctx.fillRect(0, 0, w, h);
    const unit = scale * Math.min(w / 700, h / 290),
      cx = w * 0.5,
      cy = h * 0.55;
    const line = (a, b, stroke) => {
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(cx + a.x, cy + a.y);
      ctx.lineTo(cx + b.x, cy + b.y);
      ctx.stroke();
    };
    if (grid) {
      ctx.lineWidth = 0.6;
      for (let n = -60; n <= 60; n += 10) {
        line(
          projectPoint(n, -60, 0, yaw, pitch, unit),
          projectPoint(n, 60, 0, yaw, pitch, unit),
          "#254057",
        );
        line(
          projectPoint(-60, n, 0, yaw, pitch, unit),
          projectPoint(60, n, 0, yaw, pitch, unit),
          "#254057",
        );
      }
    }
    if (points) {
      for (let i = 0; i < points.length; i += 4 * density) {
        const x = points[i],
          y = points[i + 1],
          z = points[i + 2];
        if (!ground && z < 0.15) continue;
        const p = projectPoint(x, y, z, yaw, pitch, unit);
        const px = cx + p.x,
          py = cy + p.y;
        if (px < 0 || py < 0 || px > w || py > h) continue;
        const c = Math.max(
          0,
          Math.min(
            31,
            Math.floor(color === "height" ? (z + 1.5) * 4 : points[i + 3] / 8),
          ),
        );
        ctx.fillStyle = (color === "height" ? colors : intensity)[c];
        ctx.fillRect(px, py, z > 1 ? 1.8 : 1.2, z > 1 ? 1.8 : 1.2);
      }
    }
    ctx.strokeStyle = "#b7d2e5";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '10px "Microsoft YaHei",sans-serif';
    ctx.fillStyle = "#92aabd";
    ctx.fillText("LiDAR 原点", cx + 9, cy - 7);
    const origin = { x: -cx + 32, y: -cy + h - 28 };
    const axes = [
      ["X", 15, 0, 0, "#ff8d88"],
      ["Y", 0, 15, 0, "#72dba3"],
      ["Z", 0, 0, 15, "#78b5ff"],
    ];
    for (const [name, x, y, z, c] of axes) {
      const p = projectPoint(x, y, z, yaw, pitch, 1.5);
      line(origin, { x: origin.x + p.x, y: origin.y + p.y }, c);
      ctx.fillStyle = c;
      ctx.fillText(name, 32 + p.x, h - 28 + p.y);
    }
    document.querySelector("#lidar-zoom").textContent =
      Math.round((scale / initialScale) * 100) + "%";
  }
  async function setFrame(next) {
    if (next === frame) return;
    frame = next;
    const id = ++request;
    status.textContent = `帧 ${next} · 读取中`;
    try {
      if (cache.has(next)) points = cache.get(next);
      else {
        const key =
          window.VLA_DEMO_FRAME_PATHS?.[next] ??
          `assets/points-${String(next).padStart(2, "0")}.bin`;
        let bytes;
        if (window.VLA_POINT_CLOUDS?.[key]) {
          const raw = atob(window.VLA_POINT_CLOUDS[key]);
          bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)).buffer;
        } else {
          const response = await fetch(key);
          if (!response.ok) throw new Error("点云读取失败");
          bytes = await response.arrayBuffer();
        }
        if (id !== request) return;
        points = new Float32Array(bytes);
        cache.set(next, points);
      }
      if (id !== request) return;
      status.textContent = `帧 ${next} · ${(points.length / 4).toLocaleString()} 点`;
      canvas.dataset.frame = String(next);
      canvas.dataset.points = String(points.length / 4);
      draw();
    } catch (error) {
      if (id !== request) return;
      points = null;
      status.textContent = `点云不可用：${error.message}`;
      draw();
    }
  }
  function command(name, value) {
    // Different samples reuse frame indices; cancel previous reads and clear their cache.
    if (name === "invalidate") {
      cache.clear();
      points = null;
      frame = -1;
      request++;
      return;
    }

    if (name === "active") {
      active = value;
      if (active) draw();
      return;
    }
    if (name === "view") {
      pitch = value === "top" ? Math.PI / 2 : 0.75;
      yaw = value === "top" ? 0 : -0.8;
    }
    if (name === "reset") {
      yaw = -0.8;
      pitch = 0.75;
      scale = initialScale;
    }
    if (name === "color") color = value;
    if (name === "grid") grid = value;
    if (name === "ground") ground = value;
    if (name === "density") density = Number(value);
    draw();
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (!active || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, yaw, pitch };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!active || !drag) return;
    yaw = drag.yaw + (e.clientX - drag.x) * 0.008;
    pitch = Math.max(
      0.06,
      Math.min(Math.PI / 2, drag.pitch + (e.clientY - drag.y) * 0.006),
    );
    draw();
  });
  const end = () => {
    drag = null;
    canvas.style.cursor = "grab";
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!active) return;
      e.preventDefault();
      scale =
        initialScale *
        clampAnnotationZoom((scale / initialScale) * Math.exp(-e.deltaY * 0.001));
      draw();
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    if (!active) return;
    if (e.key === "ArrowLeft") yaw -= 0.12;
    else if (e.key === "ArrowRight") yaw += 0.12;
    else if (e.key === "ArrowUp") pitch = Math.min(Math.PI / 2, pitch + 0.1);
    else if (e.key === "ArrowDown") pitch = Math.max(0.06, pitch - 0.1);
    else if (e.key === "+" || e.key === "=")
      scale = initialScale * clampAnnotationZoom((scale / initialScale) * 1.12);
    else if (e.key === "-")
      scale = initialScale * clampAnnotationZoom(scale / initialScale / 1.12);
    else return;
    e.preventDefault();
    e.stopPropagation();
    draw();
  });
  if (typeof ResizeObserver !== "undefined")
    new ResizeObserver(draw).observe(canvas);
  window.addEventListener("resize", draw);
  draw();
  return { setFrame, command };
}
