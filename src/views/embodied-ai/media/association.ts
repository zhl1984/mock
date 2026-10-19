import type { MediaDescriptor } from "../domain/model";
import { validateFrameTable } from "../domain/frames";

/**
 * 关联依赖全部内容指纹和真实重建索引；文件名不是身份凭证。
 * 重命名及复制导致的修改时间变化不影响内容身份。
 * actual 必须来自原文件解析器，不能从导入 JSON 再复制出一份。
 * 相同指纹仍检查呈现尺寸和索引，防止误用旧算法生成的帧引用。
 */
export function assertMediaAssociation(
  saved: MediaDescriptor,
  actual: MediaDescriptor,
): void {
  validateFrameTable(saved.frameTable);
  validateFrameTable(actual.frameTable);
  if (
    saved.fingerprintAlgorithm !== actual.fingerprintAlgorithm ||
    saved.fingerprint !== actual.fingerprint ||
    saved.size !== actual.size
  )
    throw new Error("Selected video content differs from the original");
  if (
    saved.width !== actual.width ||
    saved.height !== actual.height ||
    saved.codec !== actual.codec ||
    saved.frameTable.timescale !== actual.frameTable.timescale
  )
    throw new Error("Selected video presentation differs from the original");
  const original = saved.frameTable.frames;
  const current = actual.frameTable.frames;
  if (
    original.length !== current.length ||
    original.some(
      (frame, index) =>
        frame.ptsTicks !== current[index]!.ptsTicks ||
        frame.durationTicks !== current[index]!.durationTicks,
    )
  )
    throw new Error("Source frame index does not match saved annotations");
}
