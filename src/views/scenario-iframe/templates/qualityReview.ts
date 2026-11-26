import { formatDateTime } from "@/utils/format";

/** 分组接口里的一条问题。模板和 Mock 都按这个结构识别批注目标。 */
export interface QualityReviewIssueInput {
  id: number;
  trackId: string | null;
  annotationObjectId: number | null;
  annotationObjectName: string | null;
  issueLevel: "MUST_FIX" | "SUGGESTION";
  description: string;
}

/** 宿主同步来的画布框。索引未到时传 null，不能把目标提前判成已删除。 */
export interface QualityAnnotationTarget {
  annotationObjectId: number | null;
  trackId: string | null;
}

/** 样本没有对象身份，框优先于对象轨道。 */
export type QualityReviewScope = "SAMPLE" | "BOX" | "OBJECT";

/** 面板上的一条批注。展示文案由调用方算好，模板不再解释业务字段。 */
export interface QualityReviewRow {
  id: number;
  targetDisplay: string;
  description: string;
  severity: "MUST_FIX" | "SUGGESTION";
  severityDisplay: string;
  severityColor: string;
  deleted: boolean;
  scope: QualityReviewScope;
  trackId: string | null;
  annotationObjectId: number | null;
}

/** 正在审核卡片。editable 为 false 时不允许删除，也不回填成可编辑草稿。 */
export interface QualityReviewCurrentView {
  reviewerName: string;
  editable: boolean;
  issues: QualityReviewRow[];
}

/** 一次审核对应的历史卡片。 */
export interface QualityReviewGroupView {
  id: number;
  reviewerName: string;
  recordTimeDisplay: string;
  issues: QualityReviewRow[];
}

/** 分组查询在面板上的两种结果。current 为 null 表示这次不展示正在审核。 */
export interface QualityReviewViews {
  current: QualityReviewCurrentView | null;
  groups: QualityReviewGroupView[];
}

/** 公共面板发给数据接入方的历史查询条件。空级别表示不过滤。 */
export interface QualityReviewQuery {
  keyword: string;
  issueLevel?: "MUST_FIX" | "SUGGESTION";
  pageNo: number;
}

interface QualityReviewCurrentInput {
  reviewerName: string;
  editable: boolean;
  issues: QualityReviewIssueInput[];
}

interface QualityReviewGroupInput {
  id: number;
  reviewerName: string;
  recordTime: string;
  issues: QualityReviewIssueInput[];
}

/** 有框 ID 时按框去重，否则按对象轨道，两者都没有则是样本批注。 */
export function qualityIssueTargetKey(issue: {
  trackId?: string | null;
  annotationObjectId?: number | null;
}): string {
  if (issue.annotationObjectId != null)
    return `box:${issue.annotationObjectId}`;
  const trackId = issue.trackId?.trim();
  if (trackId) return `track:${trackId}`;
  return "sample";
}

/** 框、对象、样本三种批注目标。空轨道不把样本问题误认成对象。 */
export function qualityReviewScope(issue: {
  trackId?: string | null;
  annotationObjectId?: number | null;
}): QualityReviewScope {
  if (issue.annotationObjectId != null) return "BOX";
  if (issue.trackId?.trim()) return "OBJECT";
  return "SAMPLE";
}

/**
 * 判断批注目标是否还在当前画布上。
 * targets 为 null 表示宿主索引还没到，此时保持可点击，避免刷新瞬间全部置灰。
 */
export function isQualityReviewTargetMissing(
  issue: { trackId?: string | null; annotationObjectId?: number | null },
  targets: QualityAnnotationTarget[] | null,
): boolean {
  if (qualityReviewScope(issue) === "SAMPLE" || targets == null) return false;
  if (issue.annotationObjectId != null) {
    return !targets.some(
      (item) => item.annotationObjectId === issue.annotationObjectId,
    );
  }
  const trackId = issue.trackId?.trim();
  return !targets.some(
    (item) => item.trackId != null && item.trackId === trackId,
  );
}

/**
 * 查找正在审核里的同一目标。
 * 有明确的后端框主键时只精确匹配。其他场景继续按框列表和轨道查找。
 */
export function findCurrentQualityIssue<T extends QualityReviewIssueInput>(
  issues: T[],
  target:
    | { scope: "SAMPLE" }
    | {
        scope: "OBJECT";
        objectId: string | number;
        annotationIds: Array<string | number>;
        annotationObjectId?: number;
      },
): T | null {
  if (target.scope === "SAMPLE") {
    return (
      issues.find((issue) => qualityReviewScope(issue) === "SAMPLE") ?? null
    );
  }
  if (target.annotationObjectId !== undefined) {
    return (
      issues.find(
        (issue) => issue.annotationObjectId === target.annotationObjectId,
      ) ?? null
    );
  }
  const boxIds = target.annotationIds
    .map((id) => Number(id))
    .filter((id) => Number.isSafeInteger(id) && id > 0);
  const boxMatch = issues.find(
    (issue) =>
      issue.annotationObjectId != null &&
      boxIds.includes(issue.annotationObjectId),
  );
  if (boxMatch) return boxMatch;
  const trackId = String(target.objectId);
  const sameTrack = issues.filter((issue) => issue.trackId === trackId);
  return (
    sameTrack.find((issue) => issue.annotationObjectId == null) ??
    (sameTrack.length === 1 ? sameTrack[0] : null)
  );
}

/** 把接口分组转换成公共历史模板使用的卡片。 */
export function buildQualityReviewViews(
  data: {
    current: QualityReviewCurrentInput | null;
    history: { list: QualityReviewGroupInput[] };
  },
  targets: QualityAnnotationTarget[] | null,
  translate: (key: string) => string,
): QualityReviewViews {
  return {
    current: data.current
      ? {
          reviewerName: data.current.reviewerName,
          editable: data.current.editable,
          issues: data.current.issues.map((issue) =>
            toRow(issue, targets, translate),
          ),
        }
      : null,
    groups: data.history.list.map((group) => ({
      id: group.id,
      reviewerName: group.reviewerName,
      recordTimeDisplay: formatDateTime(group.recordTime),
      issues: group.issues.map((issue) => toRow(issue, targets, translate)),
    })),
  };
}

/** 样本显示“样本”，对象和框优先用名称，缺失时退回轨道或框 ID。 */
function toRow(
  issue: QualityReviewIssueInput,
  targets: QualityAnnotationTarget[] | null,
  translate: (key: string) => string,
): QualityReviewRow {
  const scope = qualityReviewScope(issue);
  return {
    id: issue.id,
    scope,
    trackId: issue.trackId,
    annotationObjectId: issue.annotationObjectId,
    description: issue.description,
    severity: issue.issueLevel,
    severityDisplay: translate(
      issue.issueLevel === "MUST_FIX"
        ? "scenarioQuality.mustFix"
        : "scenarioQuality.suggestion",
    ),
    severityColor: issue.issueLevel === "MUST_FIX" ? "red" : "gold",
    deleted: isQualityReviewTargetMissing(issue, targets),
    targetDisplay:
      scope === "SAMPLE"
        ? translate("scenarioQuality.sampleTarget")
        : issue.annotationObjectName ||
          issue.trackId ||
          String(issue.annotationObjectId ?? ""),
  };
}
