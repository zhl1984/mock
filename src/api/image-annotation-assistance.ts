import {
  getImageAnnotationPromptModels,
  runImageAnnotationAi,
  type ImageAnnotationAiRequest,
  getImageAnnotationProjectLabels,
} from "./image-annotation-ai";
import {
  encodeMask,
  maskBounds,
  maskDimensions,
} from "@/views/image-annotation-workbench/mask";
import { IMAGE_ANNOTATION_LABELS } from "@/views/image-annotation-workbench/labelColors";
import type {
  ImageAnnotationPoint,
  ImageAnnotationResult,
} from "@/views/image-annotation-workbench/types";

export type AiAnnotationMode = "model" | "prompt" | "auto";
/** API使用图像百分比坐标，面板显示的像素坐标在提交前转换。 */
export interface AiRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface AiLabelMapping {
  sourceLabel: string;
  targetLabel: string;
}
export type AiVisualPrompt =
  | { kind: "box"; box: AiRegion }
  | { kind: "point"; point: ImageAnnotationPoint };
export interface ImageAnnotationAssistanceRequest
  extends ImageAnnotationAiRequest {
  mode?: AiAnnotationMode;
  region?: AiRegion;
  mappings?: AiLabelMapping[];
  label?: string;
  prompt?: AiVisualPrompt;
  convertToPolygon?: boolean;
  imageWidth?: number;
  imageHeight?: number;
  projectLabelIds?: string[];
}

/** 项目预标注示例在区域内生成两个对象，标签仅允许来自固定示例目录。 */
async function simulateProject(
  request: ImageAnnotationAssistanceRequest,
): Promise<Array<Omit<ImageAnnotationResult, "id" | "order">>> {
  const options = await getImageAnnotationProjectLabels();
  const ids = [...new Set(request.projectLabelIds ?? [])];
  if (
    !ids.length ||
    ids.some((id) => !options.some((option) => option.id === id))
  )
    throw new Error("Invalid project labels");
  const labels = options.filter((option) => ids.includes(option.id));
  const region = request.region ?? { x: 0, y: 0, width: 100, height: 100 };
  // 使用选区相对比例，避免旧固定候选在任意用户选区内无结果或越界。
  return [0, 1].map((index) => ({
    label: labels[index % labels.length]!.label,
    x: region.x + region.width * (index === 0 ? 0.1 : 0.55),
    y: region.y + region.height * (index === 0 ? 0.15 : 0.4),
    width: region.width * 0.3,
    height: region.height * 0.45,
    shape: "rectangle",
    visible: true,
    isAiSuggestion: true,
  }));
}

/** 标注区域必须完整且位于图片内，空区域由调用方省略表示整图。 */
export function isAiRegionValid(region: AiRegion): boolean {
  return (
    Object.values(region).every(Number.isFinite) &&
    region.x >= 0 &&
    region.y >= 0 &&
    region.width > 0 &&
    region.height > 0 &&
    region.x + region.width <= 100 + 1e-9 &&
    region.y + region.height <= 100 + 1e-9
  );
}
/** 模拟分割生成八边轮廓；只模拟视觉提示的配置效果，不声称识别了图像内容。 */
async function simulatePrompt(
  request: ImageAnnotationAssistanceRequest,
): Promise<Array<Omit<ImageAnnotationResult, "id" | "order">>> {
  const models = await getImageAnnotationPromptModels();
  const model = models.find((item) => item.id === request.modelId);
  const mapping =
    request.modelId === "sam-3" ? request.mappings?.[0] : undefined;
  const label = mapping?.targetLabel ?? request.label;
  if (
    !model ||
    !label ||
    !IMAGE_ANNOTATION_LABELS.includes(label) ||
    !Number.isFinite(request.confidence) ||
    request.confidence < 0 ||
    request.confidence > 1 ||
    (request.modelId === "sam-3" &&
      (!request.mappings?.length ||
        new Set(request.mappings.map((item) => item.sourceLabel)).size !==
          request.mappings.length ||
        request.mappings.some(
          (item) =>
            !model.labels?.includes(item.sourceLabel) ||
            !IMAGE_ANNOTATION_LABELS.includes(item.targetLabel),
        ))) ||
    !request.prompt
  )
    throw new Error("Invalid segmentation request");
  const region = request.region ?? { x: 0, y: 0, width: 100, height: 100 };
  const prompt = request.prompt;
  const box =
    prompt.kind === "box"
      ? prompt.box
      : {
          x: Math.max(region.x, prompt.point.x - 6),
          y: Math.max(region.y, prompt.point.y - 8),
          width: Math.min(
            12,
            region.x + region.width - Math.max(region.x, prompt.point.x - 6),
          ),
          height: Math.min(
            16,
            region.y + region.height - Math.max(region.y, prompt.point.y - 8),
          ),
        };
  // 提示超出标注区域不能静默截断，保持用户选择的语义。
  if (
    !isAiRegionValid(box) ||
    box.x < region.x ||
    box.y < region.y ||
    box.x + box.width > region.x + region.width + 1e-9 ||
    box.y + box.height > region.y + region.height + 1e-9 ||
    (prompt.kind === "point" &&
      (!Number.isFinite(prompt.point.x) ||
        !Number.isFinite(prompt.point.y) ||
        prompt.point.x < region.x ||
        prompt.point.x > region.x + region.width ||
        prompt.point.y < region.y ||
        prompt.point.y > region.y + region.height))
  )
    throw new Error("Visual prompt outside region");
  const points = Array.from({ length: 8 }, (_, index) => {
    const angle = (index * Math.PI) / 4;
    return {
      x: box.x + box.width * (0.5 + 0.5 * Math.cos(angle)),
      y: box.y + box.height * (0.5 + 0.5 * Math.sin(angle)),
    };
  });
  const result = {
    ...box,
    label,
    visible: true,
    isAiSuggestion: true,
  };
  // 示例置信度为0.9，高于该值时返回空结果，使滑块配置实际生效。
  if (request.confidence > 0.9) return [];
  if (request.convertToPolygon)
    return [{ ...result, shape: "polygon", points }];
  const imageWidth = request.imageWidth ?? 2560;
  const imageHeight = request.imageHeight ?? 1440;
  // 未加载或损坏的原图尺寸不可用于建立栅格。
  if (
    !Number.isFinite(imageWidth) ||
    !Number.isFinite(imageHeight) ||
    imageWidth <= 0 ||
    imageHeight <= 0
  )
    throw new Error("Invalid image dimensions");
  const dimensions = maskDimensions(imageWidth, imageHeight);
  const pixels = new Uint8Array(dimensions.width * dimensions.height);
  // 像素中心落在椭圆内才填充，生成可继续用画刷/橡皮擦编辑的真实Mask游程。
  for (let y = 0; y < dimensions.height; y++) {
    const dy =
      (((y + 0.5) / dimensions.height) * 100 - box.y - box.height / 2) /
      (box.height / 2);
    for (let x = 0; x < dimensions.width; x++) {
      const dx =
        (((x + 0.5) / dimensions.width) * 100 - box.x - box.width / 2) /
        (box.width / 2);
      if (dx * dx + dy * dy <= 1) pixels[y * dimensions.width + x] = 1;
    }
  }
  const mask = encodeMask(pixels, dimensions.width, dimensions.height);
  const bounds = maskBounds(mask);
  return bounds ? [{ ...result, ...bounds, shape: "mask", mask }] : [];
}

/** 三种方式统一返回当前帧候选；工作台负责身份、原子历史和迟到请求隔离。 */
export async function runImageAnnotationAssistance(
  request: ImageAnnotationAssistanceRequest,
): Promise<Array<Omit<ImageAnnotationResult, "id" | "order">>> {
  if (request.region && !isAiRegionValid(request.region))
    throw new Error("Invalid region");
  if (request.mode === "prompt") return simulatePrompt(request);
  if (request.mode === "model" && request.projectLabelIds)
    return simulateProject(request);
  // 两种检测方式共用区域过滤，只接受完整框，不通过裁切改变对象尺寸。
  const region = request.region;
  const detections = (await runImageAnnotationAi(request)).filter(
    (detection) =>
      !region ||
      (detection.x >= region.x &&
        detection.y >= region.y &&
        detection.x + detection.width <= region.x + region.width &&
        detection.y + detection.height <= region.y + region.height),
  );
  if (request.mode !== "auto") return detections;
  const mappings = request.mappings ?? [];
  if (
    !mappings.length ||
    new Set(mappings.map((item) => item.sourceLabel)).size !==
      mappings.length ||
    mappings.some((item) => !IMAGE_ANNOTATION_LABELS.includes(item.targetLabel))
  )
    throw new Error("Invalid label mapping");
  return detections.flatMap((detection) => {
    const mapped = mappings.find(
      (item) => item.sourceLabel === detection.label,
    );
    if (!mapped) return [];
    return [{ ...detection, label: mapped.targetLabel }];
  });
}
