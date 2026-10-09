import type { Dataset } from "@/api/dataset";

export type DatasetDisplayStatus =
  | "pendingUpload"
  | "cancelled"
  | "uploading"
  | "validating"
  | "processing"
  | "ready"
  | "uploadFailed"
  | "processingFailed";

/** 页面列表行保留接口原始字段，并补充组合状态和展示字段。 */
export type DatasetDisplayRow = Dataset & {
  descriptionDisplay: string;
  displayStatus: DatasetDisplayStatus;
  statusDisplay: string;
};
