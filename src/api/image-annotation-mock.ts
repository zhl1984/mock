import {
  createInitialImageAnnotationComments,
  createInitialImageAnnotationResults,
} from "@/views/image-annotation-workbench/mock-data";
import type {
  AnnotationSequence,
  ImageAnnotationComment,
  ImageAnnotationResult,
} from "@/views/image-annotation-workbench/types";
import { readMockStorage, writeMockStorage } from "./mock-storage";

/** 每个样本独立保存结果、批注、标注提交状态和最近质检结论。 */
export interface ImageAnnotationSnapshot {
  sequence?: AnnotationSequence;
  results: ImageAnnotationResult[];
  comments: ImageAnnotationComment[];
  status: "draft" | "saved" | "submitted";
  review?: {
    decision: "pass" | "reject";
    reason: string;
    type: ImageAnnotationComment["type"];
  };
}

/** 收窄未知缓存，后续字段检查不依赖类型断言。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** 校验图形基础字段及可选坐标，避免损坏数据进入画布。 */
function isResult(value: unknown): value is ImageAnnotationResult {
  if (!isRecord(value)) return false;
  const point = (item: unknown): boolean =>
    isRecord(item) && typeof item.x === "number" && typeof item.y === "number";
  return (
    typeof value.id === "string" &&
    typeof value.label === "string" &&
    ["order", "x", "y", "width", "height"].every(
      (key) => typeof value[key] === "number",
    ) &&
    typeof value.visible === "boolean" &&
    typeof value.isAiSuggestion === "boolean" &&
    ["labelName", "customText1", "customText2", "customRadio"].every(
      (key) => value[key] === undefined || typeof value[key] === "string",
    ) &&
    (value.isGlobalTag === undefined ||
      typeof value.isGlobalTag === "boolean") &&
    (value.shape === undefined ||
      ["rectangle", "point", "skeleton", "line", "polygon", "cuboid"].includes(
        String(value.shape),
      )) &&
    (value.points === undefined ||
      (Array.isArray(value.points) && value.points.every(point))) &&
    (value.depthOffset === undefined || point(value.depthOffset)) &&
    (value.customCheckboxes === undefined ||
      (Array.isArray(value.customCheckboxes) &&
        value.customCheckboxes.every((item) => typeof item === "string")))
  );
}

/** 校验右侧批注必需字段，空列表属于有效保存结果。 */
function isComment(value: unknown): value is ImageAnnotationComment {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.order === "number" &&
    typeof value.labelName === "string" &&
    typeof value.reason === "string" &&
    (value.type === "must-fix" || value.type === "suggestion")
  );
}

/** 跨帧轨迹需完整校验，旧单帧文件仍能按原结果恢复。 */
function isSequence(value: unknown): value is AnnotationSequence {
  if (
    !isRecord(value) ||
    !Array.isArray(value.globals) ||
    !Array.isArray(value.tracks)
  )
    return false;
  return (
    value.globals.every(isResult) &&
    value.tracks.every((track: unknown) => {
      if (!isRecord(track) || typeof track.id !== "string") return false;
      return [track.keyframes, track.interpolated].every(
        (frames) =>
          isRecord(frames) &&
          Object.entries(frames).every(
            ([frame, result]) =>
              Number.isInteger(Number(frame)) &&
              Number(frame) > 0 &&
              isResult(result),
          ),
      );
    })
  );
}

/** 校验样本快照；损坏记录交由页面反馈，不回填默认样例。 */
function isSnapshot(value: unknown): value is ImageAnnotationSnapshot {
  if (!isRecord(value)) return false;
  const review = value.review;
  return (
    (value.sequence === undefined || isSequence(value.sequence)) &&
    Array.isArray(value.results) &&
    value.results.every(isResult) &&
    Array.isArray(value.comments) &&
    value.comments.every(isComment) &&
    (value.status === "draft" ||
      value.status === "saved" ||
      value.status === "submitted") &&
    (review === undefined ||
      (isRecord(review) &&
        (review.decision === "pass" || review.decision === "reject") &&
        typeof review.reason === "string" &&
        (review.type === "must-fix" || review.type === "suggestion")))
  );
}

/** 按样本读取已保存设计数据；仅首次无记录时返回独立种子。 */
export async function readImageAnnotationMock(
  sampleId: string,
): Promise<ImageAnnotationSnapshot> {
  return (
    (await readMockStorage(
      `image-annotation-mock:${sampleId}`,
      isSnapshot,
    )) ?? {
      results: createInitialImageAnnotationResults(),
      comments: createInitialImageAnnotationComments(),
      status: "draft",
    }
  );
}

/** 显式保存当前样本快照；写入失败向调用方抛出，避免误报保存成功。 */
export async function saveImageAnnotationMock(
  sampleId: string,
  snapshot: ImageAnnotationSnapshot,
): Promise<void> {
  await writeMockStorage(`image-annotation-mock:${sampleId}`, snapshot);
}
