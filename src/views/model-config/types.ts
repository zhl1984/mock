/** 模型卡片展示及编辑弹窗共用的自迭代状态。 */
export type ModelStatus = "notReady" | "ready" | "unsupported";

/** 模型列表向编辑流程传递的基础模型信息。 */
export interface ModelRecord {
  confidence: string;
  description: string;
  endpoint: string;
  key: string;
  labels: string[];
  name: string;
  status: ModelStatus;
  version: string;
}
