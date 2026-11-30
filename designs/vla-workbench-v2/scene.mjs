import { createPointCloudViewer } from "./pointcloud.mjs";
import { clampAnnotationZoom } from "../../src/constants/annotation-zoom.ts";

const initialScale = 8.5;
/** A semantic scene demonstration: imported demo boxes plus explicitly illustrative road/ego/plan layers. */
export function createSceneViewer(canvas, onSelect) {
  const raw = createPointCloudViewer(canvas);
  const ctx = canvas?.getContext("2d");
  if (!ctx) return raw;
  let active = "semantic",
    points = null,
    objects = [],
    yaw = -1.57,
    pitch = 0.66,
    scale = initialScale,
    drag = null,
    frame = 6,
    selected = null;
  const layers = { objects: true, boxes: true, trajectory: true, points: true };
  const hitboxes = [];
  raw.command("active", false);
  const status = document.querySelector("#lidar-status");
  function project(x, y, z = 0) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const u = x * Math.cos(yaw) - y * Math.sin(yaw),
      v = x * Math.sin(yaw) + y * Math.cos(yaw);
    if (pitch > 1.4) {
      const unit = Math.min(w / 30, h / 46) * (scale / initialScale);
      return {
        x: w * 0.5 + (u + 2.5) * unit,
        y: h * 0.52 + v * unit - z * 0.12 * unit,
      };
    }
    const depth = Math.max(3, 38 - v),
      focal = h * 2.7 * (scale / initialScale),
      height = 6.2 + (pitch - 0.66) * 12;
    return {
      x: w * 0.5 + ((u + 2.5) * focal) / depth,
      y: h * 0.12 + ((height - z) * focal) / depth,
    };
  }
  const polygon = (vertices, fill, stroke) => {
    ctx.beginPath();
    vertices.forEach((v, i) => {
      const p = project(...v);
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    });
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  };
  function line(vertices, color, width = 1, dash = []) {
    ctx.beginPath();
    vertices.forEach((v, i) => {
      const p = project(...v);
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function boxVertices(x, y, z, l, w, h, angle = 0) {
    return [-1, 1].flatMap((dz) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([dx, dy]) => [
        x + ((dx * l) / 2) * Math.cos(angle) - ((dy * w) / 2) * Math.sin(angle),
        y + ((dx * l) / 2) * Math.sin(angle) + ((dy * w) / 2) * Math.cos(angle),
        z + (dz * h) / 2,
      ]),
    );
  }
  function cuboid(x, y, z, l, w, h, colors, angle = 0) {
    const p = boxVertices(x, y, z, l, w, h, angle);
    polygon([p[0], p[1], p[5], p[4]], colors[1]);
    polygon([p[1], p[2], p[6], p[5]], colors[2]);
    polygon([p[3], p[0], p[4], p[7]], colors[2]);
    polygon([p[4], p[5], p[6], p[7]], colors[0]);
    return p;
  }
  function label(text, x, y, z, color) {
    const p = project(x, y, z);
    ctx.font = '600 10px "Microsoft YaHei",sans-serif';
    const width = ctx.measureText(text).width + 12;
    ctx.fillStyle = color;
    ctx.fillRect(p.x - width / 2, p.y - 20, width, 18);
    ctx.fillStyle = "#fff";
    ctx.fillText(text, p.x - width / 2 + 6, p.y - 7);
  }
  function entity(o, ego = false) {
    const c = o.center3D,
      size = o.size3D,
      angle = o.rotation3D.z;
    const ped = o.classType === "Pedestrian";
    const color = ego ? "#1677ff" : ped ? "#faad14" : "#13b5c5";
    if (layers.objects) {
      if (ped) {
        const head = project(c.x, c.y, 1.55),
          torso = project(c.x, c.y, 0.95);
        line(
          [
            [c.x - 0.2, c.y, 0.15],
            [c.x, c.y, 0.8],
            [c.x + 0.18, c.y, 0.1],
          ],
          "#364c59",
          3,
        );
        line(
          [
            [c.x - 0.32, c.y, 1.1],
            [c.x, c.y, 0.85],
            [c.x + 0.28, c.y, 1.18],
          ],
          "#405968",
          3,
        );
        ctx.fillStyle = "#344b58";
        ctx.fillRect(torso.x - 4, torso.y - 9, 8, 16);
        ctx.beginPath();
        ctx.arc(head.x, head.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const palette = ego
          ? ["#3889e9", "#1559b2", "#1b6fd1"]
          : ["#b6d4df", "#779baa", "#91b7c5"];
        cuboid(c.x, c.y, 0.48, size.x, size.y, 0.8, palette, angle);
        cuboid(
          c.x + 0.1 * Math.cos(angle),
          c.y + 0.1 * Math.sin(angle),
          1.1,
          size.x * 0.52,
          size.y * 0.87,
          0.6,
          ego
            ? ["#64a7f0", "#163d68", "#234b6d"]
            : ["#c4dce5", "#35556a", "#547787"],
          angle,
        );
        for (const dx of [-0.31, 0.31])
          for (const dy of [-0.47, 0.47]) {
            const x =
                c.x +
                dx * size.x * Math.cos(angle) -
                dy * size.y * Math.sin(angle),
              y =
                c.y +
                dx * size.x * Math.sin(angle) +
                dy * size.y * Math.cos(angle);
            cuboid(
              x,
              y,
              0.23,
              0.65,
              0.22,
              0.48,
              ["#344453", "#273744", "#273744"],
              angle,
            );
          }
      }
    }
    if (layers.boxes) {
      const p = boxVertices(
        c.x,
        c.y,
        size.z / 2,
        size.x + 0.2,
        size.y + 0.2,
        size.z + 0.2,
        angle,
      );
      ctx.lineWidth = selected === o.trackId ? 2.5 : 1.4;
      for (let k = 0; k < 4; k++) {
        line([p[k], p[(k + 1) % 4]], color, ctx.lineWidth);
        line([p[k + 4], p[((k + 1) % 4) + 4]], color, ctx.lineWidth);
        line([p[k], p[k + 4]], color, ctx.lineWidth);
      }
    }
    const name = ego
      ? "自车"
      : ped
        ? "PED-003"
        : o.trackId === "track-car-a"
          ? "VEH-001"
          : "VEH-002";
    label(name, c.x, c.y, size.z + 0.65, color);
    const p = project(c.x, c.y, 0.8);
    hitboxes.push({ x: p.x, y: p.y, id: o.trackId, object: o });
  }
  function draw() {
    if (active !== "semantic") return;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#f7f9fb";
    ctx.fillRect(0, 0, w, h);
    hitboxes.length = 0;
    polygon(
      [
        [-28, -8, 0],
        [42, -8, 0],
        [42, 8, 0],
        [-28, 8, 0],
      ],
      "#e9eef2",
    );
    polygon(
      [
        [-28, -6, 0],
        [42, -6, 0],
        [42, 6, 0],
        [-28, 6, 0],
      ],
      "#dce4ea",
    );
    for (const y of [-6, 6]) {
      line(
        [
          [-28, y, 0.02],
          [42, y, 0.02],
        ],
        "#fff",
        2.5,
      );
      line(
        [
          [-28, y + Math.sign(y) * 0.35, 0.03],
          [42, y + Math.sign(y) * 0.35, 0.03],
        ],
        "#c2ced7",
        1.2,
      );
    }
    for (const x of Array.from({ length: 17 }, (_, i) => -26 + i * 4))
      line(
        [
          [x, 0, 0.02],
          [x + 2, 0, 0.02],
        ],
        "#fff",
        2,
      );
    for (let y = -5.8; y < 5.8; y += 1.15)
      polygon(
        [
          [5, y, 0.04],
          [8, y, 0.04],
          [8, y + 0.55, 0.04],
          [5, y + 0.55, 0.04],
        ],
        "#f9fbfc",
      );
    if (layers.points && points) {
      for (let i = 0; i < points.length; i += 4) {
        const x = points[i],
          y = points[i + 1],
          z = points[i + 2];
        if (Math.abs(y) < 6 && z < 0.25) continue;
        const p = project(x, y, z);
        if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
        ctx.fillStyle = z > 0.3 ? "#8095a9a0" : "#a7b6c780";
        ctx.fillRect(p.x, p.y, z > 0.3 ? 1.4 : 1, z > 0.3 ? 1.4 : 1);
      }
    }
    if (layers.trajectory) {
      const path = [];
      for (let x = -15; x <= 24; x += 1.5)
        path.push([x, -2.5 + Math.sin((x + 15) / 15) * 0.32, 0.12]);
      line(path, "#1677ff", 2, [3, 4]);
      for (let i = 0; i < path.length; i += 2) {
        const p = project(...path[i]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = "#1677ff";
        ctx.fill();
      }
    }
    const ego = {
      trackId: "ego",
      classType: "Car",
      center3D: { x: -16, y: -2.5, z: 0.8 },
      size3D: { x: 4.5, y: 1.9, z: 1.65 },
      rotation3D: { z: 0 },
    };
    [...objects, ego]
      .sort((a, b) => b.center3D.x - a.center3D.x)
      .forEach((o) => entity(o, o.trackId === "ego"));
    ctx.font = '10px "Microsoft YaHei",sans-serif';
    ctx.fillStyle = "#94a3b3";
    ctx.fillText("三维场景示例 · 道路 / 规划路径为示意", 12, h - 12);
    status.textContent = `场景示例 · 观察组 ${frame}`;
    document.querySelector("#lidar-zoom").textContent =
      Math.round((scale / initialScale) * 100) + "%";
    document.querySelector("#lidar-legend")?.setAttribute("hidden", "");
  }
  async function load() {
    try {
      let p = window.VLA_POINT_CLOUDS?.["assets/semantic-background.bin"];
      if (p) {
        const bytes = Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
        points = new Float32Array(bytes.buffer);
      } else {
        const r = await fetch("assets/semantic-background.bin");
        if (!r.ok) throw new Error("场景背景读取失败");
        points = new Float32Array(await r.arrayBuffer());
      }
      let annotations = window.VLA_SCENE_DATA;
      if (!annotations) {
        const r = await fetch("assets/scene-annotations.json");
        if (!r.ok) throw new Error("场景标注读取失败");
        annotations = await r.json();
      }
      objects = annotations.objectsMap["frame-01"];
      draw();
    } catch (error) {
      status.textContent = error.message;
    }
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (active !== "semantic" || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, yaw, pitch };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (active !== "semantic" || !drag) return;
    yaw = drag.yaw + (e.clientX - drag.x) * 0.008;
    pitch = Math.max(
      0.15,
      Math.min(1.57, drag.pitch + (e.clientY - drag.y) * 0.006),
    );
    draw();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (active !== "semantic" || !drag) return;
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 5) {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left,
        y = e.clientY - rect.top;
      const hit = hitboxes
        .filter((p) => Math.hypot(x - p.x, y - p.y) < 40)
        .sort(
          (a, b) => Math.hypot(x - a.x, y - a.y) - Math.hypot(x - b.x, y - b.y),
        )[0];
      if (hit) {
        selected = hit.id;
        onSelect(hit.object);
      }
    }
    drag = null;
    draw();
  });
  canvas.addEventListener("pointercancel", () => (drag = null));
  canvas.addEventListener(
    "wheel",
    (e) => {
      if (active !== "semantic") return;
      e.preventDefault();
      scale =
        initialScale *
        clampAnnotationZoom((scale / initialScale) * Math.exp(-e.deltaY * 0.001));
      draw();
    },
    { passive: false },
  );
  canvas.addEventListener("keydown", (e) => {
    if (active !== "semantic") return;
    if (e.key === "ArrowLeft") yaw -= 0.12;
    else if (e.key === "ArrowRight") yaw += 0.12;
    else if (e.key === "ArrowUp") pitch = Math.min(1.57, pitch + 0.1);
    else if (e.key === "ArrowDown") pitch = Math.max(0.15, pitch - 0.1);
    else return;
    e.preventDefault();
    e.stopPropagation();
    draw();
  });
  if (typeof ResizeObserver !== "undefined")
    new ResizeObserver(draw).observe(canvas);
  window.addEventListener("resize", draw);
  load();
  return {
    setFrame(next) {
      frame = next;
      canvas.dataset.frame = String(next);
      if (active === "raw") raw.setFrame(next);
      else draw();
    },
    command(name, value) {
      if (name === "invalidate") {
        raw.command(name, value);
        return;
      }

      if (name === "mode") {
        active = value;
        document.querySelector("#lidar-panel").dataset.mode = value;
        raw.command("active", value === "raw");
        document.querySelector(".scene-layers").hidden = value === "raw";
        document.querySelector("#lidar-color").hidden = value !== "raw";
        document.querySelector(".lidar-legend").hidden = value !== "raw";
        if (value === "raw") raw.setFrame(frame);
        else draw();
        return;
      }
      if (name === "layer") {
        layers[value.key] = value.checked;
        draw();
        return;
      }
      if (active === "raw") {
        raw.command(name, value);
        return;
      }
      if (name === "view") {
        document
          .querySelector('[data-action="lidar-top"]')
          .classList.toggle("selected", value === "top");
        document
          .querySelector('[data-action="lidar-perspective"]')
          .classList.toggle("selected", value !== "top");
        pitch = value === "top" ? 1.57 : 0.66;
        yaw = -1.57;
      }
      if (name === "reset") {
        yaw = -1.57;
        pitch = 0.66;
        scale = initialScale;
      }
      draw();
    },
  };
}
