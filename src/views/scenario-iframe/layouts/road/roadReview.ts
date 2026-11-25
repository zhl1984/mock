import {
  scenarioIframeApi,
  type ScenarioIframeQualityCurrent,
} from "../../api";
import {
  qualityReviewScope,
  type QualityAnnotationTarget,
} from "../../templates/qualityReview";
import type { QualitySession } from "../common/qualitySession";

/** 只在当前样本本轮问题中精确匹配帧上的标注；跨帧轨迹 ID 不能代替标注主键。 */
export function findRoadIssue<T extends QualityAnnotationTarget>(
  issues: T[],
  annotationId: number | null,
) {
  return issues.find((issue) =>
    annotationId === null
      ? qualityReviewScope(issue) === "SAMPLE"
      : issue.annotationObjectId === annotationId,
  );
}

/** 只有完整且可读的对象索引才能作为“已删除”的证据。 */
export function readRoadTargetIndex(
  value: unknown,
): QualityAnnotationTarget[] | null {
  if (!Array.isArray(value)) return null;
  const targets: QualityAnnotationTarget[] = [];
  for (const row of value) {
    if (
      !row ||
      typeof row !== "object" ||
      (row.annotationObjectId !== null &&
        (!Number.isSafeInteger(row.annotationObjectId) ||
          row.annotationObjectId <= 0)) ||
      (row.trackId !== null && typeof row.trackId !== "string") ||
      (row.annotationObjectId === null && !row.trackId?.trim())
    )
      return null;
    targets.push({
      annotationObjectId: row.annotationObjectId,
      trackId: row.trackId,
    });
  }
  return targets;
}

/** 归档或其他样本的当前轮次不能提供写入权限。canReview 属于审核提交能力。 */
export function canEditRoadIssue(
  session: QualitySession,
  current: ScenarioIframeQualityCurrent | null,
) {
  return Boolean(
    session.canCreate &&
      current?.editable &&
      String(current.itemId) === session.itemId &&
      String(current.qualityTaskId) === session.qualityTaskId,
  );
}

/** 一次读完本样本的历史分组，并保留第一页不分页的当前审核。 */
export async function loadRoadReviews(
  session: QualitySession,
  isCurrent: () => boolean,
) {
  const pageSize = 100;
  const query = { itemId: session.itemId, pageSize };
  const result = await scenarioIframeApi.getQualityRecords(
    session.qualityTaskId,
    { ...query, pageNo: 1 },
  );
  const groups = [...result.history.list];
  for (
    let pageNo = 2;
    isCurrent() && groups.length < result.history.total;
    pageNo++
  ) {
    const next = await scenarioIframeApi.getQualityRecords(
      session.qualityTaskId,
      { ...query, pageNo },
    );
    if (!next.history.list.length) break;
    groups.push(...next.history.list);
  }
  return {
    current: result.current,
    history: { ...result.history, list: groups },
  };
}
