import { sampleIsValid } from "./geometry";
import { sameMaterial } from "./inheritance";
import type { DesignAction, DesignBatch } from "./types";

/**
 * 在隔离批次副本上校验并修改结果；调用失败时整份副本由领域层丢弃。
 * @param batch 当前批次副本，发布版本不允许进入此操作。
 * @param action 包含当前帧的闭区间或整个片段；范围必须全部精确归属当前片段。
 * 只允许编辑语义、类别、属性和几何，保留素材身份、模型原文与继承事实。
 * 跨帧修改保留各帧坐标，不把当前帧几何无条件复制到其他帧。
 */
export function editSample(
  batch: DesignBatch,
  action: Extract<DesignAction, { type: "edit-sample" }>,
): void {
  const index = batch.samples.findIndex(
    (sample) => sample.id === action.sample.id,
  );
  if (index < 0) throw new Error("sampleMissing");
  const original = batch.samples[index]!;
  if (!sameMaterial(original, action.sample)) throw new Error("invalidResult");
  let indices = [index];
  if (action.scope !== "frame") {
    if (!original.clipId) throw new Error("scopeInvalid");
    // 零基闭区间必须包含当前帧，倒序、负值及非整数均属于操作错误。
    if (action.scope === "range") {
      const [start, end] = action.range;
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end >= batch.samples.length ||
        start > index ||
        end < index ||
        start > end
      )
        throw new Error("scopeInvalid");
      indices = Array.from(
        { length: end - start + 1 },
        (_, offset) => start + offset,
      );
      // 范围必须全部属于当前视频和片段，不能通过过滤把跨片段选择伪装为有效。
      if (
        indices.some(
          (i) =>
            batch.samples[i]!.clipId !== original.clipId ||
            batch.samples[i]!.videoId !== original.videoId,
        )
      )
        throw new Error("scopeInvalid");
    } else
      indices = batch.samples.flatMap((sample, i) =>
        sample.clipId === original.clipId && sample.videoId === original.videoId
          ? [i]
          : [],
      );
  }
  for (const frameIndex of indices) {
    const current = batch.samples[frameIndex]!;
    // 白名单只允许语义和几何结果；素材、原始输出及来源标记来自已保存快照。
    const edited = structuredClone(current);
    // 当前帧使用提交内容，其余匹配轨迹只接收类别和属性。
    if (frameIndex === index) {
      edited.semantic = action.sample.semantic;
      edited.objects = structuredClone(action.sample.objects).map((object) => ({
        ...object,
        inherited:
          current.objects.find((item) => item.id === object.id)?.inherited ??
          false,
      }));
    } else {
      // 跨帧仅同步同一对象的类别和属性，各帧几何与其他结果保持原值。
      edited.objects = edited.objects.map((object) => {
        const matching = action.sample.objects.find(
          (item) => item.trackId === object.trackId,
        );
        return matching
          ? {
              ...object,
              category: matching.category,
              attributes: matching.attributes,
            }
          : object;
      });
    }
    edited.status = "success";
    edited.error = "";
    if (!sampleIsValid(edited, batch.config)) throw new Error("invalidResult");
    batch.samples[frameIndex] = edited;
  }
}
