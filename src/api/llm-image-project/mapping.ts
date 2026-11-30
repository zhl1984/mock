import type { JsonValue, LlmMappedObject, LlmResultMapping } from "./types";
import { llmError } from "./messages";

/** 仅接受自有对象属性和数组索引，避免原型链读取及表达式执行。 */
function pathParts(path: string): string[] {
  const normalized = path
    .trim()
    .replace(/^\$\.?/, "")
    .replace(/\[(\d+)\]/g, ".$1");
  if (!normalized) return [];
  const parts = normalized.split(".");
  if (
    parts.some(
      (part) =>
        !part ||
        ["__proto__", "constructor", "prototype"].includes(part) ||
        /[[\]$()]/.test(part),
    )
  )
    throw llmError("invalidPath");
  return parts;
}

/** JSON树只允许普通记录；数组元素需要由显式索引访问。 */
function isRecord(
  value: JsonValue | undefined,
): value is Record<string, JsonValue> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 读取字段路径时不访问继承属性；缺失与合法null分别保留。 */
export function readJsonPath(
  value: JsonValue,
  path: string,
): JsonValue | undefined {
  let current: JsonValue | undefined = value;
  for (const part of pathParts(path)) {
    if (
      current === null ||
      typeof current !== "object" ||
      !Object.prototype.hasOwnProperty.call(current, part)
    )
      return undefined;
    current = Array.isArray(current) ? current[Number(part)] : current[part];
  }
  return current;
}

/** 返回独立JSON副本；只创建数据容器，不修改模型原始快照。 */
export function writeJsonPath(
  value: JsonValue,
  path: string,
  replacement: JsonValue,
): JsonValue {
  const parts = pathParts(path);
  if (!parts.length) return structuredClone(replacement);
  const root = structuredClone(value);
  if (root === null || typeof root !== "object") throw llmError("invalidJson");
  let node: JsonValue = root;
  parts.forEach((part, index) => {
    if (node === null || typeof node !== "object")
      throw llmError("invalidPath");
    const last = index === parts.length - 1;
    const key = Array.isArray(node) ? Number(part) : part;
    if (Array.isArray(node)) {
      if (!Number.isSafeInteger(key) || Number(key) < 0 || Number(key) > 10000)
        throw llmError("invalidPath");
      if (last) node[Number(key)] = structuredClone(replacement);
      else {
        node[Number(key)] ??= /^\d+$/.test(parts[index + 1] ?? "") ? [] : {};
        node = node[Number(key)]!;
      }
    } else {
      if (last) node[part] = structuredClone(replacement);
      else {
        node[part] ??= /^\d+$/.test(parts[index + 1] ?? "") ? [] : {};
        node = node[part]!;
      }
    }
  });
  return root;
}

/** 几何必须是有限数字，不做夹紧或交换端点来掩盖坏预测。 */
function numbers(value: JsonValue | undefined, length?: number): number[] {
  if (
    !Array.isArray(value) ||
    (length !== undefined && value.length !== length) ||
    !value.every(
      (item): item is number =>
        typeof item === "number" && Number.isFinite(item),
    )
  )
    throw llmError("invalidCoordinates");
  return value;
}

/** 按项目声明的图形结构解析，所有输出几何统一到原图像素。 */
function geometry(
  value: JsonValue | undefined,
  mapping: LlmResultMapping,
  width: number,
  height: number,
) {
  const scaleX = mapping.coordinateSpace === "normalized" ? width : 1;
  const scaleY = mapping.coordinateSpace === "normalized" ? height : 1;
  if (!(width > 0 && height > 0)) throw llmError("invalidCoordinates");
  if (mapping.geometry === "rectangle") {
    const [x, y, a, b] = numbers(value, 4) as [number, number, number, number];
    const right = mapping.coordinateFormat === "xywh" ? x + a : a;
    const bottom = mapping.coordinateFormat === "xywh" ? y + b : b;
    const bbox: [number, number, number, number] = [
      x * scaleX,
      y * scaleY,
      right * scaleX,
      bottom * scaleY,
    ];
    if (
      bbox[0] < 0 ||
      bbox[1] < 0 ||
      bbox[2] > width ||
      bbox[3] > height ||
      bbox[0] >= bbox[2] ||
      bbox[1] >= bbox[3]
    )
      throw llmError("invalidCoordinates");
    return { bbox };
  }
  // 点为[x,y]，多边形及骨骼为[[x,y],...]；不猜测任意嵌套数组含义。
  const values = mapping.geometry === "point" ? [value] : value;
  if (
    !Array.isArray(values) ||
    !values.length ||
    (mapping.geometry === "polygon" && values.length < 3)
  )
    throw llmError("invalidCoordinates");
  const points = values.map((point) => {
    const [x, y] = numbers(point, 2) as [number, number];
    const p = { x: x * scaleX, y: y * scaleY };
    if (p.x < 0 || p.y < 0 || p.x > width || p.y > height)
      throw llmError("invalidCoordinates");
    return p;
  });
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  return {
    bbox: [
      Math.min(...xs),
      Math.min(...ys),
      Math.max(...xs),
      Math.max(...ys),
    ] as [number, number, number, number],
    points,
  };
}

/** 解析任意JSON映射；未声明的路径不生成伪字段，已声明但缺失的路径报错。 */
export function previewLlmResult(
  value: JsonValue,
  mapping: LlmResultMapping,
  width: number,
  height: number,
  templateMappings: Record<string, string> = {},
): {
  objects: LlmMappedObject[];
  tags: Record<string, JsonValue>;
  caption: string;
} {
  if (value === null || typeof value !== "object")
    throw llmError("invalidJson");
  const targets = mapping.objectsPath
    ? readJsonPath(value, mapping.objectsPath)
    : [];
  if (!Array.isArray(targets)) throw llmError("missingObjects");
  const objects = targets.map((target, index): LlmMappedObject => {
    const label = readJsonPath(target, mapping.labelPath);
    if (typeof label !== "string" || !label.trim())
      throw llmError("invalidLabel");
    const attributeValue = mapping.attributesPath
      ? readJsonPath(target, mapping.attributesPath)
      : undefined;
    // score可直接作为单字段映射，其他记录作为完整对象属性保留。
    const attributes = isRecord(attributeValue)
      ? attributeValue
      : attributeValue === undefined
        ? {}
        : {
            [mapping.attributesPath.split(".").at(-1) ?? "score"]:
              attributeValue,
          };
    const scoreValue = attributes.score;
    if (
      scoreValue !== undefined &&
      scoreValue !== null &&
      (typeof scoreValue !== "number" || scoreValue < 0 || scoreValue > 1)
    )
      throw llmError("invalidScore");
    return {
      id: "object-" + (index + 1),
      label,
      mappedLabel: templateMappings[label],
      ...geometry(
        readJsonPath(target, mapping.geometryPath),
        mapping,
        width,
        height,
      ),
      geometry: mapping.geometry,
      score: typeof scoreValue === "number" ? scoreValue : null,
      attributes,
    };
  });
  const tags = mapping.tagsPath ? readJsonPath(value, mapping.tagsPath) : {};
  const caption = mapping.captionPath
    ? readJsonPath(value, mapping.captionPath)
    : "";
  if (!isRecord(tags)) throw llmError("invalidTags");
  if (typeof caption !== "string") throw llmError("invalidCaption");
  return { objects, tags, caption };
}

/** 把2D修订写回原JSON结构，未知字段及目标内未映射属性保持不变。 */
export function replaceMappedOutput(
  value: JsonValue,
  mapping: LlmResultMapping,
  objects: LlmMappedObject[],
  tags: Record<string, JsonValue>,
  caption: string,
  width: number,
  height: number,
): JsonValue {
  let current = structuredClone(value);
  const previous = mapping.objectsPath
    ? readJsonPath(value, mapping.objectsPath)
    : [];
  if (mapping.objectsPath) {
    const targets = objects.map((object): JsonValue => {
      const originalIndex = Number(object.id.replace("object-", "")) - 1;
      let target: JsonValue = Array.isArray(previous)
        ? structuredClone(previous[originalIndex] ?? {})
        : {};
      const sx = mapping.coordinateSpace === "normalized" ? width : 1;
      const sy = mapping.coordinateSpace === "normalized" ? height : 1;
      const [x1, y1, x2, y2] = object.bbox;
      const coordinates: JsonValue =
        mapping.geometry === "rectangle"
          ? [
              x1 / sx,
              y1 / sy,
              (mapping.coordinateFormat === "xywh" ? x2 - x1 : x2) / sx,
              (mapping.coordinateFormat === "xywh" ? y2 - y1 : y2) / sy,
            ]
          : mapping.geometry === "point"
            ? [x1 / sx, y1 / sy]
            : (object.points ?? []).map((point) => [
                point.x / sx,
                point.y / sy,
              ]);
      target = writeJsonPath(target, mapping.labelPath, object.label);
      target = writeJsonPath(target, mapping.geometryPath, coordinates);
      if (mapping.attributesPath) {
        const attribute = readJsonPath(target, mapping.attributesPath);
        // 标量映射不限于score；保留该字段的原值及人工明确设置的null。
        const key = pathParts(mapping.attributesPath).at(-1) ?? "score";
        target = writeJsonPath(
          target,
          mapping.attributesPath,
          isRecord(attribute)
            ? object.attributes
            : Object.prototype.hasOwnProperty.call(object.attributes, key)
              ? object.attributes[key]!
              : (attribute ?? null),
        );
      }
      return target;
    });
    current = writeJsonPath(current, mapping.objectsPath, targets);
  }
  if (mapping.tagsPath)
    current = writeJsonPath(current, mapping.tagsPath, tags);
  if (mapping.captionPath)
    current = writeJsonPath(current, mapping.captionPath, caption);
  // 保存前同样校验，避免画布反向转换产生不可再次读取的结果。
  previewLlmResult(current, mapping, width, height);
  return current;
}
