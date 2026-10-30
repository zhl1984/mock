import type { QualityTarget } from "../../templates/qualityComment";

/** 保留宿主字符串及数值身份，不将对象 ID 转成标注 ID。 */
function isQualityId(value: unknown): value is string | number {
  return typeof value === "string"
    ? value.trim().length > 0
    : typeof value === "number" && Number.isFinite(value);
}

/** 宿主消息和 iframe 初始化共用校验，拒绝残缺目标并复制关联列表。 */
export function parseQualityObjectTarget(
  value: unknown,
): Extract<QualityTarget, { scope: "OBJECT" }> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const target = value as Record<string, unknown>;
  if (
    target.scope !== "OBJECT" ||
    !isQualityId(target.objectId) ||
    !isQualityId(target.labelId) ||
    typeof target.objectName !== "string" ||
    typeof target.labelName !== "string" ||
    !Array.isArray(target.annotationIds) ||
    !target.annotationIds.every(isQualityId)
  )
    return null;
  return {
    scope: "OBJECT",
    objectId: target.objectId,
    objectName: target.objectName,
    labelId: target.labelId,
    labelName: target.labelName,
    annotationIds: [...target.annotationIds],
  };
}

/** 仅未传对象参数时生成样本目标；非法 JSON 不得降级为样本评论。 */
export function readQualityTarget(
  value: unknown,
  itemId: unknown,
): QualityTarget | null {
  if (value === undefined)
    return typeof itemId === "string" && itemId.trim()
      ? { scope: "SAMPLE", itemId }
      : null;
  if (typeof value !== "string") return null;
  try {
    return parseQualityObjectTarget(JSON.parse(value));
  } catch {
    // URL 可能被手工修改，调用方展示未就绪并拒绝收集。
    return null;
  }
}
