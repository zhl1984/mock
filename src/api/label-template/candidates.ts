import { useProjectTypeStore } from "@/stores/project-type";
import type { LabelTemplateTypeGroup } from "./index";
import type { TemplateModelLabel, TemplateTool } from "@/types/label-template";

/** 开发 mock 与公共选择器共用全局缓存，不在模板模块再次请求或缓存类型。 */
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

/**
 * 工具列表仅保留文档中的矩形框，真实候选及类型关联待后端补充。
 * 未知类型返回空集合，不为异常数据生成可提交工具。
 */
export function getTools(typeId: string): TemplateTool[] {
  return getTypes().some((group) =>
    group.types.some((type) => type.id === typeId),
  )
    ? [{ id: "1", name: "矩形框" }]
    : [];
}

/** 模型候选只用于开发体验，不虚构文档外的请求地址。 */
export function getModelLabels(typeId: string): TemplateModelLabel[] {
  return getTools(typeId).length
    ? [
        { id: "10001", name: "car" },
        { id: "10002", name: "person" },
        { id: "10003", name: "target" },
        { id: "10004", name: "suv" },
      ]
    : [];
}
