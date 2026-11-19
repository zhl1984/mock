import type { LlmMappedObject } from "@/api/llm-image-project/types";
import type { ImageAnnotationResult } from "./types";

/** 原图像素统一换算为工作台百分比；类别仍保留模型原值。 */
export function toCanvasResults(
  objects: LlmMappedObject[],
  width: number,
  height: number,
): ImageAnnotationResult[] {
  return objects.map((object, index) => ({
    id: object.id,
    label: object.label,
    order: index + 1,
    labelName: object.mappedLabel
      ? `${object.label} → ${object.mappedLabel}`
      : object.label,
    x: (object.bbox[0] / width) * 100,
    y: (object.bbox[1] / height) * 100,
    // 点及共线骨骼的包围盒允许零宽高，不为方便显示伪造预测范围。
    width: ((object.bbox[2] - object.bbox[0]) / width) * 100,
    height: ((object.bbox[3] - object.bbox[1]) / height) * 100,
    shape: object.geometry,
    visible: true,
    isAiSuggestion: true,
    points: object.points?.map((point) => ({
      x: (point.x / width) * 100,
      y: (point.y / height) * 100,
    })),
  }));
}

/**
 * 以稳定对象ID保留模型属性，几何和类别从当前画布读取。
 * 点和骨骼使用显式顶点；显隐只属于界面偏好，不删除隐藏目标。
 * JSON写回由API的同一映射契约完成，此处不猜测模型字段名。
 */
export function fromCanvasResults(
  results: ImageAnnotationResult[],
  objects: LlmMappedObject[],
  width: number,
  height: number,
): LlmMappedObject[] {
  // globals属于传统模板演示，LLM整图标签另在JSON中保存。
  return results
    .filter((result) => !result.isGlobalTag)
    .map((result) => {
      const original = objects.find((object) => object.id === result.id);
      const baseline = original
        ? toCanvasResults([original], width, height)[0]
        : undefined;
      // 未动几何保留原始精度，避免百分比浮点往返让已审样本变成新修订。
      if (
        original &&
        baseline &&
        baseline.x === result.x &&
        baseline.y === result.y &&
        baseline.width === result.width &&
        baseline.height === result.height &&
        JSON.stringify(baseline.points) === JSON.stringify(result.points)
      )
        return { ...original, label: result.label };
      const points = result.points?.map((point) => ({
        x: (point.x / 100) * width,
        y: (point.y / 100) * height,
      }));
      const geometry =
        original?.geometry ??
        (result.shape === "polygon" ? "polygon" : "rectangle");
      // 顶点决定非矩形图形边界，避免将点的显示尺寸写成模型坐标。
      const bbox: LlmMappedObject["bbox"] =
        geometry !== "rectangle" && points?.length
          ? [
              Math.min(...points.map((p) => p.x)),
              Math.min(...points.map((p) => p.y)),
              Math.max(...points.map((p) => p.x)),
              Math.max(...points.map((p) => p.y)),
            ]
          : [
              (result.x / 100) * width,
              (result.y / 100) * height,
              ((result.x + result.width) / 100) * width,
              ((result.y + result.height) / 100) * height,
            ];
      return {
        ...original,
        id: result.id,
        label: result.label,
        geometry,
        bbox,
        points,
        score: original?.score ?? null,
        attributes: original?.attributes ?? {},
      };
    });
}
