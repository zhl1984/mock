import type { ImageAnnotationPoint as Point } from "@/views/image-annotation-workbench/types";
import type { MedicalMeasurement } from "./types";

/** 长径两端确定中心和方向，短径自动生成且始终垂直、居中并留在影像内。 */
export function perpendicularAxes(
  a: Point,
  b: Point,
  shortLength?: number,
): Point[] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const nx = length ? -(b.y - a.y) / length : 0;
  const ny = length ? (b.x - a.x) / length : 1;
  // 两侧取更近边界，避免靠近影像边缘时自动短径越界。
  const limitX = nx
    ? Math.min(center.x, 100 - center.x) / Math.abs(nx)
    : Infinity;
  const limitY = ny
    ? Math.min(center.y, 100 - center.y) / Math.abs(ny)
    : Infinity;
  const half = Math.max(
    0,
    Math.min((shortLength ?? (length * 2) / 3) / 2, length / 2, limitX, limitY),
  );
  return [
    a,
    b,
    { x: center.x - nx * half, y: center.y - ny * half },
    { x: center.x + nx * half, y: center.y + ny * half },
  ];
}

/** 沿某一方向到图像边界的可用长度，两侧分别计算以支持不对称短径。 */
function boundaryLimit(center: Point, direction: Point): number {
  const x = direction.x
    ? (direction.x > 0 ? 100 - center.x : center.x) / Math.abs(direction.x)
    : Infinity;
  const y = direction.y
    ? (direction.y > 0 ? 100 - center.y : center.y) / Math.abs(direction.y)
    : Infinity;
  return Math.min(x, y);
}

/** 长径带动短径旋转但保留两侧长度；短径只移动被拖端点，另一端完全固定。 */
export function editDiameter(
  item: MedicalMeasurement,
  handle: number,
  point: Point,
): MedicalMeasurement {
  const [a, b, c, d] = item.points;
  if (!a || !b) return item;
  if (handle < 2) {
    const start = handle === 0 ? point : a,
      end = handle === 1 ? point : b;
    const next = perpendicularAxes(start, end);
    if (!c || !d) return { ...item, points: next };
    const center = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const oldCenter = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    const nx = length ? -(end.y - start.y) / length : 0;
    const ny = length ? (end.x - start.x) / length : 1;
    const halves = [
      Math.hypot(c.x - oldCenter.x, c.y - oldCenter.y),
      Math.hypot(d.x - oldCenter.x, d.y - oldCenter.y),
    ];
    const width = halves[0]! + halves[1]!;
    // 长径变短时按同一比例限制总宽，避免把独立调整的短径重新居中。
    const scale = width ? Math.min(1, length / width) : 1;
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1;
      const direction = { x: nx * sign, y: ny * sign };
      const half = Math.min(
        halves[i]! * scale,
        boundaryLimit(center, direction),
      );
      next[i + 2] = {
        x: center.x + direction.x * half,
        y: center.y + direction.y * half,
      };
    }
    return { ...item, points: next };
  }
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (!length || !c || !d || handle > 3) return item;
  const nx = -(b.y - a.y) / length,
    ny = (b.x - a.x) / length;
  const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const sign = handle === 2 ? -1 : 1;
  const direction = { x: nx * sign, y: ny * sign };
  const fixed = handle === 2 ? d : c;
  const fixedHalf = Math.hypot(fixed.x - center.x, fixed.y - center.y);
  const projected =
    (point.x - center.x) * direction.x + (point.y - center.y) * direction.y;
  // 端点沿原侧垂线移动，不穿过交点；对侧坐标不参与重算。
  const half = Math.max(
    0,
    Math.min(projected, length - fixedHalf, boundaryLimit(center, direction)),
  );
  const moved = {
    x: center.x + direction.x * half,
    y: center.y + direction.y * half,
  };
  return {
    ...item,
    points: item.points.map((p, i) => (i === handle ? moved : p)),
  };
}
