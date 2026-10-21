import { readMockStorage } from "@/api/mock-storage";
import { getCreatedProjectDesignDetail } from "@/api/project-design";
import { i18n } from "@/locales";
import { getAttributeDefaults } from "./template-values";
import type {
  EpisodeSnapshot,
  WorkbenchContext,
  WorkbenchTemplate,
} from "./types";

export type {
  AttributeValue,
  AttributeValues,
  WorkbenchAttribute,
  WorkbenchLabel,
  WorkbenchTemplate,
} from "./types";

/** 模板绑定沿用项目创建时保存的名称，再解析列表中的稳定 ID。 */
interface TemplateReference {
  id: string;
  name: string;
}

/** 名称由编辑快照维护；先读取现有列表同样使用的顶层结构，再校验绑定模板。 */
function savedTemplate(
  value: unknown,
): value is { name: string; labels: unknown[]; globalLabels: unknown[] } {
  return (
    record(value) &&
    typeof value.name === "string" &&
    Array.isArray(value.labels) &&
    Array.isArray(value.globalLabels)
  );
}

/** 嵌套结构必须可安全读取，损坏模板不能回退到内嵌候选。 */
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 只要求引用解析所需字段，不将列表展示模型带入 API。 */
function references(value: unknown): value is TemplateReference[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        record(item) &&
        typeof item.id === "string" &&
        typeof item.name === "string",
    )
  );
}

/**
 * 检查六种编辑器属性的完整结构，避免属性控件读取损坏的 children。
 * 默认值与范围只接受已有协议类型；必填与只读均保留原配置。
 */
function attribute(value: unknown): boolean {
  if (!record(value)) return false;
  return (
    ["id", "displayName", "exportName", "unit"].every(
      (key) => typeof value[key] === "string",
    ) &&
    ["number", "text", "date", "boolean", "enum", "json"].includes(
      String(value.type),
    ) &&
    ["readonly", "required", "optionsMultiple"].every(
      (key) => typeof value[key] === "boolean",
    ) &&
    (value.defaultValue === undefined ||
      ["string", "boolean"].includes(typeof value.defaultValue) ||
      (typeof value.defaultValue === "number" &&
        Number.isFinite(value.defaultValue))) &&
    ["min", "max"].every(
      (key) =>
        value[key] === undefined ||
        (typeof value[key] === "number" && Number.isFinite(value[key])),
    ) &&
    Array.isArray(value.children) &&
    value.children.every(
      (option) =>
        record(option) &&
        ["id", "displayName", "exportName", "value", "description"].every(
          (key) => typeof option[key] === "string",
        ) &&
        typeof option.isDefault === "boolean",
    )
  );
}

/**
 * 检查完整标签及约束，包括非矩形工具和整段标签。
 * 工作台只消费配置，不能在读取时删掉不提供绘制入口的标签。
 */
function label(value: unknown): boolean {
  if (!record(value) || !record(value.constraints)) return false;
  const constraints = value.constraints;
  return (
    ["id", "displayName", "exportName", "color"].every(
      (key) => typeof value[key] === "string",
    ) &&
    (value.tool === undefined || typeof value.tool === "string") &&
    (value.exampleImageName === undefined ||
      typeof value.exampleImageName === "string") &&
    ["standard", "range"].includes(String(value.constraintMode)) &&
    ["length", "width", "area", "points"].every(
      (key) =>
        Array.isArray(constraints[key]) &&
        constraints[key].length === 2 &&
        constraints[key].every((part) => typeof part === "string"),
    ) &&
    Array.isArray(value.attributes) &&
    value.attributes.every(attribute) &&
    Array.isArray(value.keypointAttributes) &&
    value.keypointAttributes.every(attribute)
  );
}

/**
 * 校验保存模板及模型映射，防止部分损坏配置被当成空模板。
 * 空标签和空属性均是用户有效保存结果，不能恢复成示例候选。
 */
function isTemplate(value: unknown): value is WorkbenchTemplate {
  return (
    record(value) &&
    typeof value.name === "string" &&
    Array.isArray(value.labels) &&
    value.labels.every(label) &&
    Array.isArray(value.globalLabels) &&
    value.globalLabels.every(label) &&
    typeof value.modelMatchingEnabled === "boolean" &&
    Array.isArray(value.modelLabelMatches) &&
    value.modelLabelMatches.every(
      (match) =>
        record(match) &&
        typeof match.labelId === "string" &&
        (match.modelLabel === undefined ||
          typeof match.modelLabel === "string"),
    )
  );
}

/**
 * 根据工作台项目归属读取绑定模板，返回现有编辑器的完整保存结构。
 * 仅通过 API 和 mock-storage 读取；缺失绑定、缺失文件或损坏数据直接报错，不写回用户数据。
 */
export async function loadEmbodiedTemplate(
  context: WorkbenchContext,
): Promise<WorkbenchTemplate> {
  const project = await getCreatedProjectDesignDetail(context.projectId);
  if (!project?.labelTemplate?.name)
    throw new Error(
      i18n.global.t("embodiedWorkbench.nextUi.template.notBound"),
    );
  const list = await readMockStorage("label-template-mocks", references);
  // 与模板列表保持一致：重命名只写编辑快照，因此不能只匹配列表中的旧名称。
  const resolved = await Promise.all(
    (list ?? []).map(async (item) => {
      const saved = await readMockStorage(
        `label-template-editor:${item.id}`,
        savedTemplate,
      );
      return { name: saved?.name ?? item.name, saved };
    }),
  );
  const candidates = resolved.filter(
    (item) => item.name === project.labelTemplate?.name,
  );
  // 名称是现有绑定协议，重名时无法可靠确定 ID，必须明确反馈而非猜测。
  if (candidates.length !== 1)
    throw new Error(
      i18n.global.t("embodiedWorkbench.nextUi.template.notBound"),
    );
  const template = candidates[0]!.saved;
  if (!template)
    throw new Error(i18n.global.t("embodiedWorkbench.nextUi.template.missing"));
  if (!isTemplate(template))
    throw new Error(i18n.global.t("embodiedWorkbench.nextUi.template.invalid"));
  return structuredClone(template);
}

/** 唯一明确的历史类别别名，只有当前模板确实配置对应显示名时才生效。 */
const legacyCategoryNames: Record<string, string> = { 包装商品: "商品" };

/**
 * 在加载副本上解析标签并补充已配置默认值，不触发存储写入。
 * 用户答案优先，未知标签身份保留供校验提示，不重新猜测类别。
 * 对象框、历史字段、提交状态和保存时间均随原快照保留。
 */
export function normalizeEpisodeTemplate(
  snapshot: EpisodeSnapshot,
  template: WorkbenchTemplate,
): EpisodeSnapshot {
  const normalized = structuredClone(snapshot);
  normalized.episode.targets = normalized.episode.targets.map((target) => {
    const category = legacyCategoryNames[target.category] ?? target.category;
    const label =
      target.labelId === undefined
        ? template.labels.find((item) => item.displayName === category)
        : template.labels.find((item) => item.id === target.labelId);
    if (!label) return target;
    const defaults = getAttributeDefaults(label);
    const attributes = { ...defaults, ...target.attributes };
    return {
      ...target,
      labelId: label.id,
      category: label.displayName,
      ...(target.attributes !== undefined || Object.keys(defaults).length
        ? { attributes }
        : {}),
    };
  });
  // 全局默认答案仅放入整段作用域；没有配置默认值的标签不凭空创建属性。
  for (const label of template.globalLabels) {
    const defaults = getAttributeDefaults(label);
    if (!Object.keys(defaults).length) continue;
    normalized.episode.globalAttributes = {
      ...normalized.episode.globalAttributes,
      [label.id]: {
        ...defaults,
        ...normalized.episode.globalAttributes?.[label.id],
      },
    };
  }
  return normalized;
}
