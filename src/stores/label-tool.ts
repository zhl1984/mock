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

// 标签属性关联的工具及其具体工具属性。
export type LabelPropertyToolAssociation = {
  toolValue: string;
  toolPropertyCode: string;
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

/** 深拷贝属性级工具关联，隔离调用方草稿与 store 内部数据。 */
function clonePropertyAssociations(
  value: readonly LabelPropertyToolAssociation[],
): LabelPropertyToolAssociation[] {
  return value.map((association) => ({ ...association }));
}

export const useLabelToolStore = defineStore("label-tool", () => {
  const tools = shallowRef<AnnotationTool[]>(createMockTools());
  const associations = shallowRef<
    Map<string | number, LabelPropertyToolAssociation[]>
  >(new Map());

  /** 初始化内置工具；当前 mock 数据在 store 创建时已经可用。 */
  function initialize(): Promise<void> {
    return Promise.resolve();
  }

  /** 读取指定标签属性的工具关联副本，无配置时返回空数组。 */
  function getPropertyAssociations(
    propertyId: string | number,
  ): LabelPropertyToolAssociation[] {
    return clonePropertyAssociations(associations.value.get(propertyId) ?? []);
  }

  /** 整体替换指定标签属性的工具关联，并复制条目防止外部修改。 */
  function setPropertyAssociations(
    propertyId: string | number,
    value: readonly LabelPropertyToolAssociation[],
  ): void {
    const nextAssociations = new Map(associations.value);
    nextAssociations.set(propertyId, clonePropertyAssociations(value));
    associations.value = nextAssociations;
  }

  /** 恢复内置 mock 工具和空关联，为未来 API 刷新保留稳定契约。 */
  async function refresh(): Promise<void> {
    tools.value = createMockTools();
    associations.value = new Map();
  }

  return {
    associations,
    getPropertyAssociations,
    initialize,
    refresh,
    setPropertyAssociations,
    tools,
  };
});
