import type { ImageAnnotationPoint, ImageAnnotationResult } from "./types";

type CuboidGeometry = Pick<ImageAnnotationResult, "points" | "depthOffset">;
type Rectangle = Pick<ImageAnnotationResult, "x" | "y" | "width" | "height">;

/** 每个矩形统一按左上、右上、右下、左下排序，反向拖拽也不会错连顶点。 */
export function rectangleCorners(rectangle: Rectangle): ImageAnnotationPoint[] {
  const { x, y, width, height } = rectangle;
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

/** 新立体框保存前后两面共八点；旧快照仍按四点加深度偏移展开，读取不改原数据。 */
export function cuboidVertices(result: CuboidGeometry): ImageAnnotationPoint[] {
  const points = result.points ?? [];
  // 八点数据已包含背面，不再叠加历史偏移，以免几何越出图片边界。
  if (points.length === 8) return points;
  // 保留旧几何的偏移表达，避免历史对象在移动、复制或轨迹计算时丢失背面。
  return [
    ...points,
    ...points.map((point) => ({
      x: point.x + (result.depthOffset?.x ?? 0),
      y: point.y + (result.depthOffset?.y ?? 0),
    })),
  ];
}

/** 当前帧、叠帧和复制预览使用同一组面与连线，两个矩形可拥有不同尺寸。 */
export function cuboidFaces(result: CuboidGeometry) {
  const vertices = cuboidVertices(result);
  const front = vertices.slice(0, 4),
    back = vertices.slice(4, 8);
  const svgPoints = (points: ImageAnnotationPoint[]) =>
    points.map((point) => point.x + "," + point.y).join(" ");
  return {
    front: svgPoints(front),
    back: svgPoints(back),
    // 每一条前面边与背面的对应边组成侧面，最后一面回绕到首个顶点。
    sides:
      front.length === 4 && back.length === 4
        ? front.map((point, index) => {
            const next = (index + 1) % 4;
            return svgPoints([point, front[next], back[next], back[index]]);
          })
        : [],
    edges: front.flatMap((point, index) => {
      const target = back[index];
      // 不完整的旧快照跳过缺失的对应点，不生成无效的连线坐标。
      return target
        ? [{ x1: point.x, y1: point.y, x2: target.x, y2: target.y }]
        : [];
    }),
  };
}
