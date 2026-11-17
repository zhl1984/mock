import type { ImageAnnotationResult } from "./types";

export type SkeletonResizeHandle =
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w";

/** 骨骼自由缩放：角点分别改变宽高，边只改变对应轴，固定对边。
 * 节点保留在外框中的相对位置，并约束在图像内，不允许翻转。
 */
export function scaleSkeleton(
  result: ImageAnnotationResult,
  mode: SkeletonResizeHandle,
  dx: number,
  dy: number,
): ImageAnnotationResult {
  const points = result.points ?? [];
  if (!points.length) return result;
  const xs = points.map((point) => point.x),
    ys = points.map((point) => point.y);
  const left = Math.min(...xs),
    right = Math.max(...xs);
  const top = Math.min(...ys),
    bottom = Math.max(...ys);
  const width = right - left,
    height = bottom - top;
  // 已有微小/退化轴保持原状；不能通过空点击强制扩大对象。
  const minWidth = Math.min(1, width),
    minHeight = Math.min(1, height);
  const nextLeft = mode.includes("w")
    ? Math.max(0, Math.min(right - minWidth, left + dx))
    : left;
  const nextRight = mode.includes("e")
    ? Math.max(left + minWidth, Math.min(100, right + dx))
    : right;
  const nextTop = mode.includes("n")
    ? Math.max(0, Math.min(bottom - minHeight, top + dy))
    : top;
  const nextBottom = mode.includes("s")
    ? Math.max(top + minHeight, Math.min(100, bottom + dy))
    : bottom;
  const nextWidth = nextRight - nextLeft,
    nextHeight = nextBottom - nextTop;
  return {
    ...result,
    x: nextLeft,
    y: nextTop,
    width: nextWidth,
    height: nextHeight,
    points: points.map((point) => ({
      x: width ? nextLeft + ((point.x - left) / width) * nextWidth : point.x,
      y: height ? nextTop + ((point.y - top) / height) * nextHeight : point.y,
    })),
  };
}
