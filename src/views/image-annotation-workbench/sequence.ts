import utils from "@/utils";
import type {
  AnnotationSequence,
  AnnotationTrack,
  AnnotationMotionPath,
  ImageAnnotationPoint,
  ImageAnnotationResult,
} from "./types";

/**
 * 返回图元包围框中心，点图元直接使用本身坐标，不使用其点击热区尺寸。
 * 多点图形由真实顶点求边界，立体框计入前后两面，避免轨迹偏向正面。
 * 坐标仍为底图百分比，使轨迹与对象共用同一缩放和平移变换。
 */
export function annotationCenter(
  result: ImageAnnotationResult,
): ImageAnnotationPoint {
  const points = result.points ?? [];
  if (!points.length)
    return { x: result.x + result.width / 2, y: result.y + result.height / 2 };
  const extent =
    result.shape === "cuboid"
      ? [
          ...points,
          ...points.map((point) => ({
            x: point.x + (result.depthOffset?.x ?? 0),
            y: point.y + (result.depthOffset?.y ?? 0),
          })),
        ]
      : points;
  const xs = extent.map((point) => point.x);
  const ys = extent.map((point) => point.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
}

/**
 * 每个稳定对象ID生成一条独立运动轨迹，不依赖当前帧或帧资源加载进度。
 * 合并全部已有帧并按帧号升序连接，重叠帧优先使用手工关键帧。
 * 仅投影展示数据，不补齐缺失帧、不修改输入几何或编辑历史。
 * 隐藏、全局及无效中心点排除；不足两点时不生成不可见的单点线段。
 */
export function projectMotionPaths(
  sequence: AnnotationSequence,
): AnnotationMotionPath[] {
  return sequence.tracks.flatMap((track) => {
    const frames = { ...track.interpolated, ...track.keyframes };
    const points = Object.entries(frames)
      .sort(([left], [right]) => Number(left) - Number(right))
      .flatMap(([key, result]) => {
        if (!result.visible || result.isGlobalTag) return [];
        const frame = Number(key);
        const center = annotationCenter(result);
        // 坏帧号或坐标不能进入SVG，避免整条路径因NaN失效。
        return Number.isInteger(frame) &&
          frame > 0 &&
          Number.isFinite(center.x) &&
          Number.isFinite(center.y)
          ? [{ ...center, frame }]
          : [];
      });
    return points.length >= 2 ? [{ id: track.id, points }] : [];
  });
}

/** 从首帧已有对象创建独立轨迹，全局标签不参与帧间插值。 */
export function createSequence(
  results: ImageAnnotationResult[],
): AnnotationSequence {
  return {
    globals: utils.cloneDeep(results.filter((result) => result.isGlobalTag)),
    tracks: results
      .filter((result) => !result.isGlobalTag)
      .map((result) => ({
        id: result.id,
        keyframes: { 1: utils.cloneDeep(result) },
        interpolated: {},
      })),
  };
}

/**
 * 当前帧优先手工结果，没有结果时不外推对象几何。
 * 全局标签不属于某一帧，始终与本帧对象一起提供给面板。
 */
export function projectSequence(
  sequence: AnnotationSequence,
  frame: number,
): ImageAnnotationResult[] {
  return [
    ...sequence.globals,
    ...sequence.tracks.flatMap((track) => {
      const result = track.keyframes[frame] ?? track.interpolated[frame];
      return result ? [result] : [];
    }),
  ];
}

/** 缺少当前帧结果时保留最近关键帧作为选中对象的属性信息。 */
export function selectedTrackResult(
  track: AnnotationTrack | undefined,
  frame: number,
): ImageAnnotationResult | undefined {
  if (!track) return;
  // 最后一个关键帧取消标记后，普通帧仍可维持对象的选择身份。
  const candidates = { ...track.interpolated, ...track.keyframes };
  const numbers = Object.keys(candidates)
    .map(Number)
    .sort((a, b) => Math.abs(a - frame) - Math.abs(b - frame));
  return (
    track.keyframes[frame] ??
    track.interpolated[frame] ??
    candidates[numbers[0]]
  );
}

/**
 * 类型及顶点数量一致才可逐点插值，防止错误连接不同图元。
 * 旧矩形结果省略shape时按矩形处理，兼容已有预标注数据。
 * 立体框还需两端都有深度信息，否则不能确定中间深度。
 */
export function compatibleGeometry(
  left: ImageAnnotationResult,
  right: ImageAnnotationResult,
): boolean {
  return (
    (left.shape ?? "rectangle") === (right.shape ?? "rectangle") &&
    (left.points?.length ?? 0) === (right.points?.length ?? 0) &&
    Boolean(left.depthOffset) === Boolean(right.depthOffset)
  );
}

/** 至少两帧兼容关键帧才允许插值；Mask 和多边形仅支持逐帧手工标注。 */
export function canInterpolateTrack(
  track: AnnotationTrack | undefined,
): boolean {
  const keys = Object.values(track?.keyframes ?? {});
  return (
    keys.length > 1 &&
    keys.every(
      (key) =>
        key.shape !== "mask" &&
        key.shape !== "polygon" &&
        compatibleGeometry(keys[0], key),
    )
  );
}

/**
 * 用帧号比例插值几何；非几何属性沿用前关键帧，永不修改端点。
 * 每对相邻关键帧独立计算，仅填补两端之间的开区间。
 * 仅重算关键帧区间内的普通帧，区间外已有数据保留，不外推新帧。
 */
export function interpolateTrack(track: AnnotationTrack): AnnotationTrack {
  if (!canInterpolateTrack(track)) return track;
  const interpolated = { ...track.interpolated };
  // 兼容旧快照中同一帧同时存在两类结果，以手工关键帧为准。
  Object.keys(track.keyframes).forEach((frame) => {
    delete interpolated[Number(frame)];
  });
  const frames = Object.keys(track.keyframes)
    .map(Number)
    .sort((a, b) => a - b);
  for (let index = 1; index < frames.length; index++) {
    const start = frames[index - 1];
    const end = frames[index];
    const left = track.keyframes[start];
    const right = track.keyframes[end];
    // 跳过手工端点；不按像素距离分配帧数，而按真实帧号计算比例。
    for (let frame = start + 1; frame < end; frame++) {
      const ratio = (frame - start) / (end - start);
      const lerp = (a: number, b: number) => a + (b - a) * ratio;
      interpolated[frame] = {
        ...utils.cloneDeep(left),
        x: lerp(left.x, right.x),
        y: lerp(left.y, right.y),
        width: lerp(left.width, right.width),
        height: lerp(left.height, right.height),
        points: left.points?.map((point, pointIndex) => ({
          x: lerp(point.x, right.points![pointIndex].x),
          y: lerp(point.y, right.points![pointIndex].y),
        })),
        depthOffset:
          left.depthOffset && right.depthOffset
            ? {
                x: lerp(left.depthOffset.x, right.depthOffset.x),
                y: lerp(left.depthOffset.y, right.depthOffset.y),
              }
            : undefined,
      };
    }
  }
  return { ...track, interpolated };
}
