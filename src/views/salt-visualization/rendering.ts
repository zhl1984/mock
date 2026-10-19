import {
  pointColor,
  activeSelection,
  candidateColor,
  darkCandidateColor,
} from "./colors";
import {
  sampleById,
  samples,
  type Circle,
  type ClipSample,
  type RoundSnapshot,
} from "./model";
import { connectedCircles, unionArcs } from "./geometry";
import { isCovered } from "./selectors";
import type { DimensionLabel } from "./labels";
export interface Camera {
  x: number;
  y: number;
  zoom: number;
}
export interface RenderOptions {
  width: number;
  height: number;
  camera: Camera;
  rows: ClipSample[];
  snapshot: RoundSnapshot;
  previous: RoundSnapshot;
  progress: number;
  activeId: string | null;
  showCircles: boolean;
  showContours: boolean;
  labels: boolean;
  stopped?: boolean;
  completed?: boolean;
  reduced: boolean;
  dark: boolean;
  labelColors?: Map<string, string>;
  clusterLabels?: DimensionLabel[];
  time: number;
}
export interface CoverageLayer {
  bitmap: HTMLCanvasElement;
  arcs: ReturnType<typeof unionArcs>;
  groups: Circle[][];
  counts: number[];
}
/** 只在轮次几何改变时建立透明并集位图与精确边界，呼吸不重新计算。 */
export function createCoverageLayer(
  snapshot: RoundSnapshot,
  includeCounts = true,
): CoverageLayer {
  const groups = connectedCircles(snapshot.coverageCircles),
    circles = groups.flat();
  const bitmap = document.createElement("canvas");
  bitmap.width = 1200;
  bitmap.height = 800;
  const context = bitmap.getContext("2d")!;
  context.translate(600, 400);
  context.fillStyle = "#27bda5";
  circles.forEach((c) => {
    context.beginPath();
    context.arc(c.x, c.y, c.radius2D, 0, Math.PI * 2);
    context.fill();
  });
  return {
    bitmap,
    arcs: unionArcs(circles),
    groups,
    counts: includeCounts
      ? groups.map((group) => samples.filter((s) => isCovered(s, group)).length)
      : [],
  };
}
/** 唯一世界到屏幕转换，点与覆盖图层共用。 */
export function project(
  point: { x: number; y: number },
  width: number,
  height: number,
  camera: Camera,
) {
  const scale = Math.min(width / 1150, height / 680) * camera.zoom;
  return {
    x: width / 2 + (point.x - camera.x) * scale,
    y: height / 2 + (point.y - camera.y) * scale,
    scale,
  };
}
const completedBitmaps = new WeakMap<CoverageLayer, HTMLCanvasElement>();
/** 复用覆盖掩膜统一着色，避免半透明圆叠加产生深色斑块。 */
function completedBitmap(layer: CoverageLayer) {
  const cached = completedBitmaps.get(layer);
  if (cached) return cached;
  const bitmap = document.createElement("canvas");
  bitmap.width = layer.bitmap.width;
  bitmap.height = layer.bitmap.height;
  const ctx = bitmap.getContext("2d")!;
  ctx.drawImage(layer.bitmap, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "#8ec5ff";
  ctx.fillRect(0, 0, bitmap.width, bitmap.height);
  completedBitmaps.set(layer, bitmap);
  return bitmap;
}
/** 绘制一份圆并集：位图一次合成避免重叠加深，暴露圆弧包含孔洞边界。 */
function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: CoverageLayer,
  alpha: number,
  scale: number,
  completed = false,
) {
  ctx.globalAlpha = alpha * (completed ? 0.16 : 0.09);
  ctx.drawImage(completed ? completedBitmap(layer) : layer.bitmap, -600, -400);
  ctx.globalAlpha = alpha * (completed ? 0.65 : 0.9);
  ctx.strokeStyle = completed ? "#8ec5ff" : "#32e6c2";
  ctx.lineWidth = 1 / scale;
  ctx.beginPath();
  layer.arcs.forEach((arc) => {
    ctx.moveTo(
      arc.circle.x + Math.cos(arc.start) * arc.circle.radius2D,
      arc.circle.y + Math.sin(arc.start) * arc.circle.radius2D,
    );
    ctx.arc(
      arc.circle.x,
      arc.circle.y,
      arc.circle.radius2D,
      arc.start,
      arc.end,
    );
  });
  ctx.stroke();
}
/** 单帧Canvas绘制；仅圆插值和装饰脉冲随时间变，点坐标与统计不变。 */
export function render(
  ctx: CanvasRenderingContext2D,
  o: RenderOptions,
  layer: CoverageLayer,
  oldLayer: CoverageLayer,
  transitionLayer?: CoverageLayer,
) {
  const { width, height, camera } = o;
  ctx.clearRect(0, 0, width, height);
  const origin = project({ x: 0, y: 0 }, width, height, camera),
    scale = origin.scale;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.scale(scale, scale);
  if (o.showContours && !o.stopped) {
    if (transitionLayer) {
      drawLayer(ctx, transitionLayer, 1, scale);
    } else {
      if (o.progress < 1) drawLayer(ctx, oldLayer, 1 - o.progress, scale);
      drawLayer(ctx, layer, o.progress, scale, o.completed);
    }
  }
  const previous = new Map(
    o.previous.coverageCircles.map((c) => [c.sampleId, c]),
  );
  const next = new Map(o.snapshot.coverageCircles.map((c) => [c.sampleId, c]));
  const allIds = new Set([...previous.keys(), ...next.keys()]);
  const newIds = new Set(
      o.stopped || o.completed ? [] : o.snapshot.newlySelectedIds,
    ),
    visible = new Set(o.rows.map((s) => s.id));
  if (o.showCircles && !o.stopped && !o.completed)
    for (const id of allIds) {
      const old = previous.get(id),
        current = next.get(id),
        c = current ?? old!;
      const radius =
        (old?.radius2D ?? 0) * (1 - o.progress) +
        (current?.radius2D ?? 0) * o.progress;
      if (radius <= 0) continue;
      const fresh = newIds.has(id),
        outside = !visible.has(id);
      ctx.globalAlpha = outside ? 0.13 : fresh ? 0.65 : 0.24;
      ctx.strokeStyle = fresh ? "#e88732" : "#8b9bb0";
      ctx.lineWidth = 1 / scale;
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (outside) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = "#64748b";
        ctx.fillRect(c.x - 2 / scale, c.y - 2 / scale, 4 / scale, 4 / scale);
      }
    }
  const annotated = new Set(o.stopped ? [] : o.snapshot.annotatedIds);
  // 先画候选，再画历史入选点，避免轮次颜色被后绘制的灰点遮挡。
  const orderedRows = [
    ...o.rows.filter((sample) => !annotated.has(sample.id)),
    ...o.rows.filter(
      (sample) => annotated.has(sample.id) && !newIds.has(sample.id),
    ),
  ];
  for (const sample of orderedRows) {
    const labelTint =
      o.stopped || (o.completed && annotated.has(sample.id))
        ? undefined
        : o.labelColors?.get(sample.id);
    ctx.fillStyle =
      labelTint ??
      (annotated.has(sample.id)
        ? pointColor(sample, o.snapshot)
        : o.dark
          ? darkCandidateColor
          : candidateColor);
    // 不透明同色重叠不会累积亮度，避免密集点形成光斑。
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(
      sample.x,
      sample.y,
      (annotated.has(sample.id) ? (o.completed ? 2.4 : 4) : 1.8) / scale,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    if (annotated.has(sample.id) && !o.completed) {
      ctx.strokeStyle = labelTint ?? pointColor(sample, o.snapshot);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1 / scale;
      ctx.beginPath();
      ctx.moveTo(sample.x - 3 / scale, sample.y);
      ctx.lineTo(sample.x + 3 / scale, sample.y);
      ctx.moveTo(sample.x, sample.y - 3 / scale);
      ctx.lineTo(sample.x, sample.y + 3 / scale);
      ctx.stroke();
    }
  }
  // 高价值点置于普通点之上，中心与外晕均为填充，无描边。
  for (const sample of o.rows) {
    if (!newIds.has(sample.id)) continue;
    // 连续时间驱动整轮呼吸，不依赖轮次过渡进度；轻微错相避免同步闪烁。
    const phase = (Number(sample.id.slice(-6)) % 7) * 0.35;
    const pulse = o.reduced
      ? 1
      : (Math.sin((o.time / 3600) * Math.PI * 2 + phase) + 1) / 2;
    ctx.fillStyle = activeSelection.halo;
    ctx.globalAlpha = (0.12 + pulse * 0.1) * o.progress;
    ctx.beginPath();
    // 使用世界坐标覆盖半径，光晕峰值与真实圆域一致，并随相机缩放。
    const coverageRadius = next.get(sample.id)?.radius2D ?? 0;
    const breathRadius = coverageRadius * (0.72 + pulse * 0.28);
    ctx.arc(sample.x, sample.y, breathRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = activeSelection.color;
    ctx.globalAlpha = o.progress;
    ctx.beginPath();
    ctx.arc(sample.x, sample.y, 6 / scale, 0, Math.PI * 2);
    ctx.fill();
    // 加号使用固定屏幕尺寸与白色笔画，缩放时保持清晰居中。
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.4 / scale;
    ctx.beginPath();
    ctx.moveTo(sample.x - 2.6 / scale, sample.y);
    ctx.lineTo(sample.x + 2.6 / scale, sample.y);
    ctx.moveTo(sample.x, sample.y - 2.6 / scale);
    ctx.lineTo(sample.x, sample.y + 2.6 / scale);
    ctx.stroke();
  }
  if (o.activeId) {
    const active = sampleById.get(o.activeId);
    if (active) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.5 / scale;
      ctx.beginPath();
      ctx.rect(
        active.x - 7 / scale,
        active.y - 7 / scale,
        14 / scale,
        14 / scale,
      );
      ctx.stroke();
      ctx.strokeStyle = "#1677ff";
      ctx.lineWidth = 2 / scale;
      ctx.beginPath();
      ctx.rect(
        active.x - 9 / scale,
        active.y - 9 / scale,
        18 / scale,
        18 / scale,
      );
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  if (o.labels) {
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const placed: { x: number; y: number; width: number }[] = [];
    for (const label of o.clusterLabels ?? []) {
      const p = project(label, width, height, camera);
      const labelWidth = ctx.measureText(label.value).width;
      // 相近质心的文字在屏幕坐标中上下避让，样本位置保持不变。
      let y = p.y;
      for (let step = 0; step < 12; step++) {
        y =
          p.y +
          (step === 0 ? 0 : Math.ceil(step / 2) * 24 * (step % 2 ? -1 : 1));
        if (
          !placed.some(
            (other) =>
              Math.abs(other.x - p.x) < (other.width + labelWidth) / 2 + 12 &&
              Math.abs(other.y - y) < 22,
          )
        )
          break;
      }
      placed.push({ x: p.x, y, width: labelWidth });
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeStyle = o.dark ? "#0d131e" : "#f4f7fb";
      ctx.strokeText(label.value, p.x, y);
      ctx.fillStyle = label.color;
      ctx.fillText(label.value, p.x, y);
    }
  }
}
