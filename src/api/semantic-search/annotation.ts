import { i18n } from "@/locales";
import { remoteRequest } from "./remote";

export const ROAD_TAG_KEYS = [
  "roadType",
  "roadShape",
  "weather",
  "lighting",
  "visibility",
  "surface",
  "trafficDensity",
  "laneMarkings",
  "trafficLights",
  "pedestrians",
  "cyclists",
  "obstacles",
  "construction",
  "riskLevel",
  "drivableArea",
  "riskFactors",
  "sceneDescription",
  "uncertainty",
] as const;
export type RoadTagKey = (typeof ROAD_TAG_KEYS)[number];
export type DetectionCategory = "car" | "traffic_sign" | "barrier";
export interface ImageDetection {
  id: string;
  label: DetectionCategory;
  bbox: [number, number, number, number];
  /** 模型自评，不是经校准的检测器置信度。 */
  score: number | null;
}
export type AnnotationSection = "objects" | "caption" | "tags";
export interface ImageAnnotation {
  sampleId: string;
  model: string;
  revision: string;
  schemaVersion: "road-v1";
  sceneId?: number;
  promptVersion?: string;
  width: number;
  height: number;
  tags: Partial<Record<RoadTagKey, string>>;
  caption: string;
  objects: ImageDetection[];
  sectionErrors?: Partial<Record<AnnotationSection, string>>;
}
export interface AnnotationRequest {
  userId: string;
  searchId: string;
  taskId: string;
  sampleId: string;
}
export interface TemporaryAnnotation {
  status: "waiting" | "running" | "done" | "failed";
  result?: ImageAnnotation;
  error?: string;
}

/** 逐项验证图文结果，避免非法坐标或缺失标签在详情中伪装成成功。 */
export function isImageAnnotation(value: unknown): value is ImageAnnotation {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ImageAnnotation>;
  if (
    typeof item.sampleId !== "string" ||
    // The API identifies the deployed model independently of the annotation schema.
    typeof item.model !== "string" ||
    !item.model.trim() ||
    typeof item.revision !== "string" ||
    !item.revision ||
    item.schemaVersion !== "road-v1" ||
    (item.sceneId !== undefined &&
      (!Number.isSafeInteger(item.sceneId) || item.sceneId <= 0)) ||
    (item.promptVersion !== undefined &&
      (typeof item.promptVersion !== "string" ||
        !/^[a-f0-9]{64}$/.test(item.promptVersion))) ||
    typeof item.width !== "number" ||
    !Number.isFinite(item.width) ||
    item.width <= 0 ||
    typeof item.height !== "number" ||
    !Number.isFinite(item.height) ||
    item.height <= 0 ||
    !item.tags ||
    typeof item.tags !== "object" ||
    Array.isArray(item.tags) ||
    typeof item.caption !== "string" ||
    !Array.isArray(item.objects) ||
    item.objects.length > 30
  )
    return false;
  if (item.sectionErrors === null) return false;
  const errors = item.sectionErrors ?? {};
  if (
    typeof errors !== "object" ||
    Array.isArray(errors) ||
    Object.entries(errors).some(
      ([key, error]) =>
        !["objects", "caption", "tags"].includes(key) ||
        typeof error !== "string" ||
        !error.trim(),
    ) ||
    Object.keys(errors).length === 3
  )
    return false;
  // Failed sections carry empty values plus an explicit error; siblings remain strictly validated.
  if (
    errors.tags
      ? Object.keys(item.tags).length !== 0
      : Object.keys(item.tags).length !== 18 ||
        !ROAD_TAG_KEYS.every(
          (key) =>
            typeof item.tags?.[key] === "string" && !!item.tags[key]?.trim(),
        )
  )
    return false;
  if (errors.caption ? item.caption !== "" : !item.caption.trim()) return false;
  if (errors.objects && item.objects.length !== 0) return false;
  const width = item.width,
    height = item.height;
  return item.objects.every((detection: unknown) => {
    if (!detection || typeof detection !== "object") return false;
    const object = detection as Partial<ImageDetection>;
    const box = object.bbox;
    return (
      typeof object.id === "string" &&
      !!object.id &&
      ["car", "traffic_sign", "barrier"].includes(object.label ?? "") &&
      Array.isArray(box) &&
      box.length === 4 &&
      box.every((n) => typeof n === "number" && Number.isFinite(n)) &&
      0 <= box[0]! &&
      box[0]! < box[2]! &&
      box[2]! <= width &&
      0 <= box[1]! &&
      box[1]! < box[3]! &&
      box[3]! <= height &&
      (object.score === null ||
        (typeof object.score === "number" &&
          Number.isFinite(object.score) &&
          object.score >= 0 &&
          object.score <= 1))
    );
  });
}

/** 调用本用户当前重排过线图片的临时标注接口；返回值仅供页面内存使用。 */
export async function annotateSearchImage(
  request: AnnotationRequest,
): Promise<ImageAnnotation> {
  const result = await remoteRequest<unknown>(
    "POST",
    "/multimodal/annotate",
    request,
    // Match prompt preview: leave time for the model's 600-second queue and inference budget.
    { timeout: 660000 },
  );
  if (!isImageAnnotation(result) || result.sampleId !== request.sampleId)
    throw new Error(i18n.global.t("semanticSearch.invalidResponse"));
  return result;
}
