import reference from "@/mock/annotation/medical-reference.json";
import type { MedicalIntensityFrame } from "@/api/medical-measurement";
import type { ImageAnnotationPoint as Point } from "@/views/image-annotation-workbench/types";
import type { MedicalMeasurement } from "./types";
import { area, intensityStatistics, outline } from "./measurementGeometry";

/** 物理长度使用真实行列间距，不受画布大小或视图缩放影响。 */
export function millimeters(a: Point, b: Point): number {
  return Math.hypot(
    (((a.x - b.x) * reference.width) / 100) * reference.pixelSpacing[1]!,
    (((a.y - b.y) * reference.height) / 100) * reference.pixelSpacing[0]!,
  );
}
/** 标准ROI采用解析面积，任意轮廓用同一物理像素面积换算。 */
export function squareMillimeters(item: MedicalMeasurement): number {
  const [a, b] = item.points;
  if (!a || !b) return 0;
  if (item.tool === "circle") return Math.PI * millimeters(a, b) ** 2;
  const rectangle =
    ((Math.abs((a.x - b.x) * (a.y - b.y)) *
      reference.width *
      reference.height) /
      10000) *
    reference.pixelSpacing[0]! *
    reference.pixelSpacing[1]!;
  if (item.tool === "ellipse") return (Math.PI * rectangle) / 4;
  if (item.tool === "rectangle") return rectangle;
  return (
    area(outline(item)) *
    reference.pixelSpacing[0]! *
    reference.pixelSpacing[1]!
  );
}
/** 参数项、英文、精度和单位逐项匹配参考图，草稿及成图走同一计算。 */
export function measurementLabels(
  item: MedicalMeasurement,
  frame?: MedicalIntensityFrame,
): string[] {
  const [a, b, c, d] = item.points;
  if (!a || !b) return [];
  if (item.tool === "length") return [`${millimeters(a, b).toFixed(1)} mm`];
  if (item.tool === "bidirectional")
    return [
      `L: ${millimeters(a, b).toFixed(1)} mm`,
      ...(c && d ? [`W: ${millimeters(c, d).toFixed(1)} mm`] : []),
    ];
  if (item.tool === "annotation")
    return (item.text ?? "")
      .split("\n")
      .flatMap((line) => line.match(/.{1,22}/gu) ?? [""]);
  const lines = [`Area: ${Math.round(squareMillimeters(item))} mm²`];
  if (item.tool === "circle")
    lines.unshift(`Radius: ${millimeters(a, b).toFixed(1)} mm`);
  // 参考图的样条和智能边缘只展示面积，不增加灰度或周长字段。
  if (item.tool === "spline" || item.tool === "livewire") return lines;
  const stats = frame ? intensityStatistics(item, frame) : undefined;
  // 均值保留参考图中的一位小数精度，整数不补无意义的.0。
  lines.push(
    ...(stats
      ? [
          `Mean: ${Number(stats.mean.toFixed(1))} HU`,
          `Max: ${Math.round(stats.max)} HU`,
          `Min: ${Math.round(stats.min)} HU`,
          `Std Dev: ${Math.round(stats.deviation)} HU`,
        ]
      : ["Mean: — HU", "Max: — HU", "Min: — HU", "Std Dev: — HU"]),
  );
  if (item.tool === "freehand") {
    const points = outline(item);
    const perimeter = points.reduce(
      (sum, point, i) =>
        sum + millimeters(point, points[(i + 1) % points.length]!),
      0,
    );
    lines.push(`Perimeter: ${perimeter.toFixed(1)} mm`);
  }
  return lines;
}
