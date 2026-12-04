import { rectangleCorners } from "./cuboid";
import type { ImageAnnotationPoint, ImageAnnotationResult } from "./types";

type Rectangle = Pick<
  ImageAnnotationResult,
  "x" | "y" | "width" | "height" | "rotation"
>;

/** 在等比例图像像素中旋转位移，再转回画布百分比。 */
export function rotateRectangleOffset(
  point: ImageAnnotationPoint,
  degrees: number,
  aspect: number,
): ImageAnnotationPoint {
  const radians = (degrees * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  return {
    x: point.x * cos - (point.y * sin) / aspect,
    y: point.x * aspect * sin + point.y * cos,
  };
}

/** 围绕矩形中心旋转一个图像坐标。 */
export function rotateRectanglePoint(
  box: Rectangle,
  point: ImageAnnotationPoint,
  aspect: number,
): ImageAnnotationPoint {
  if (!box.rotation) return point;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const offset = rotateRectangleOffset(
    { x: point.x - x, y: point.y - y },
    box.rotation,
    aspect,
  );
  return { x: x + offset.x, y: y + offset.y };
}

/** 外框与命中区域共用四个旋转角点。 */
export function rotatedRectangleCorners(box: Rectangle, aspect: number) {
  return rectangleCorners(box).map((point) =>
    rotateRectanglePoint(box, point, aspect),
  );
}
