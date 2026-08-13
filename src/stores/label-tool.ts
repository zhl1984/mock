import { shallowRef } from "vue";

import { defineStore } from "pinia";

// 工具属性
export type AnnotationToolProperty = {
  code: string;
  name: string;
  description?: string;
};

// 工具
export type AnnotationTool = {
  value: string;
  name: string;
  description: string;
  properties: AnnotationToolProperty[];
};

// 工具属性和标签属性的对应关系
export type LabelToolPropertyAssociation = {
  code: string;
  propertyId: string | number | null;
};

// 标签关联的某一个工具
export type LabelToolAssociation = {
  toolValue: string;
  properties: LabelToolPropertyAssociation[];
};

/** 创建内置标注工具定义，使用语言键避免 store 固化展示语言。 */
function createMockTools(): AnnotationTool[] {
  return [
    {
      value: "bbox",
      name: "labelManagement.tools.definitions.bbox.name",
      description: "labelManagement.tools.definitions.bbox.description",
      properties: [
        { code: "region", name: "labelManagement.tools.properties.region" },
        {
          code: "long_diameter",
          name: "labelManagement.tools.properties.longDiameter",
        },
        {
          code: "short_diameter",
          name: "labelManagement.tools.properties.shortDiameter",
        },
      ],
    },
    {
      value: "mask",
      name: "labelManagement.tools.definitions.mask.name",
      description: "labelManagement.tools.definitions.mask.description",
      properties: [
        { code: "outline", name: "labelManagement.tools.properties.outline" },
        { code: "volume", name: "labelManagement.tools.properties.volume" },
        {
          code: "segmentation",
          name: "labelManagement.tools.properties.segmentation",
        },
      ],
    },
    {
      value: "recist",
      name: "labelManagement.tools.definitions.recist.name",
      description: "labelManagement.tools.definitions.recist.description",
      properties: [
        {
          code: "long_line",
          name: "labelManagement.tools.properties.longLine",
        },
        {
          code: "short_line",
          name: "labelManagement.tools.properties.shortLine",
        },
      ],
    },
    {
      value: "measure",
      name: "labelManagement.tools.definitions.measure.name",
      description: "labelManagement.tools.definitions.measure.description",
      properties: [
        { code: "distance", name: "labelManagement.tools.properties.distance" },
      ],
    },
    {
      value: "lung_segmentation",
      name: "labelManagement.tools.definitions.lungSegmentation.name",
      description:
        "labelManagement.tools.definitions.lungSegmentation.description",
      properties: [
        {
          code: "segment_name",
          name: "labelManagement.tools.properties.segmentName",
        },
        { code: "lobe", name: "labelManagement.tools.properties.lobe" },
      ],
    },
  ];
}

/** 深拷贝标签工具关联，隔离弹窗草稿与 store 数据。 */
function cloneAssociations(
  value: readonly LabelToolAssociation[],
): LabelToolAssociation[] {
  return value.map((association) => ({
    toolValue: association.toolValue,
    properties: association.properties.map((property) => ({ ...property })),
  }));
}

export const useLabelToolStore = defineStore("label-tool", () => {
  const tools = shallowRef<AnnotationTool[]>(createMockTools());
  const associations = shallowRef<Map<string | number, LabelToolAssociation[]>>(
    new Map(),
  );

  /** 初始化内置工具；当前 mock 数据在 store 创建时已经可用。 */
  function initialize(): Promise<void> {
    return Promise.resolve();
  }

  /** 读取指定标签的工具关联副本，无配置时返回空数组。 */
  function getAssociations(labelId: string | number): LabelToolAssociation[] {
    return cloneAssociations(associations.value.get(labelId) ?? []);
  }

  /** 整体替换指定标签关联，并复制嵌套数组防止外部修改。 */
  function setAssociations(
    labelId: string | number,
    value: readonly LabelToolAssociation[],
  ): void {
    const nextAssociations = new Map(associations.value);
    nextAssociations.set(labelId, cloneAssociations(value));
    associations.value = nextAssociations;
  }

  /** 恢复内置 mock 工具和空关联，为未来 API 刷新保留稳定契约。 */
  async function refresh(): Promise<void> {
    tools.value = createMockTools();
    associations.value = new Map();
  }

  return {
    associations,
    getAssociations,
    initialize,
    refresh,
    setAssociations,
    tools,
  };
});
