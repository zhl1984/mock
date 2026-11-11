import type { ImageAnnotationPoint as Point } from "@/views/image-annotation-workbench/types";
import type { MedicalMeasurement, MedicalMeasurementTool } from "./types";
import type { MedicalIntensityFrame } from "@/api/medical-measurement";

export const MEASUREMENT_TOOLS: MedicalMeasurementTool[] = [
  "length",
  "bidirectional",
  "annotation",
  "ellipse",
  "rectangle",
  "circle",
  "freehand",
  "spline",
  "livewire",
];
export const MEASUREMENT_IMAGE_SIZE = 512;

/** 图形及统计始终用图像像素坐标，独立于浏览器缩放和平移。 */
export function pixel(point: Point): Point {
  return { x: point.x * 5.12, y: point.y * 5.12 };
}
/** 像素距离供命中与退化校验；显示长度在参数模块使用物理标定换算。 */
export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y) * 5.12;
}
/** 约束拖动点到影像边界，防止ROI统计读取越界。 */
export function clampPoint(point: Point): Point {
  return {
    x: Math.max(0, Math.min(100, point.x)),
    y: Math.max(0, Math.min(100, point.y)),
  };
}
/** 闭合Catmull-Rom曲线采样，控制点保留为用户可编辑的原始点。 */
export function splinePoints(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const output: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[(i - 1 + points.length) % points.length]!;
    const b = points[i]!;
    const c = points[(i + 1) % points.length]!;
    const d = points[(i + 2) % points.length]!;
    for (let step = 0; step < 12; step++) {
      const t = step / 12;
      const coordinate = (key: "x" | "y") =>
        0.5 *
        (2 * b[key] +
          (-a[key] + c[key]) * t +
          (2 * a[key] - 5 * b[key] + 4 * c[key] - d[key]) * t * t +
          (-a[key] + 3 * b[key] - 3 * c[key] + d[key]) * t * t * t);
      output.push(clampPoint({ x: coordinate("x"), y: coordinate("y") }));
    }
  }
  return output;
}
/** ROI均派生为闭合边界，圆与椭圆用均匀采样供绘制及像素统计复用。 */
export function outline(measurement: MedicalMeasurement): Point[] {
  const [a, b] = measurement.points;
  if (!a || !b) return measurement.points;
  if (measurement.tool === "spline") return splinePoints(measurement.points);
  if (measurement.tool === "rectangle")
    return [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }];
  if (measurement.tool === "ellipse" || measurement.tool === "circle") {
    const circle = measurement.tool === "circle";
    const cx = circle ? a.x : (a.x + b.x) / 2;
    const cy = circle ? a.y : (a.y + b.y) / 2;
    const radius = Math.hypot(b.x - a.x, b.y - a.y);
    const rx = circle ? radius : Math.abs(b.x - a.x) / 2;
    const ry = circle ? radius : Math.abs(b.y - a.y) / 2;
    return Array.from({ length: 96 }, (_, i) => ({
      x: cx + rx * Math.cos((i * Math.PI) / 48),
      y: cy + ry * Math.sin((i * Math.PI) / 48),
    }));
  }
  return measurement.points;
}
/** 区域工具与线段/文字分离，拖动草稿也能使用同一ROI统计。 */
export function isRoi(tool: MedicalMeasurementTool): boolean {
  return !["length", "bidirectional", "annotation"].includes(tool);
}
/** 鞋带公式计算任意闭合轮廓面积（px²）。 */
export function area(points: Point[]): number {
  return (
    (Math.abs(
      points.reduce((sum, point, i) => {
        const next = points[(i + 1) % points.length]!;
        return sum + point.x * next.y - next.x * point.y;
      }, 0),
    ) *
      5.12 *
      5.12) /
    2
  );
}
/** 输入及保存共用约束；线允许水平/竖直，不以包围框面积误拒绝。 */
export function validMeasurement(value: unknown): value is MedicalMeasurement {
  if (!value || typeof value !== "object") return false;
  const item = value as MedicalMeasurement;
  if (
    !MEASUREMENT_TOOLS.includes(item.tool) ||
    !Array.isArray(item.points) ||
    item.points.length > 12000 ||
    (item.text !== undefined &&
      (typeof item.text !== "string" || item.text.length > 500))
  )
    return false;
  if (
    !item.points.every(
      (p) =>
        p &&
        Number.isFinite(p.x) &&
        Number.isFinite(p.y) &&
        p.x >= 0 &&
        p.x <= 100 &&
        p.y >= 0 &&
        p.y <= 100,
    )
  )
    return false;
  // 旧测量没有位置字段仍有效，已保存位置必须是影像内的有限坐标。
  if (item.labelPosition !== undefined) {
    const p = item.labelPosition;
    if (
      !p ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      p.x < 0 ||
      p.x > 100 ||
      p.y < 0 ||
      p.y > 100
    )
      return false;
  }
  const count = item.points.length;
  if (item.tool === "bidirectional")
    return (
      count === 4 &&
      distance(item.points[0]!, item.points[1]!) >= 1 &&
      distance(item.points[2]!, item.points[3]!) >= 1
    );
  if (["freehand", "spline", "livewire"].includes(item.tool))
    return count >= 3 && area(outline(item)) >= 1;
  if (count !== 2 || distance(item.points[0]!, item.points[1]!) < 1)
    return false;
  if (item.tool === "annotation") return Boolean(item.text?.trim());
  const boundary = outline(item);
  return (
    !isRoi(item.tool) ||
    (area(boundary) >= 1 &&
      boundary.every((p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100))
  );
}
/** 序列化路径为SVG图像像素坐标，直线使用独立线段而非闭合。 */
export function measurementPath(item: MedicalMeasurement): string {
  const points = (isRoi(item.tool) ? outline(item) : item.points).map(pixel);
  if (!points.length) return "";
  if (item.tool === "bidirectional")
    return `M${points[0]!.x},${points[0]!.y} L${points[1]!.x},${points[1]!.y}${points[3] ? ` M${points[2]!.x},${points[2]!.y} L${points[3].x},${points[3].y}` : ""}`;
  return (
    points.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ") +
    (isRoi(item.tool) && points.length >= 3 ? " Z" : "")
  );
}
/** 测量整体平移限制所有控制点，保持原形状与相对位置。 */
export function translateMeasurement(
  item: MedicalMeasurement,
  delta: Point,
): MedicalMeasurement {
  const boundary = outline(item);
  const dx = Math.max(
    -Math.min(...boundary.map((p) => p.x)),
    Math.min(100 - Math.max(...boundary.map((p) => p.x)), delta.x),
  );
  const dy = Math.max(
    -Math.min(...boundary.map((p) => p.y)),
    Math.min(100 - Math.max(...boundary.map((p) => p.y)), delta.y),
  );
  return {
    ...item,
    points: item.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    ...(item.labelPosition
      ? {
          labelPosition: clampPoint({
            x: item.labelPosition.x + dx,
            y: item.labelPosition.y + dy,
          }),
        }
      : {}),
  };
}

export interface GrayStatistics {
  mean: number;
  min: number;
  max: number;
  deviation: number;
  count: number;
}
/** 扫描线按轮廓内部像素统计，避免拖动时每个像素反复遍历全部边界。 */
function roiStatistics(
  item: MedicalMeasurement,
  width: number,
  height: number,
  sample: (index: number) => number,
): GrayStatistics | undefined {
  const boundary = outline(item).map(pixel);
  if (!isRoi(item.tool) || boundary.length < 3) return undefined;
  const xs = boundary.map((p) => p.x),
    ys = boundary.map((p) => p.y);
  const left = Math.max(0, Math.floor(Math.min(...xs))),
    right = Math.min(width - 1, Math.ceil(Math.max(...xs)));
  const top = Math.max(0, Math.floor(Math.min(...ys))),
    bottom = Math.min(height - 1, Math.ceil(Math.max(...ys)));
  let sum = 0,
    square = 0,
    min = Infinity,
    max = -Infinity,
    count = 0;
  for (let y = top; y <= bottom; y++) {
    const intersections: number[] = [];
    const centerY = y + 0.5;
    for (let i = 0, j = boundary.length - 1; i < boundary.length; j = i++) {
      const a = boundary[i]!,
        b = boundary[j]!;
      if (a.y > centerY !== b.y > centerY)
        intersections.push(a.x + ((centerY - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    intersections.sort((a, b) => a - b);
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      const start = Math.max(left, Math.ceil(intersections[i]! - 0.5));
      const end = Math.min(right, Math.ceil(intersections[i + 1]! - 0.5) - 1);
      for (let x = start; x <= end; x++) {
        const gray = sample(y * width + x);
        count++;
        sum += gray;
        square += gray * gray;
        min = Math.min(min, gray);
        max = Math.max(max, gray);
      }
    }
  }
  return count
    ? {
        mean: sum / count,
        min,
        max,
        deviation: Math.sqrt(Math.max(0, square / count - (sum / count) ** 2)),
        count,
      }
    : undefined;
}

/** JPEG灰度仍供独立灰度测试使用，界面HU统计走原始强度帧。 */
export function grayStatistics(
  item: MedicalMeasurement,
  image: ImageData,
): GrayStatistics | undefined {
  return roiStatistics(item, image.width, image.height, (index) =>
    Math.round(
      image.data[index * 4]! * 0.299 +
        image.data[index * 4 + 1]! * 0.587 +
        image.data[index * 4 + 2]! * 0.114,
    ),
  );
}

/** 原DICOM已按Slope/Intercept转换的HU数据，包含负值和超过255的强度。 */
export function intensityStatistics(
  item: MedicalMeasurement,
  image: MedicalIntensityFrame,
): GrayStatistics | undefined {
  return roiStatistics(
    item,
    image.width,
    image.height,
    (index) => image.values[index]!,
  );
}
