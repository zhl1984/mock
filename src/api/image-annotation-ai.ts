import seed from "../../mock/data/image-annotation-ai-v1.json";
import { readMockStorage } from "./mock-storage";
import type { ImageAnnotationResult } from "@/views/image-annotation-workbench/types";
import { IMAGE_ANNOTATION_LABELS } from "@/views/image-annotation-workbench/labelColors";

export interface ImageAnnotationAiModel {
  id: string;
  name: string;
  labels?: string[];
}
export interface ImageAnnotationAiRequest {
  modelId: string;
  confidence: number;
}
interface Detection {
  label: string;
  confidence: number;
  x: number;
  y: number;
  width: number;
  height: number;
}
interface AiSeed {
  models: Array<ImageAnnotationAiModel & { detections: Detection[] }>;
  promptModels?: ImageAnnotationAiModel[];
}

/** 校验文件候选框及阈值，避免损坏样例生成越界或无效标注。 */
function isAiSeed(value: unknown): value is AiSeed {
  if (!value || typeof value !== "object" || !("models" in value)) return false;
  return (
    Array.isArray(value.models) &&
    value.models.length > 0 &&
    value.models.every((model: unknown) => {
      if (
        !model ||
        typeof model !== "object" ||
        !("id" in model) ||
        !("name" in model) ||
        !("detections" in model)
      )
        return false;
      return (
        typeof model.id === "string" &&
        typeof model.name === "string" &&
        Array.isArray(model.detections) &&
        model.detections.every((item: unknown) => {
          if (!item || typeof item !== "object") return false;
          const box = item as Record<string, unknown>;
          const { x, y, width, height, confidence } = box;
          return (
            typeof box.label === "string" &&
            IMAGE_ANNOTATION_LABELS.includes(box.label) &&
            typeof x === "number" &&
            Number.isFinite(x) &&
            x >= 0 &&
            typeof y === "number" &&
            Number.isFinite(y) &&
            y >= 0 &&
            typeof width === "number" &&
            width > 0 &&
            x + width <= 100 &&
            typeof height === "number" &&
            height > 0 &&
            y + height <= 100 &&
            typeof confidence === "number" &&
            Number.isFinite(confidence) &&
            confidence >= 0 &&
            confidence <= 1
          );
        })
      );
    })
  );
}

/** 使用统一文件/内置样例通道，缺少本地样例时回退到随项目交付的初始值。 */
async function readAiSeed(): Promise<AiSeed> {
  return (await readMockStorage("image-annotation-ai-v1", isAiSeed)) ?? seed;
}

/** 查询本次设计可体验的模拟模型，不借用真实模型服务的部署或权限语义。 */
export async function getImageAnnotationAiModels(): Promise<
  ImageAnnotationAiModel[]
> {
  const data = await readAiSeed();
  return data.models.map(({ id, name, detections }) => ({
    id,
    name,
    labels: [...new Set(detections.map((item) => item.label))],
  }));
}

/** 分割模型同样读取设计样例，旧版样例不包含该字段时使用内置目录。 */
export async function getImageAnnotationPromptModels(): Promise<
  ImageAnnotationAiModel[]
> {
  const data = await readAiSeed();
  const models = data.promptModels ?? seed.promptModels;
  if (
    !Array.isArray(models) ||
    !models.length ||
    models.some(
      (model) =>
        !model ||
        typeof model.id !== "string" ||
        typeof model.name !== "string",
    )
  )
    throw new Error("Invalid prompt models");
  return models.map(({ id, name }) => ({ id, name }));
}

/** 按模型和最低置信度筛选模拟框；身份和当前帧归属由工作台一次性分配。 */
export async function runImageAnnotationAi(
  request: ImageAnnotationAiRequest,
): Promise<Array<Omit<ImageAnnotationResult, "id" | "order">>> {
  if (
    !Number.isFinite(request.confidence) ||
    request.confidence < 0 ||
    request.confidence > 1
  )
    throw new Error("Invalid confidence");
  const data = await readAiSeed();
  const model = data.models.find((item) => item.id === request.modelId);
  if (!model) throw new Error("Unknown annotation model");
  return model.detections
    .filter((item) => item.confidence >= request.confidence)
    .map(({ label, x, y, width, height }) => ({
      label,
      x,
      y,
      width,
      height,
      shape: "rectangle",
      visible: true,
      isAiSuggestion: true,
    }));
}
