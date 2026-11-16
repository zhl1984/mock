import type { AnnotationObject, DesignConfig, DesignSample } from "./types";

/** 设计素材固定为1000×600画布；坐标不得被当成其他原图尺寸导出。 */
export const DESIGN_WIDTH = 1000;
export const DESIGN_HEIGHT = 600;

/**
 * 用鞋带公式计算闭合多边形面积，导出与准入共享同一几何含义。
 * @param points 顶点按边界顺序排列，不重复首点。
 * @returns 画布像素平方；不受顺时针或逆时针方向影响。
 */
export function polygonArea(points: [number, number][]): number {
  return (
    Math.abs(
      points.reduce((sum, point, index) => {
        const next = points[(index + 1) % points.length]!;
        return sum + point[0] * next[1] - next[0] * point[1];
      }, 0),
    ) / 2
  );
}

/** 有向叉积用于判断非相邻边相交，不能把自交图形当成合法分割。 */
function cross(a: number[], b: number[], c: number[]): number {
  return (b[0]! - a[0]!) * (c[1]! - a[1]!) - (b[1]! - a[1]!) * (c[0]! - a[0]!);
}

/** 非相邻边接触或交叉均拒绝；重复闭合点由点唯一性检查处理。 */
function selfIntersects(points: [number, number][]): boolean {
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      // 邻接边的共有端点属于正常闭合边界。
      if (j === i + 1 || (i === 0 && j === points.length - 1)) continue;
      const a = points[i]!,
        b = points[(i + 1) % points.length]!;
      const c = points[j]!,
        d = points[(j + 1) % points.length]!;
      const overlap =
        Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) <=
          Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) &&
        Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) <=
          Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1]));
      if (
        overlap &&
        cross(a, b, c) * cross(a, b, d) <= 0 &&
        cross(c, d, a) * cross(c, d, b) <= 0
      )
        return true;
    }
  }
  return false;
}

/**
 * 各工具使用明确点数及面积规则，骨骼点顺序由当前配置版本固定。
 * 矩形允许相反拖动方向，但宽高都必须非零。
 * 多边形拒绝重复点、自交和零面积；点工具只允许一个点。
 * 骨骼不从缺失节点猜测点位，必须与该版本固定点名一一对应。
 */
function objectIsValid(
  object: AnnotationObject,
  config: DesignConfig,
): boolean {
  if (
    !object.id.trim() ||
    !object.trackId.trim() ||
    !config.tools.includes(object.tool) ||
    !config.categories.some((category) => category.name === object.category) ||
    !object.points.every(
      ([x, y]) =>
        Number.isFinite(x) &&
        Number.isFinite(y) &&
        x >= 0 &&
        x <= DESIGN_WIDTH &&
        y >= 0 &&
        y <= DESIGN_HEIGHT,
    )
  )
    return false;
  switch (object.tool) {
    case "rectangle": {
      if (object.points.length !== 2) return false;
      const [a, b] = object.points;
      return a![0] !== b![0] && a![1] !== b![1];
    }
    case "point":
      return object.points.length === 1;
    case "skeleton":
      return (
        object.points.length ===
        config.skeletonPoints
          .split(/[,，]/)
          .map((name) => name.trim())
          .filter(Boolean).length
      );
    case "polygon":
      return (
        object.points.length >= 3 &&
        new Set(object.points.map((point) => point.join(","))).size ===
          object.points.length &&
        polygonArea(object.points) > 0 &&
        !selfIntersects(object.points)
      );
  }
}

/**
 * 结构化字段保留原类型；非法JSON不能冒充一次成功调用。
 * @param sample 待保存、待审核或待导出的同一组合结果。
 * @param config 批次冻结规范，而不是可能已变化的当前草稿。
 * @returns 语义与全部空间对象都满足规范；合法无目标不等同于调用失败。
 */
export function sampleIsValid(
  sample: DesignSample,
  config: DesignConfig,
): boolean {
  if (sample.status !== "success" || !sample.semantic.trim()) return false;
  if (config.outputFormat === "structured") {
    let values: unknown;
    try {
      values = JSON.parse(sample.semantic) as unknown;
    } catch {
      return false;
    }
    if (!values || typeof values !== "object" || Array.isArray(values))
      return false;
    const fields = values as Record<string, unknown>;
    for (const field of config.fields) {
      const value = fields[field.name];
      // 未填写的非必填项可以保留空白，已填写值仍必须符合类型。
      if (!field.required && (value === undefined || value === "")) continue;
      if (
        field.type === "number"
          ? typeof value !== "number" || !Number.isFinite(value)
          : typeof value !== "string" || !value.trim()
      )
        return false;
      if (
        field.type === "enum" &&
        !field.options
          .split(/[,，]/)
          .map((option) => option.trim())
          .includes(String(value))
      )
        return false;
    }
  }
  return (
    new Set(sample.objects.map((object) => object.id)).size ===
      sample.objects.length &&
    new Set(sample.objects.map((object) => object.trackId)).size ===
      sample.objects.length &&
    sample.objects.every((object) => objectIsValid(object, config))
  );
}
