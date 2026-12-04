import type { ImageAnnotationPoint } from "./types";

/** 两个内侧点只能沿相应端点向外的射线移动，保留非零切线。 */
export const minimumGuideHandleScale = 0.01;

/** 编辑与存储共用倍率校验，旧引导线使用默认的两个倍率。 */
export function isGuideHandleScales(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every(
      (scale) =>
        typeof scale === "number" &&
        Number.isFinite(scale) &&
        scale >= minimumGuideHandleScale,
    )
  );
}

/** 绘制和命中共用第一版的单段三次贝塞尔曲线。 */
export function guideLinePath(points: ImageAnnotationPoint[]): string {
  const [start, a, b, end] = points;
  return start && a && b && end
    ? `M ${start.x},${start.y} C ${a.x},${a.y} ${b.x},${b.y} ${end.x},${end.y}`
    : "";
}

/** 在同一条曲线上采样，为方向箭头和对象包围框提供位置。 */
export function sampleGuideLine(
  points: ImageAnnotationPoint[],
): ImageAnnotationPoint[] {
  const [start, a, b, end] = points;
  if (!start || !a || !b || !end) return [];
  return Array.from({ length: 129 }, (_, index) => {
    const t = index / 128;
    const u = 1 - t;
    return {
      x:
        u ** 3 * start.x +
        3 * u ** 2 * t * a.x +
        3 * u * t ** 2 * b.x +
        t ** 3 * end.x,
      y:
        u ** 3 * start.y +
        3 * u ** 2 * t * a.y +
        3 * u * t ** 2 * b.y +
        t ** 3 * end.y,
    };
  });
}
