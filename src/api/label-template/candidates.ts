import { getAnnotationToolsApi } from "@/api/development-config";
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
 * 必须先等待 loadTypes；分类用于页面组织，项目类型 ID 直接用于模板接口。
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

/** 工具接口返回系统候选；后端尚未提供 dataTypeId 关联，不猜测类型过滤规则。 */
export async function getTools(_typeId: string): Promise<TemplateTool[]> {
  const tools = await getAnnotationToolsApi();
  if (
    !Array.isArray(tools) ||
    tools.some(
      (tool) =>
        !tool ||
        !Number.isSafeInteger(tool.toolId) ||
        tool.toolId <= 0 ||
        typeof tool.toolName !== "string",
    )
  )
    throw new Error(i18n.global.t("labelTemplate.errors.invalidResponse"));
  return tools.map((tool) => ({
    id: String(tool.toolId),
    name: tool.toolName,
  }));
}

/** 待后端提供模型标签候选契约；平台标签 ID 不能冒充 modelLabelId。 */
export async function getModelLabels(
  _typeId: string,
): Promise<TemplateModelLabel[]> {
  throw new Error(i18n.global.t("labelTemplate.errors.modelCandidatesPending"));
}
