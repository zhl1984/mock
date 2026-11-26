import type { ModelConfigRecord } from "@/api/model-config";
import type { ModelRecord } from "./types";

/** 将模型接入时间格式化为“YYYY-MM-DD HH:mm:ss”，用于列表统一展示。 */
function formatModelAccessTime(value: string | null | undefined): string {
  if (!value) return "--";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  const second = String(date.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

/** 转换列表及详情记录，自迭代状态只按开启值展示，不混入支持能力。 */
export function mapModelRecord(model: ModelConfigRecord): ModelRecord {
  return {
    apiKey: model.apiKey ?? "",
    confidence: model.accuracy === null ? "-" : String(model.accuracy),
    description: model.modelDesc ?? "-",
    endpoint: model.apiEndpoint,
    enabled: model.status === "ENABLED",
    key: model.modelId,
    labels: model.labels.map((label) => ({
      outputLabelName: label.outputLabelName,
      platformLabelId: label.platformLabelId,
      platformLabelName: label.platformLabelName ?? "-",
    })),
    name: model.modelName,
    protocol:
      model.apiProtocol === "HTTP_JSON" ? "HTTP JSON" : model.apiProtocol,
    selfIterationEnabled: model.selfIterationEnabled,
    selfIterationSupported: model.selfIterationSupported,
    status: model.selfIterationEnabled ? "ready" : "notReady",
    updatedAt: formatModelAccessTime(model.createdAt),
    version: model.versionNo,
  };
}
