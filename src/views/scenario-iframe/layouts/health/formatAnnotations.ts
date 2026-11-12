import type { ScenarioIframeAnnotationsResult } from "@/views/scenario-iframe/api";

export interface HealthResultObject {
  id: number | null;
  name: string | null;
  labelId: number;
  labelAttributes: Record<string, unknown>;
  originObjectId: number | null;
  trackId: string | null;
  reviewAction: string | null;
  classAttributes: Record<string, unknown> | null;
}

export interface HealthAnnotationFrame {
  frameId: number;
  human: { objects: HealthResultObject[] };
  model: { objects: HealthResultObject[] };
}

/** 查看器直接 hydrate 的查询结果。人工帧单独给出，供保存身份回填。 */
export interface HealthAnnotationResults {
  itemId: string;
  annotationResultId: string | null;
  list: HealthAnnotationFrame[];
  frames: { frameId: number; objects: HealthResultObject[] }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 后端 frameId、id、labelId 是数字。安全整数原样保留，数字字符串也收回数字。 */
function readNumberId(value: unknown, field: string): number {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed) && String(parsed) === value) return parsed;
  }
  throw new Error(`${field} 无效或超出安全整数范围`);
}

function nullableNumberId(value: unknown, field: string): number | null {
  return value == null ? null : readNumberId(value, field);
}

/** 路由和结果单号仍用字符串比较，避免和 URL 参数类型不一致。 */
function normalizeId(value: unknown, field: string): string {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) return value;
  throw new Error(`${field} 无效或超出安全整数范围`);
}

function nullableId(value: unknown, field: string): string | null {
  return value == null ? null : normalizeId(value, field);
}

function nullableText(value: unknown, field: string): string | null {
  if (value == null) return null;
  if (typeof value !== "string") throw new Error(`${field} 格式异常`);
  return value;
}

function readAttributes(value: unknown): Record<string, unknown> {
  if (value == null) return {};
  if (!isRecord(value)) throw new Error("labelAttributes 必须为属性对象");
  return { ...value };
}

function readResultObject(value: unknown): HealthResultObject {
  if (!isRecord(value)) throw new Error("人工标注记录格式异常");
  const action = value.reviewAction;
  const geometry = value.classAttributes;
  if (action === "DELETE" ? geometry != null : !isRecord(geometry)) {
    throw new Error("人工标注 classAttributes 与 reviewAction 不匹配");
  }
  return {
    id: nullableNumberId(value.id, "对象 id"),
    name: nullableText(value.name, "name"),
    labelId: readNumberId(value.labelId, "labelId"),
    labelAttributes: readAttributes(value.labelAttributes),
    originObjectId: nullableNumberId(value.originObjectId, "originObjectId"),
    trackId: nullableText(value.trackId, "trackId"),
    reviewAction: action == null ? null : String(action),
    classAttributes: isRecord(geometry) ? { ...geometry } : null,
  };
}

function readFrameObjects(frame: Record<string, unknown>): {
  human: HealthResultObject[];
  model: HealthResultObject[];
} {
  if (!Array.isArray(frame.objects)) {
    throw new Error("标注查询 objects 列表格式异常");
  }
  const human: HealthResultObject[] = [];
  const model: HealthResultObject[] = [];
  for (const item of frame.objects) {
    if (
      !isRecord(item) ||
      (item.source !== "HUMAN" && item.source !== "MODEL")
    ) {
      throw new Error("标注查询 source 无效");
    }
    const parsed =
      item.source === "MODEL" && item.reviewAction == null
        ? readResultObject({ ...item, reviewAction: "ADD" })
        : readResultObject(item);
    (item.source === "HUMAN" ? human : model).push(parsed);
  }
  if (new Set(human.map((object) => object.id)).size !== human.length) {
    throw new Error("同帧人工标注 id 重复");
  }
  if (new Set(model.map((object) => object.id)).size !== model.length) {
    throw new Error("同帧模型标注 id 重复");
  }
  return { human, model };
}

/**
 * 把 queryAnnotations 的原始结果拆成人工/模型帧。
 * 查看器只补影像地址并绘制，不再请求标注 query。
 */
export function formatHealthAnnotationResults(
  data: ScenarioIframeAnnotationsResult,
  itemId: string,
): HealthAnnotationResults {
  const resultItemId = normalizeId(data?.itemId, "itemId");
  if (resultItemId !== itemId || !Array.isArray(data?.FRAME)) {
    throw new Error("标注查询结果范围异常");
  }
  const seen = new Set<number>();
  const list = data.FRAME.map((frame): HealthAnnotationFrame => {
    if (!isRecord(frame)) throw new Error("标注查询帧格式异常");
    const frameId = readNumberId(frame.frameId, "frameId");
    if (seen.has(frameId)) throw new Error("标注查询返回重复 frameId");
    seen.add(frameId);
    const objects = readFrameObjects(frame);
    return {
      frameId,
      human: { objects: objects.human },
      model: { objects: objects.model },
    };
  });
  return {
    itemId: resultItemId,
    annotationResultId: nullableId(
      data.annotationResultId,
      "annotationResultId",
    ),
    list,
    frames: list.map((frame) => ({
      frameId: frame.frameId,
      objects: frame.human.objects,
    })),
  };
}
