import type { QualitySession, QualityLocation } from "../common/qualitySession";
import type { QualityTarget } from "../../templates/qualityComment";

/** 对象快照保留数字或字符串 ID，不把运行时身份强转后端整数。 */
function isId(value: unknown): value is string | number {
  return typeof value === "string"
    ? value.trim().length > 0
    : typeof value === "number" && Number.isFinite(value);
}

/** 仅处理 PC 新质检通信；非法对象不能降级为样本评论。 */
export function parseQualitySession(
  value: unknown,
  readOnlyHistory = false,
): QualitySession | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  // 只读历史可以通过标注任务查询，其他入口必须携带质检身份。
  const annotationHistory =
    readOnlyHistory &&
    row.dataSource === "real" &&
    row.canCreate === false &&
    row.qualityTaskId === "" &&
    typeof row.taskId === "string" &&
    /^\d+$/.test(row.taskId);
  if (
    !["sessionId", "taskId", "itemId"].every(
      (key) => typeof row[key] === "string" && row[key].trim(),
    ) ||
    (!annotationHistory &&
      (typeof row.qualityTaskId !== "string" || !row.qualityTaskId.trim())) ||
    typeof row.itemName !== "string" ||
    !["mock", "real"].includes(String(row.dataSource)) ||
    typeof row.canCreate !== "boolean"
  )
    return null;
  let target: QualityTarget | null = null;
  if (row.target !== null) {
    if (!row.target || typeof row.target !== "object") return null;
    const item = row.target as Record<string, unknown>;
    if (item.scope === "SAMPLE" && item.itemId === row.itemId)
      target = { scope: "SAMPLE", itemId: row.itemId as string };
    else if (
      item.scope === "OBJECT" &&
      isId(item.objectId) &&
      typeof item.objectName === "string" &&
      Array.isArray(item.annotationIds) &&
      item.annotationIds.every(isId)
    ) {
      target = {
        scope: "OBJECT",
        objectId: item.objectId,
        objectName: item.objectName,
        annotationIds: [...item.annotationIds],
      };
      if (isId(item.labelId)) target.labelId = item.labelId;
      if (typeof item.labelName === "string") target.labelName = item.labelName;
    } else return null;
  }
  let location: QualityLocation | undefined;
  if (row.location !== undefined) {
    if (!row.location || typeof row.location !== "object") return null;
    const item = row.location as Record<string, unknown>;
    if (item.itemId !== row.itemId) return null;
    location = { itemId: row.itemId as string };
    for (const key of [
      "frameId",
      "runtimeObjectId",
      "annotationObjectId",
      "trackId",
    ] as const) {
      if (item[key] === undefined) continue;
      if (typeof item[key] !== "string") return null;
      location[key] = item[key];
    }
  }
  return {
    sessionId: row.sessionId as string,
    taskId: row.taskId as string,
    itemId: row.itemId as string,
    itemName: row.itemName,
    qualityTaskId: row.qualityTaskId as string,
    dataSource: row.dataSource as "mock" | "real",
    canCreate: row.canCreate,
    target,
    location,
  };
}
