import { i18n } from "@/locales";
import { useProjectTypeStore } from "@/stores/project-type";
import type { LabelTemplateTypeGroup } from "./index";
import type { TemplateModelLabel, TemplateTool } from "@/types/label-template";

/** 模板与公共选择器共用全局缓存，不在模板模块再次请求或缓存类型。 */
export async function loadTypes(): Promise<void> {
  await useProjectTypeStore().initialize();
}

/**
 * 返回独立的类型候选，防止组件编辑污染其他请求。
 * 未初始化时返回空缓存；仅需要完整分类候选的调用方等待 loadTypes。
 */
export function getTypes(): LabelTemplateTypeGroup[] {
  return useProjectTypeStore().data.map((category) => ({
    id: category.categoryCode,
    name: category.categoryName,
    types: category.options.map((option) => ({
      id: String(option.id),
      name: option.typeName,
      typeCode: option.typeCode,
      description: option.description,
    })),
  }));
}

/** 仅检查候选使用的字段，忽略设计器中不属于标签模板的其他配置。 */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** 候选 ID 必须能原样转换为可提交的正整数 ID。 */
function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** 设计器详情只提取 tools，不以系统工具列表或类型名称推断候选。 */
export function parseTools(value: unknown): TemplateTool[] {
  const tools = isObject(value) ? value.tools : undefined;
  if (!Array.isArray(tools))
    throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
  return tools.map((tool: unknown) => {
    if (
      !isObject(tool) ||
      !isId(tool.toolId) ||
      typeof tool.toolName !== "string"
    )
      throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
    return { id: String(tool.toolId), name: tool.toolName };
  });
}

/** 模型标签保留服务端 ID 和来源，不按标签名称去重或混用平台标签 ID。 */
export function parseModelLabels(value: unknown): TemplateModelLabel[] {
  if (!Array.isArray(value))
    throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
  return value.map((item: unknown) => {
    if (
      !isObject(item) ||
      !isId(item.id) ||
      !isId(item.modelId) ||
      typeof item.labelName !== "string" ||
      typeof item.modelName !== "string"
    )
      throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
    return {
      id: String(item.id),
      name: item.labelName,
      modelId: String(item.modelId),
      modelName: item.modelName,
      ...(item.attributes !== undefined
        ? { attributes: parseAttributes(item.attributes) }
        : {}),
    };
  });
}

/** 缺少属性能力的旧候选仍可建立标签映射。 */
function parseAttributes(
  value: unknown,
): NonNullable<TemplateModelLabel["attributes"]> {
  if (!Array.isArray(value))
    throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
  return value.map((attribute: unknown) => {
    if (
      !isObject(attribute) ||
      typeof attribute.attributeName !== "string" ||
      typeof attribute.valueType !== "string" ||
      typeof attribute.multiple !== "boolean"
    )
      throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
    const options = attribute.options ?? [];
    if (
      !Array.isArray(options) ||
      !options.every((option: unknown) => typeof option === "string")
    )
      throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
    return {
      attributeName: attribute.attributeName,
      valueType: attribute.valueType,
      multiple: attribute.multiple,
      options,
    };
  });
}
