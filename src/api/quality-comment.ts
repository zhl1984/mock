import { commentHistory, createComment } from "@/mock/annotation/tasks";

export type QualityCommentScope = "CLIP" | "OBJECT";
export type QualityCommentSeverity = "MUST_FIX" | "SUGGESTION";

export interface QualityCommentHistoryItem {
  id: string;
  scope: QualityCommentScope;
  content: string;
  severity: QualityCommentSeverity;
  reviewerName: string;
  createdAt: string;
  target: {
    qualityTaskId: string;
    unitType: "SAMPLE" | "CLIP";
    unitId: string;
    unitName?: string;
    frameId?: string;
    frameNo?: number;
    objectId?: string;
    labelName?: string;
    platformSource: string;
  };
  objectExists?: boolean;
}

export interface CreateQualityCommentInput {
  qualityTaskId: string;
  itemId: string;
  itemName?: string;
  annotationObjectId?: string | null;
  annotationObjectName?: string | null;
  issueLevel: QualityCommentSeverity;
  description: string;
}

/** 读取样本或对象范围内的本地审核批注历史。 */
export async function getQualityCommentHistoryApi(
  annotationTaskId: string,
  itemId: string | undefined,
  unitType: "SAMPLE" | "CLIP",
  platformSource: string,
  qualityTaskId?: string,
): Promise<QualityCommentHistoryItem[]> {
  return commentHistory(
    annotationTaskId,
    itemId,
    unitType,
    platformSource,
    qualityTaskId,
  );
}

/** 添加当前会话的审核批注，保留对象或样本关联。 */
export async function createQualityCommentApi(
  input: CreateQualityCommentInput,
): Promise<string> {
  return createComment(input);
}
