import type { AnnotationConfig } from "../annotationConfig";
import type {
  BoundingBox,
  ClipAnnotation,
  FrameTable,
  TargetAnnotation,
} from "./model";
import { validFrameRange } from "./frames";

/** 框位于源图像归一化坐标；不再强制 2.5% 的过大下限。 */
export function validBox(box: BoundingBox | null): boolean {
  if (!box || box.length !== 4 || !box.every(Number.isFinite)) return false;
  const [x, y, width, height] = box;
  return (
    x >= 0 &&
    y >= 0 &&
    width > 0 &&
    height > 0 &&
    x + width <= 1 &&
    y + height <= 1
  );
}

/**
 * 完成校验仅处理标注必填项；覆盖质量不会阻止有效片段确认。
 * 返回字段代码供页面国际化展示，不静默填入默认值。
 * objects 要求每一个目标完整；none 是显式声明，不由空数组推断。
 * 枚举校验使用稳定 value，显示 label 的变化不会改变标注含义。
 */
export function clipErrors(
  clip: ClipAnnotation,
  table: FrameTable,
  config: AnnotationConfig,
): string[] {
  const errors: string[] = [];
  if (!validFrameRange(table, clip.startFrame, clip.endFrameExclusive))
    errors.push("range");
  if (!config.actionNames.some((item) => item.value === clip.actionValue))
    errors.push("action");
  if (!clip.reasoning.trim()) errors.push("reasoning");
  const key = clip.keyframe;
  if (
    !key ||
    !Number.isSafeInteger(key.index) ||
    key.index < clip.startFrame ||
    key.index >= clip.endFrameExclusive ||
    table.frames[key.index]?.ptsTicks !== key.ptsTicks
  )
    errors.push("keyframe");
  if (
    clip.targetMode === "unspecified" ||
    (clip.targetMode === "objects" && !clip.targets.length) ||
    (clip.targetMode === "none" && clip.targets.length)
  )
    errors.push("targetMode");
  if (
    new Set(clip.targets.map((target) => target.id)).size !==
    clip.targets.length
  )
    errors.push("targetIds");
  for (const target of clip.targets) {
    if (
      !target.id ||
      !target.name.trim() ||
      !validBox(target.bbox) ||
      !config.targetClasses.some((item) => item.value === target.classValue)
    )
      errors.push(`target:${target.id}`);
  }
  return errors;
}

/**
 * 必须用户明确确认当前编辑版本，自动保存不能提高完成进度。
 * 撤销恢复旧确认版本后仍重新验证当前配置，防止旧枚举重新计数。
 */
export function isClipComplete(
  clip: ClipAnnotation,
  table: FrameTable,
  config: AnnotationConfig,
): boolean {
  return (
    clip.confirmedRevision !== null &&
    clip.confirmedRevision === clip.editRevision &&
    !clipErrors(clip, table, config).length
  );
}

/** 新片段从未指定目标模式开始，不能自动生成无目标声明。 */
export function createClip(
  start: number,
  end: number,
  table: FrameTable,
  id = crypto.randomUUID(),
): ClipAnnotation {
  if (!validFrameRange(table, start, end))
    throw new Error("Invalid clip range");
  return {
    id,
    startFrame: start,
    endFrameExclusive: end,
    keyframe: null,
    actionValue: "",
    reasoning: "",
    targetMode: "unspecified",
    targets: [],
    editRevision: 0,
    confirmedRevision: null,
  };
}

/**
 * 修改始终撤销确认；调用方以完整命令快照管理一次编辑历史。
 * patch 不开放 ID 与 revision，避免表单绕过身份及确认控制。
 * 传入的是普通数据；Vue 调用层需要先提取原始可克隆快照。
 */
export function editClip(
  clip: ClipAnnotation,
  patch: Partial<
    Omit<ClipAnnotation, "id" | "editRevision" | "confirmedRevision">
  >,
): ClipAnnotation {
  // 聚焦/失焦但内容未变不撤销用户确认，也不制造空历史事务。
  if (
    Object.entries(patch).every(
      ([key, value]) =>
        JSON.stringify(clip[key as keyof ClipAnnotation]) ===
        JSON.stringify(value),
    )
  )
    return structuredClone(clip);
  return {
    ...structuredClone(clip),
    ...structuredClone(patch),
    editRevision: clip.editRevision + 1,
    confirmedRevision: null,
  };
}

/** 显式保存片段只确认通过必填校验的草稿，不关注重叠或过短。 */
export function confirmClip(
  clip: ClipAnnotation,
  table: FrameTable,
  config: AnnotationConfig,
): ClipAnnotation {
  if (clipErrors(clip, table, config).length)
    throw new Error("Incomplete annotation");
  return { ...structuredClone(clip), confirmedRevision: clip.editRevision };
}

/** 清除旧帧上的框但保留目标属性，避免将框错误搬到新帧。 */
function clearBoxes(targets: TargetAnnotation[]): TargetAnnotation[] {
  return targets.map((target) => ({ ...target, bbox: null }));
}

/** 区间排除关键帧时清除关联框；不把关键帧钳制到另一张图像。 */
export function changeRange(
  clip: ClipAnnotation,
  start: number,
  end: number,
  table: FrameTable,
): ClipAnnotation {
  if (!validFrameRange(table, start, end))
    throw new Error("Invalid clip range");
  const retainsKey =
    clip.keyframe && clip.keyframe.index >= start && clip.keyframe.index < end;
  return editClip(clip, {
    startFrame: start,
    endFrameExclusive: end,
    keyframe: retainsKey ? clip.keyframe : null,
    targets: retainsKey ? clip.targets : clearBoxes(clip.targets),
  });
}

/** 换关键帧必须由交互层先确认，领域层只应用已授权的清框事务。 */
export function changeKeyframe(
  clip: ClipAnnotation,
  index: number,
  table: FrameTable,
): ClipAnnotation {
  if (
    !Number.isSafeInteger(index) ||
    index < clip.startFrame ||
    index >= clip.endFrameExclusive
  )
    throw new Error("Keyframe outside clip");
  if (clip.keyframe?.index === index) return structuredClone(clip);
  return editClip(clip, {
    keyframe: { index, ptsTicks: table.frames[index]!.ptsTicks },
    targets: clearBoxes(clip.targets),
  });
}

/**
 * 拆分不丢帧，两侧都待确认；仅含原关键帧的一侧保留其框。
 * frame 是右段首帧，拒绝端点以避免生成空区间。
 * 为两侧片段和目标生成新 ID，撤销由命令层整体恢复原实体。
 * 注入 ID 工厂用于可重复测试；生产默认使用随机 UUID。
 */
export function splitClip(
  clip: ClipAnnotation,
  frame: number,
  table: FrameTable,
  makeId: () => string = () => crypto.randomUUID(),
): [ClipAnnotation, ClipAnnotation] {
  if (
    !Number.isSafeInteger(frame) ||
    frame <= clip.startFrame ||
    frame >= clip.endFrameExclusive
  )
    throw new Error("Split must be inside clip");
  const left = changeRange(clip, clip.startFrame, frame, table);
  const right = changeRange(clip, frame, clip.endFrameExclusive, table);
  for (const child of [left, right]) {
    child.id = makeId();
    child.targets = child.targets.map((target) => ({
      ...target,
      id: makeId(),
    }));
  }
  return [left, right];
}
