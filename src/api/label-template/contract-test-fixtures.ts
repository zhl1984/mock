import type { ProjectTypeCategory } from "@/api/project";
import type { LabelTemplateTypeGroup } from "./index";
import type { TemplateModelLabel, TemplateTool } from "@/types/label-template";

/** 仅供协议回归测试；与真实候选提供方隔离，禁止生产模块引用。 */
export const projectTypeFixtures: ProjectTypeCategory[] = [
  {
    categoryCode: "IMAGE",
    categoryName: "图像",
    options: [
      {
        id: 1,
        typeCode: "IMAGE_2D",
        typeName: "2D图像",
        description: "测试图像类型",
      },
      {
        id: 2,
        typeCode: "IMAGE_SEQUENCE",
        typeName: "连续帧",
        description: "测试连续帧类型",
      },
    ],
  },
  ...[
    ["POINT_CLOUD", "点云"],
    ["TEXT", "文本"],
    ["LLM", "大模型"],
    ["AUDIO_VIDEO", "音视频"],
    ["DATA_COLLECTION", "数据采集"],
  ].map(([categoryCode, categoryName], index) => ({
    categoryCode: categoryCode!,
    categoryName: categoryName!,
    options: [
      {
        id: index + 3,
        typeCode: categoryCode!,
        typeName: categoryName!,
        description: "测试类型",
      },
    ],
  })),
];

/** 每次返回新对象，避免某个用例污染后续协议验证。 */
export function getTypes(): LabelTemplateTypeGroup[] {
  return projectTypeFixtures.map((category) => ({
    id: category.categoryCode,
    name: category.categoryName,
    types: category.options.map((option) => ({
      id: String(option.id),
      name: option.typeName,
      description: option.description,
      typeCode: option.typeCode,
    })),
  }));
}

/** 测试工具只用于构造可保存协议，不随真实接口候选变化。 */
export function getTools(typeId: string): TemplateTool[] {
  return getTypes().some((group) =>
    group.types.some((type) => type.id === typeId),
  )
    ? [{ id: "1", name: "矩形框" }]
    : [];
}

/** 测试模型覆盖已匹配关系及非法 ID 的服务端校验分支。 */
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
