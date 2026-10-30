/** 点云审核批注的原始业务模型，供独立设计器和管理端 mock API 共用。 */
export type QcCommentScope = "clip" | "object";

/** Stable English keys; UI shows Chinese labels. Missing → treat as required. */
export type QcCommentNature = "suggested" | "required";

export interface IQcComment {
  id: string;
  scope: QcCommentScope;
  clipId: string;
  frameId?: string;
  /** 1-based frame number for display */
  frameNo?: number;
  trackId?: string;
  objectId?: string;
  classLabel?: string;
  trackName?: string;
  content: string;
  /** Comment severity; older records may omit — display as required. */
  nature?: QcCommentNature;
  reviewerName: string;
  createdAt: string;
  /** 同一轮审核的批注组成一张卡片；旧记录缺少此字段仍可展示。 */
  reviewId?: string;
  /** 当前轮审核完成后记录结论，批注仍归属原审核批次。 */
  reviewDecision?: "pass" | "reject";
}

export interface IQcClipTarget {
  scope: "clip";
  clipId: string;
}

export interface IQcObjectTarget {
  scope: "object";
  clipId: string;
  frameId?: string;
  frameNo?: number;
  trackId?: string;
  objectId?: string;
  classLabel?: string;
  trackName?: string;
}

export type IQcCommentTarget = IQcClipTarget | IQcObjectTarget;
