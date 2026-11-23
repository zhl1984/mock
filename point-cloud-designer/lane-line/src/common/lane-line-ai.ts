import seed from "../../../../mock/data/lane-line-ai-v1.json";
import { readMockStorage } from "./mock-storage";

export interface PointCloudAiRequest {
  modelId: string;
  confidence: number;
}
export interface PointCloudAiModel {
  id: string;
  name: string;
}
export interface PointCloudAiDetection {
  classId: string;
  confidence: number;
  position: number[];
  size: number[];
  yaw: number;
}
interface AiSeed {
  models: Array<PointCloudAiModel & { detections: PointCloudAiDetection[] }>;
}

/** 模拟推理候选必须具有合法三维几何，损坏数据不进入画布。 */
function isSeed(value: unknown): value is AiSeed {
  if (
    !value ||
    typeof value !== "object" ||
    !("models" in value) ||
    !Array.isArray(value.models)
  )
    return false;
  return (
    value.models.length > 0 &&
    value.models.every((model: unknown) => {
      if (!model || typeof model !== "object") return false;
      const item = model as Record<string, unknown>;
      return (
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        Array.isArray(item.detections) &&
        item.detections.every((detection: unknown) => {
          if (!detection || typeof detection !== "object") return false;
          const box = detection as Record<string, unknown>;
          return (
            typeof box.classId === "string" &&
            typeof box.confidence === "number" &&
            Number.isFinite(box.confidence) &&
            box.confidence >= 0 &&
            box.confidence <= 1 &&
            typeof box.yaw === "number" &&
            Number.isFinite(box.yaw) &&
            Array.isArray(box.position) &&
            box.position.length === 3 &&
            box.position.every(Number.isFinite) &&
            Array.isArray(box.size) &&
            box.size.length === 3 &&
            box.size.every(
              (n: unknown) =>
                typeof n === "number" && Number.isFinite(n) && n > 0,
            )
          );
        })
      );
    })
  );
}

/** 复用统一文件及静态内置样例通道，不调用真实模型服务。 */
async function readSeed(): Promise<AiSeed> {
  return (await readMockStorage("lane-line-ai-v1", isSeed)) ?? seed;
}

/** 返回单帧预标注可用的模拟模型ID及显示名称。 */
export async function getPointCloudAiModels(): Promise<PointCloudAiModel[]> {
  return (await readSeed()).models.map(({ id, name }) => ({ id, name }));
}

/** 按所选模型及最低置信度返回候选框，帧与身份分配由工作台负责。 */
export async function runPointCloudAi(
  request: PointCloudAiRequest,
): Promise<PointCloudAiDetection[]> {
  if (
    !Number.isFinite(request.confidence) ||
    request.confidence < 0 ||
    request.confidence > 1
  )
    throw new Error("Invalid confidence");
  const model = (await readSeed()).models.find(
    (item) => item.id === request.modelId,
  );
  if (!model) throw new Error("Unknown model");
  return model.detections
    .filter((item) => item.confidence >= request.confidence)
    .map((item) => structuredClone(item));
}
