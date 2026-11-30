import utils from "@/utils";
import { createDefaultAnnotationAttributes } from "./annotationAttributes";
import { getLabelDisplayFields, type LabelDisplayField } from "./labelDisplay";
import { cuboidVertices } from "./cuboid";
import { decodeMask, encodeMask, maskBounds, subtractMask } from "./mask";
import type { AnnotationSequence, ImageAnnotationResult } from "./types";

export type AttributeSyncField = Exclude<
  LabelDisplayField,
  "label" | "labelName"
>;

export interface AttributeSyncOptions {
  startFrame: number;
  endFrame: number;
  size: boolean;
  attributes: AttributeSyncField[];
}

/** 标签类型和名称属于轨迹共享身份，不参与逐帧属性同步。 */
export function getAttributeSyncFields(label: string): AttributeSyncField[] {
  return getLabelDisplayFields(label).filter(
    (field): field is AttributeSyncField =>
      field !== "label" && field !== "labelName",
  );
}

/** 仅复制明确勾选且属于源标签的字段；数组独立克隆，不传播界面状态或几何。 */
export function selectedAttributePatch(
  source: ImageAnnotationResult,
  fields: AttributeSyncField[],
): Partial<ImageAnnotationResult> {
  const allowed = getAttributeSyncFields(source.label);
  const values = {
    ...createDefaultAnnotationAttributes(source.label),
    ...source,
  };
  return Object.fromEntries(
    fields
      .filter((field) => allowed.includes(field))
      .map((field) => [field, utils.cloneDeep(values[field])]),
  );
}

/** 只缩放目标自身像素，不复制源轮廓；最近邻采样保留二值Mask。 */
function resizeMask(
  target: ImageAnnotationResult,
  box: Pick<ImageAnnotationResult, "x" | "y" | "width" | "height">,
) {
  const mask = target.mask!;
  const original = decodeMask(mask);
  const pixels = new Uint8Array(original.length);
  for (let y = 0; y < mask.height; y++) {
    const py = ((y + 0.5) / mask.height) * 100;
    if (py < box.y || py >= box.y + box.height) continue;
    const sy = Math.floor(
      ((target.y + ((py - box.y) / box.height) * target.height) / 100) *
        mask.height,
    );
    for (let x = 0; x < mask.width; x++) {
      const px = ((x + 0.5) / mask.width) * 100;
      if (px < box.x || px >= box.x + box.width) continue;
      const sx = Math.floor(
        ((target.x + ((px - box.x) / box.width) * target.width) / 100) *
          mask.width,
      );
      pixels[y * mask.width + x] = original[sy * mask.width + sx] ?? 0;
    }
  }
  return encodeMask(pixels, mask.width, mask.height);
}

/**
 * 尺寸取自源帧，中心和拓扑取自目标帧，不复制源位置或朝向。
 * 点尺寸固定；尺寸越界时返回空值，不通过平移目标修复而改变其位置。
 */
export function syncResultSize(
  source: ImageAnnotationResult,
  target: ImageAnnotationResult,
): ImageAnnotationResult | undefined {
  if ((source.shape ?? "rectangle") !== (target.shape ?? "rectangle")) return;
  if (target.shape === "point") return;
  const box = {
    x: target.x + (target.width - source.width) / 2,
    y: target.y + (target.height - source.height) / 2,
    width: source.width,
    height: source.height,
  };
  // 百分比坐标的加减可能让贴边结果成为100.00000000000001；
  // 容差只覆盖数值误差，不能把真实越界的对象移动回画布。
  const tolerance = 1e-10;
  if (
    !Object.values(box).every(Number.isFinite) ||
    box.width <= 0 ||
    box.height <= 0 ||
    box.x < -tolerance ||
    box.y < -tolerance ||
    box.x + box.width > 100 + tolerance ||
    box.y + box.height > 100 + tolerance ||
    target.width <= 0 ||
    target.height <= 0
  )
    return;
  // 保留源尺寸，只消除边界舍入误差，不改变有效中心或目标轮廓。
  box.x = Math.max(0, Math.min(100 - box.width, box.x));
  box.y = Math.max(0, Math.min(100 - box.height, box.y));
  const sx = box.width / target.width;
  const sy = box.height / target.height;
  const next = {
    ...target,
    ...box,
    ...(target.points
      ? {
          points: target.points.map((point) => ({
            x: box.x + (point.x - target.x) * sx,
            y: box.y + (point.y - target.y) * sy,
          })),
        }
      : {}),
    ...(target.depthOffset
      ? {
          depthOffset: {
            x: target.depthOffset.x * sx,
            y: target.depthOffset.y * sy,
          },
        }
      : {}),
  };
  // 外框通过不代表实际轮廓有效，旧立体框还必须检查偏移后的背面。
  const vertices =
    target.shape === "cuboid" ? cuboidVertices(next) : (next.points ?? []);
  if (
    vertices.some(
      (point) =>
        !Number.isFinite(point.x) ||
        !Number.isFinite(point.y) ||
        point.x < -tolerance ||
        point.y < -tolerance ||
        point.x > 100 + tolerance ||
        point.y > 100 + tolerance,
    )
  )
    return;
  // 不完整Mask不能只更新外框，否则像素尺寸会与对象元数据不一致。
  if (target.shape === "mask" && !target.mask) return;
  if (target.shape === "mask" && target.mask) {
    const mask = resizeMask(target, box);
    const bounds = maskBounds(mask);
    // 小于一个像素的缩放不能把已有对象静默删除。
    if (!bounds) return;
    return { ...next, ...bounds, mask };
  }
  return next;
}

/**
 * 对一个trackID的已有帧执行批量编辑，保持关键帧/插帧身份及其他轨迹不变。
 * 返回同步帧数及尺寸异常跳过的帧数；跳过帧整体保留，无变化不产生历史。
 */
export function synchronizeTrackAttributes(
  sequence: AnnotationSequence,
  id: string,
  sourceFrame: number,
  totalFrames: number,
  options: AttributeSyncOptions,
) {
  const unchanged = { sequence, updatedFrames: 0, skippedSizes: 0 };
  const { startFrame, endFrame, size, attributes } = options;
  if (
    ![sourceFrame, totalFrames, startFrame, endFrame].every(
      Number.isSafeInteger,
    ) ||
    sourceFrame < 1 ||
    sourceFrame > totalFrames ||
    startFrame < 1 ||
    startFrame > endFrame ||
    endFrame > totalFrames
  )
    return unchanged;
  const track = sequence.tracks.find((item) => item.id === id);
  const source =
    track?.keyframes[sourceFrame] ?? track?.interpolated[sourceFrame];
  if (!track || !source) return unchanged;
  const patch = selectedAttributePatch(source, attributes);
  if (!size && !Object.keys(patch).length) return unchanged;
  let updatedFrames = 0;
  let skippedSizes = 0;
  /** 仅遍历已有帧；尺寸异常整帧跳过，避免属性先改而几何未同步。 */
  function updateFrames(frames: Record<number, ImageAnnotationResult>) {
    return Object.fromEntries(
      Object.entries(frames).map(([key, target]) => {
        const frame = Number(key);
        if (frame === sourceFrame || frame < startFrame || frame > endFrame)
          return [key, target];
        let sized = size ? syncResultSize(source!, target) : undefined;
        if (sized?.mask) {
          const mask = sized.mask;
          // 尺寸同步不能覆盖其他track的像素，也不能把重叠数据写进快照。
          const overlap = sequence.tracks.some((other) => {
            if (other.id === id) return false;
            const result = other.keyframes[frame] ?? other.interpolated[frame];
            return (
              result?.shape === "mask" &&
              result.mask &&
              subtractMask(mask, result.mask) !== mask
            );
          });
          if (overlap) sized = undefined;
        }
        if (size && !sized) {
          skippedSizes++;
          return [key, target];
        }
        const next = { ...(sized ?? target), ...utils.cloneDeep(patch) };
        if (utils.isEqual(next, target)) return [key, target];
        updatedFrames++;
        return [key, next];
      }),
    );
  }
  const keyframes = updateFrames(track.keyframes);
  const interpolated = updateFrames(track.interpolated);
  return {
    sequence: updatedFrames
      ? {
          ...sequence,
          tracks: sequence.tracks.map((item) =>
            item.id === id ? { ...track, keyframes, interpolated } : item,
          ),
        }
      : sequence,
    updatedFrames,
    skippedSizes,
  };
}
