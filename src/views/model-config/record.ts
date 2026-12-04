import { DEFAULT_EMPTY_TEXT } from "@/constants/format";
import type { ModelConfigRecord } from "@/api/model-config";
import type { ModelRecord } from "@/views/model-config/types";

/** 将模型接入时间格式化为“YYYY-MM-DD HH:mm:ss”，用于列表统一展示。 */
export function formatModelAccessTime(
  value: string | null | undefined,
): string {
  if (!value) return DEFAULT_EMPTY_TEXT;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DEFAULT_EMPTY_TEXT;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  const second = String(date.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

/** 将模型接口记录转换为列表和表单共用的展示结构。 */
export function mapModelRecord(model: ModelConfigRecord): ModelRecord {
  return {
    apiKey: model.apiKey ?? "",
    confidence:
      (model.averageConfidence ?? model.accuracy) === null
        ? DEFAULT_EMPTY_TEXT
        : String(model.averageConfidence ?? model.accuracy),
    description: model.modelDesc ?? DEFAULT_EMPTY_TEXT,
    designerIds: (model.designerIds ?? []).filter(
      (id) => Number.isSafeInteger(id) && id > 0,
    ),
    endpoint: model.apiEndpoint,
    key: model.modelId,
    // v0.8 分页接口不保证携带旧标签字段，标签缺失时保持列表可用。
    labels: (model.labels ?? []).map((label) => ({
      outputLabelName: label.outputLabelName,
      platformLabelId: label.platformLabelId,
      platformLabelName: label.platformLabelName ?? DEFAULT_EMPTY_TEXT,
    })),
    name: model.modelName,
    modelEnabled:
      model.status === "ENABLED"
        ? true
        : model.status === "DISABLED"
          ? false
          : null,
    protocol:
      model.apiProtocol === "HTTP_JSON" ? "HTTP JSON" : model.apiProtocol,
    selfIterationEnabled: model.selfIterationEnabled,
    status: model.selfIterationEnabled ? "ready" : "notReady",
    updatedAt: formatModelAccessTime(model.createdAt),
    version: model.versionNo,
  };
}
