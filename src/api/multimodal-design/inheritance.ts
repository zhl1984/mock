import type { DesignConfig, DesignSample, SourceResult } from "./types";

/**
 * 素材版本、坐标画布及时间必须精确匹配；禁止最近帧或同名替代。
 * @param a 任务创建时固定的设计素材身份。
 * @param b 被编辑或待继承的样本；缺省元数据仅与同样缺省的旧样本匹配。
 * @returns 所有已表达的素材身份完全相同。
 */
export function sameMaterial(a: DesignSample, b: DesignSample): boolean {
  return (
    [
      "id",
      "name",
      "image",
      "videoId",
      "clipId",
      "time",
      "mediaVersion",
      "clipStart",
      "clipEnd",
    ] as const
  ).every((key) => a[key] === b[key]);
}

/** 继承只接受JSON对象字段，不把坏JSON、数组或字符串强行转换为结构化数据。 */
function semanticFields(semantic: string): Record<string, unknown> {
  let value: unknown;
  try {
    value = JSON.parse(semantic) as unknown;
  } catch {
    throw new Error("invalidResult");
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("invalidResult");
  return value as Record<string, unknown>;
}

/** 字符串属性和图形转换没有可靠契约，必须报告不支持而非仅检查目标名称。 */
export function validateMappings(
  config: DesignConfig,
  source: SourceResult,
): void {
  // 名称清单可能混有类别或属性，必须从实际语义对象取得可转换字段。
  const fields = new Set(
    source.samples?.flatMap((sample) => {
      try {
        const value: unknown = JSON.parse(sample.semantic);
        return value && typeof value === "object" && !Array.isArray(value)
          ? Object.keys(value)
          : [];
      } catch (error) {
        // 自由文本来源没有可换名的结构字段，其文本仍在实际继承时保留。
        if (error instanceof SyntaxError) return [];
        throw error;
      }
    }),
  );
  const categories = new Set(
    source.samples?.flatMap((sample) =>
      sample.objects.map((object) => object.category),
    ),
  );
  const used = new Set<string>();
  for (const mapping of config.mappings) {
    if (used.has(mapping.source)) throw new Error("invalidResult");
    used.add(mapping.source);
    const targets = categories.has(mapping.source)
      ? config.categories
      : config.fields;
    if (!fields.has(mapping.source) && !categories.has(mapping.source))
      throw new Error("mappingUnsupported");
    if (!targets.some((target) => target.name === mapping.target))
      throw new Error("mappingUnsupported");
  }
}

/**
 * 对精确对齐来源真正执行字段和类别换名，不隐式转换工具或字符串属性。
 * @param sample 当前任务独立副本，继承内容不会反向修改来源版本。
 * @param source 固定已发布来源，未覆盖素材继续由当前模型生成。
 * @param config 目标规范及显式映射；丢失字段、重名覆盖直接报错。
 */
export function inheritSample(
  sample: DesignSample,
  source: SourceResult,
  config: DesignConfig,
): void {
  const inherited = source.samples?.find((item) => item.id === sample.id);
  // 明确未覆盖的素材保留在任务内，由当前mock模型生成结果。
  if (!inherited) return;
  if (inherited.status !== "success" || !sameMaterial(sample, inherited))
    throw new Error("sourceUnaligned");
  const mapping = new Map(
    config.mappings.map((item) => [item.source, item.target]),
  );
  if (config.outputFormat === "structured") {
    const values = semanticFields(inherited.semantic);
    const converted: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(values)) {
      const target = mapping.get(name) ?? name;
      if (!config.fields.some((field) => field.name === target))
        throw new Error("mappingRequired");
      // 两个源字段不能在一次转换中互相覆盖，即便当前值碰巧相同。
      if (Object.prototype.hasOwnProperty.call(converted, target))
        throw new Error("invalidResult");
      converted[target] = value;
    }
    sample.semantic = JSON.stringify(converted);
  } else sample.semantic = inherited.semantic;
  const objects = structuredClone(inherited.objects).map((object) => {
    const category = mapping.get(object.category) ?? object.category;
    if (!config.categories.some((item) => item.name === category))
      throw new Error("mappingRequired");
    if (!config.tools.includes(object.tool))
      throw new Error("mappingUnsupported");
    return { ...object, category, inherited: true };
  });
  // 继承对象优先保留；样例模型只能补充未出现的对象身份。
  sample.objects = [
    ...objects,
    ...sample.objects.filter(
      (object) =>
        !objects.some(
          (item) => item.id === object.id || item.trackId === object.trackId,
        ),
    ),
  ];
}
