import type { ViewerObject } from "../types";

/** 只接受普通 JSON 对象，避免帧分组或空值被当成绘制对象。 */
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/** 展开初始化 FRAME；完整解析成功后才让 Viewer 替换既有列表。 */
export function readFrameAnnotations(value: unknown) {
  if (!Array.isArray(value)) return null;
  const entries: { item: ViewerObject; drawing: Record<string, unknown> }[] =
    [];
  for (const frame of value) {
    const group = record(frame);
    if (!group || !Array.isArray(group.objects)) return null;
    for (const value of group.objects) {
      const drawing = record(value);
      if (
        !drawing ||
        (typeof drawing.id !== "string" && typeof drawing.id !== "number")
      )
        return null;
      const front = record(record(drawing.classAttributes)?.frontObject);
      const frameId = drawing.frameId ?? group.frameId;
      if (typeof frameId !== "number") return null;
      entries.push({
        item: {
          id: String(drawing.id),
          name: typeof drawing.name === "string" ? drawing.name : "",
          labelId: typeof drawing.labelId === "number" ? drawing.labelId : null,
          frameId,
          // 保留测试查看器对缺失时间的初始展示，绝不读取旧 _meta。
          time: typeof front?.time === "number" ? front.time : 0,
        },
        drawing,
      });
    }
  }
  return entries;
}

/** 编辑只更新 Viewer 负责的字段，保留原始接口身份、属性及绘制扩展。 */
export function updateSceneAnnotation(
  item: ViewerObject,
  drawing: Record<string, unknown> = {},
) {
  const labelAttributes = { ...record(drawing.labelAttributes) };
  delete labelAttributes._meta;
  const classAttributes = record(drawing.classAttributes);
  // 列表新增没有绘图工具输出；仅提供明确的测试空矩形，不伪造坐标。
  // 已有对象保留真实业务字段和完整几何，不被新增默认值覆盖。
  const defaults =
    Object.keys(drawing).length === 0
      ? {
          generationType: "MANUAL",
          source: "HUMAN",
          reviewAction: "ADD",
          originObjectId: null,
          trackId: null,
        }
      : {};
  const frontObject = record(classAttributes?.frontObject) ?? {
    frameIndex: 0,
    geometry: { points: [] },
    type: "RECTANGLE",
  };
  return {
    ...defaults,
    ...drawing,
    id: drawing.id ?? item.id,
    name: item.name,
    labelId: item.labelId,
    frameId: item.frameId,
    labelAttributes,
    classAttributes: {
      modelObject: null,
      ...classAttributes,
      frontObject: {
        ...frontObject,
        time: item.time,
      },
    },
  };
}
