import utils from "@/utils";
import type { LabelTemplateTypeGroup } from "./index";
import type { TemplateModelLabel, TemplateTool } from "@/types/label-template";

// TODO：候选端点尚未提供；仅开发 mock 使用这些数字 ID，不作为生产配置。
const groups: LabelTemplateTypeGroup[] = [
  {
    id: "image",
    name: "图像",
    types: [
      { id: "101", name: "2D图像连续帧", description: "标记图像中的目标区域" },
      { id: "102", name: "多边形", description: "标记不规则目标轮廓" },
    ],
  },
  {
    id: "point-cloud",
    name: "点云",
    types: [
      { id: "201", name: "3D 框", description: "标记点云中的三维目标" },
      { id: "202", name: "语义分割", description: "按点标记目标类别" },
    ],
  },
  {
    id: "text",
    name: "文本",
    types: [
      { id: "301", name: "实体标注", description: "标记文本中的实体片段" },
    ],
  },
  {
    id: "llm",
    name: "大模型",
    types: [{ id: "401", name: "对话标注", description: "标记对话内容与属性" }],
  },
  {
    id: "media",
    name: "音视频",
    types: [
      { id: "501", name: "片段标注", description: "标记音视频中的时间片段" },
    ],
  },
  {
    id: "collection",
    name: "数据采集",
    types: [{ id: "601", name: "采集表单", description: "定义采集内容的属性" }],
  },
];

/**
 * 返回独立的类型候选，防止组件编辑污染其他请求。
 * 分类用于页面组织，具体类型数字 ID 才用于接口。
 */
export function getTypes(): LabelTemplateTypeGroup[] {
  return utils.cloneDeep(groups);
}

/**
 * 工具列表仅保留文档中的矩形框，真实候选及类型关联待后端补充。
 * 未知类型返回空集合，不为异常数据生成可提交工具。
 */
export function getTools(typeId: string): TemplateTool[] {
  return groups.some((group) => group.types.some((type) => type.id === typeId))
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
