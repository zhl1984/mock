import type {
  ScenarioIframeAnnotationObject,
  ScenarioIframeClassAttributes,
  ScenarioIframeGenerationType,
  ScenarioIframeJson,
} from "@/api/scenario-iframe";

type JsonObject = { [key: string]: ScenarioIframeJson };
type Point2 = { x: number; y: number };
type Point3 = Point2 & { z: number };

/** 历史 PC 结果直接保存几何，新结果使用 modelObject/frontObject 包装。 */
type RoadPcClassAttributes = ScenarioIframeClassAttributes | JsonObject;
type RoadPcAnnotationObject = Omit<
  ScenarioIframeAnnotationObject,
  "classAttributes"
> & { classAttributes: RoadPcClassAttributes | null };

/** 仅向 PC 传递 JSON 投影；Three.js 对象仍由 PC 原有渲染工具创建。 */
export interface RoadPcObjectProjection {
  id: string;
  backId: string;
  frontId: string;
  uuid: string;
  classId: string;
  labelId: string;
  name: string | null;
  source: "MODEL" | "HUMAN";
  sourceType: "MODEL" | "HUMAN";
  sourceId?: string;
  trackId: string | null;
  generationType: ScenarioIframeGenerationType | null;
  /** 仅供 PC 编辑的投影；接口状态唯一来自 classAttributes.keyFrame。 */
  isKeyFrame: boolean;
  trackName?: string;
  originObjectId: string | null;
  reviewAction: ScenarioIframeAnnotationObject["reviewAction"];
  labelAttributes: JsonObject;
  attrs: JsonObject;
  classAttributes: RoadPcClassAttributes | null;
  confidence: number;
  createdBy: number | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  objType: "3D_BOX" | "2D_RECT" | "2D_BOX";
  viewIndex?: number;
  points?: Point2[];
  center3D?: Point3;
  size3D?: Point3;
  rotation3D?: Point3;
}

/** 仅接受对象形 JSON，避免数组和字符串被误当几何字段集合。 */
function isRecord(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** JSON 克隆隔离渲染端原地变更，不改变数值、false、数组等属性内容。 */
function copyJson<T extends ScenarioIframeJson>(value: T): T {
  return structuredClone(value);
}

/** 保留出错对象身份，调用方不能把无法解码的对象当成正常空结果。 */
function invalid(objectId: string | number, field: string): never {
  throw new Error(
    `PC 对象 ${objectId} 的 ${field} 无法恢复，请核对道路几何协议。`,
  );
}

/** 不执行隐式数字转换，防止缺失、字符串和非有限值生成错误空间坐标。 */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** 恢复完整三维向量；坐标系和单位保持服务端原值。 */
function point3(value: unknown, id: string | number, field: string): Point3 {
  if (
    !isRecord(value) ||
    !isFiniteNumber(value.x) ||
    !isFiniteNumber(value.y) ||
    !isFiniteNumber(value.z)
  )
    invalid(id, field);
  return { x: value.x, y: value.y, z: value.z };
}

/**
 * 将公共结果转换为 PC 渲染投影，不处理对象归属、来源覆盖或保存 DTO。
 * 接受历史 PC 平铺几何及新版 frontObject flat/contour；MODEL-only 支持平铺和 geometry 包装。
 * 仅支持 PC 现有的三维框、相机矩形和八点框；其他协议明确报错，禁止造默认框。
 */
export function decodeRoadPcObject(
  object: RoadPcAnnotationObject,
): RoadPcObjectProjection {
  // 删除墓碑必须留在公共人工层，不能要求它具有可绘制几何。
  if (object.reviewAction === "DELETE") invalid(object.id, "DELETE 墓碑");
  const attributes = object.classAttributes;
  // 包装字段出现后严格按新协议恢复，损坏的包装不能偷偷回退成历史几何。
  const wrapped =
    attributes !== null &&
    ("frontObject" in attributes || "modelObject" in attributes);
  const front = attributes?.frontObject;
  const hasFront = front !== null && front !== undefined;
  const representation = wrapped
    ? hasFront
      ? front
      : attributes?.modelObject
    : attributes;
  if (!isRecord(representation))
    invalid(object.id, hasFront ? "frontObject" : "modelObject");
  const geometry =
    hasFront || !wrapped
      ? (representation.contour ?? representation)
      : "geometry" in representation
        ? representation.geometry
        : representation;
  // 预标注模型可直接存坐标；显式损坏的 geometry 不能回退到平铺字段。
  if (!isRecord(geometry))
    invalid(object.id, hasFront ? "contour" : "geometry");
  const restoredGeometry = readGeometry(geometry, representation, object.id);
  // 业务字段以公共结果为准，几何内的旧 meta 不能覆盖标签、来源或对象名称。
  const labelAttributes = object.labelAttributes ?? {};
  if (!isRecord(labelAttributes)) invalid(object.id, "labelAttributes");
  const savedFrontId = representation.frontId ?? representation.id;
  const frontId =
    (hasFront || !wrapped) && typeof savedFrontId === "string" && savedFrontId
      ? savedFrontId
      : String(object.id);
  const meta = isRecord(representation.meta) ? representation.meta : {};
  const sourceId = representation.sourceId ?? meta.sourceId;
  const trackName = representation.trackName ?? meta.trackName;
  const result: RoadPcObjectProjection = {
    id: String(object.id),
    backId: String(object.id),
    frontId,
    uuid: frontId,
    classId: String(object.labelId),
    labelId: String(object.labelId),
    name: object.name,
    source: object.source,
    sourceType: object.source,
    trackId: object.trackId,
    generationType: object.generationType ?? null,
    // 不读取废弃 frontObject 及对象顶层标记，缺失或非布尔值统一为 false。
    isKeyFrame: attributes?.keyFrame === true,
    originObjectId:
      object.originObjectId === null ? null : String(object.originObjectId),
    reviewAction: object.reviewAction,
    labelAttributes: copyJson(labelAttributes),
    attrs: copyJson(labelAttributes),
    classAttributes: structuredClone(attributes),
    confidence: object.confidence,
    createdBy: object.createdBy,
    createdByName: object.createdByName,
    createdAt: object.createdAt,
    updatedAt: object.updatedAt,
    ...restoredGeometry,
  };
  // 只保留实际存在的来源标识和轨迹名称，不生成模型运行或业务轨迹身份。
  if (typeof sourceId === "string" || typeof sourceId === "number")
    result.sourceId = String(sourceId);
  if (typeof trackName === "string") result.trackName = trackName;
  return result;
}

/** 查询和保存共用几何校验，避免写入无法恢复的坐标或相机索引。 */
function readGeometry(
  geometry: JsonObject,
  representation: JsonObject,
  id: string | number,
): Pick<
  RoadPcObjectProjection,
  "objType" | "center3D" | "size3D" | "rotation3D" | "points" | "viewIndex"
> {
  const rawType = representation.type ?? representation.objType;
  const typeMap: Record<string, RoadPcObjectProjection["objType"]> = {
    "3D_BOX": "3D_BOX",
    "3d": "3D_BOX",
    "2D_RECT": "2D_RECT",
    rect: "2D_RECT",
    "2D_BOX": "2D_BOX",
    box2d: "2D_BOX",
  };
  const objType = typeof rawType === "string" ? typeMap[rawType] : undefined;
  if (!objType) invalid(id, `type (${String(rawType)})`);
  const result: Pick<
    RoadPcObjectProjection,
    "objType" | "center3D" | "size3D" | "rotation3D" | "points" | "viewIndex"
  > = { objType };
  if (objType === "3D_BOX") {
    result.center3D = point3(geometry.center3D, id, "center3D");
    result.rotation3D = point3(geometry.rotation3D, id, "rotation3D");
    const size = point3(geometry.size3D, id, "size3D");
    if (size.x <= 0 || size.y <= 0 || size.z <= 0) invalid(id, "size3D");
    result.size3D = size;
    return result;
  }
  // 多相机二维对象必须携带相机索引；不能默认为第一个相机。
  const viewIndex = geometry.viewIndex ?? representation.viewIndex;
  if (
    !isFiniteNumber(viewIndex) ||
    !Number.isInteger(viewIndex) ||
    viewIndex < 0
  )
    invalid(id, "viewIndex");
  result.viewIndex = viewIndex;
  const points = geometry.points;
  if (
    !Array.isArray(points) ||
    (objType === "2D_BOX" ? points.length !== 8 : points.length < 2)
  )
    invalid(id, "points");
  result.points = points.map((point) => {
    if (
      !isRecord(point) ||
      !isFiniteNumber(point.x) ||
      !isFiniteNumber(point.y)
    )
      invalid(id, "points");
    return { x: point.x, y: point.y };
  });
  return result;
}

/** 包装已序列化 PC 几何；仅更新模型几何，保留真实模型扩展字段，不推测模型类别。 */
export function encodeRoadPcObject(
  geometry: JsonObject,
  frontId: string,
  originalModelObject?: ScenarioIframeJson,
): ScenarioIframeClassAttributes {
  if (!frontId.trim()) throw new Error("PC 几何保存缺少 frontId。");
  const { objType: _objType, ...coordinates } = readGeometry(
    geometry,
    geometry,
    frontId,
  );
  // 保存仍沿用 PC 原 type，而不是自行发明算法类型名称。
  const type = geometry.type ?? geometry.objType;
  const model = isRecord(originalModelObject)
    ? copyJson(originalModelObject)
    : {};
  // 历史模型扩展不能回写废弃标记，正式状态只保存到外层 keyFrame。
  delete model.isKeyFrame;
  return {
    // 每次按当前编辑状态写入，显式 false 及缺省值都不会沿用旧 JSON 标记。
    keyFrame: geometry.isKeyFrame === true,
    frontObject: {
      id: frontId,
      type,
      ...coordinates,
    },
    modelObject: { ...model, type, geometry: coordinates },
  };
}
