export type LabelPropertyType =
  | "number"
  | "text"
  | "date"
  | "boolean"
  | "enum"
  | "json";

export type LabelPropertyValue =
  | string
  | number
  | boolean
  | Record<string, unknown>
  | Array<string | number>
  | null;

export type LabelPropertyOption = {
  value?: string | number;
  label?: string;
  description?: string;
};

export type LabelProperty = {
  id: string | number;
  labelId: string | number;
  name: string;
  description?: string;
  type: LabelPropertyType;
  defaultValue: LabelPropertyValue;
  unit?: string;
  readonly?: boolean;
  required: boolean;
  min?: number;
  max?: number;
  options?: LabelPropertyOption[];
  optionsMultiple?: boolean;
};

export type LabelPropertyInput = Omit<LabelProperty, "id">;
export type LabelPropertyUpdate = Partial<
  Omit<LabelProperty, "id" | "labelId">
>;

type LabelTreeNodeBase = {
  pid: string | number | null;
  id: string | number;
  name: string;
  description: string;
};

export type LabelGroupTreeNode = LabelTreeNodeBase & {
  type: "group";
};

export type LabelTreeLeafNode = LabelTreeNodeBase & {
  type: "label";
  code: string;
};

export type LabelTreeNode = LabelGroupTreeNode | LabelTreeLeafNode;

export type LabelTreeNodeInput =
  | Omit<LabelGroupTreeNode, "id">
  | Omit<LabelTreeLeafNode, "id">;

export type LabelTreeNodeUpdate = Partial<
  Omit<LabelTreeNodeBase, "id"> & Pick<LabelTreeLeafNode, "code">
>;

// 后端协议未确定前，使用模块内扁平数据模拟服务端标签树数据源。
let mockLabelTreeNodes: LabelTreeNode[] = [
  {
    pid: null,
    id: 101,
    type: "group",
    name: "甲状腺超声精细标注标签体系",
    description: "甲状腺超声标注使用的分组。",
  },
  {
    pid: 101,
    id: 102,
    type: "group",
    name: "甲状腺结节",
    description: "甲状腺结节相关标签。",
  },
  {
    pid: 102,
    id: 1,
    type: "label",
    name: "结节",
    code: "NODULE",
    description: "甲状腺结节标注标签。",
  },
  {
    pid: null,
    id: 103,
    type: "group",
    name: "甲状腺结构分割标签体系",
    description: "甲状腺结构分割使用的分组。",
  },
  {
    pid: 103,
    id: 2,
    type: "label",
    name: "甲状腺",
    code: "THYROID",
    description: "甲状腺区域标签。",
  },
  {
    pid: null,
    id: 104,
    type: "group",
    name: "3D 点云融合标注标签体系",
    description: "3D 点云融合标注使用的分组。",
  },
  {
    pid: 104,
    id: 3,
    type: "label",
    name: "车",
    code: "car",
    description: "小轿车等交通工具。",
  },
];

// 属性列表与标签树独立维护，通过 labelId 关联所属标签。
let mockLabelProperties: LabelProperty[] = [
  {
    id: 1001,
    labelId: 1,
    name: "成分",
    description: "甲状腺结节的成分属性。",
    type: "enum",
    defaultValue: "solid",
    readonly: false,
    required: true,
    options: [
      { value: "solid", label: "实性" },
      { value: "mixed", label: "囊实性" },
      { value: "cystic", label: "囊性" },
    ],
    optionsMultiple: false,
  },
  {
    id: 1002,
    labelId: 3,
    name: "高度",
    description: "车高。",
    type: "number",
    defaultValue: null,
    readonly: true,
    required: true,
  },
];

/**
 * 深拷贝属性及枚举选项，隔离 mock 数据源与 API 调用方。
 * @param property 需要复制的属性数据。
 * @returns 不共享枚举选项引用的新属性对象。
 */
function cloneLabelProperty(property: LabelProperty): LabelProperty {
  const clonedProperty = { ...property };

  // options 为嵌套可变数据，需要逐项复制才能避免调用方反向污染。
  if (property.options) {
    clonedProperty.options = property.options.map((option) => ({ ...option }));
  }

  return clonedProperty;
}

/** 复制标签树节点，隔离 mock 数据源与业务调用方。 */
function cloneLabelTreeNode(node: LabelTreeNode): LabelTreeNode {
  return { ...node };
}

/**
 * 判断枚举选项字段是否为空，数字零仍视为有效 value。
 * @param value 待检查的枚举值或展示文案。
 * @returns 未填写或空字符串时返回 true。
 */
function isEmptyOptionField(value: string | number | undefined): boolean {
  return value === undefined || value === "";
}

/**
 * 规范化枚举选项，补齐单边字段并过滤没有有效内容的选项。
 * @param options 调用方提交的枚举选项。
 * @returns 可直接持久化和展示的完整选项副本。
 */
function normalizeLabelPropertyOptions(
  options: LabelPropertyOption[],
): LabelPropertyOption[] {
  return options.flatMap((option) => {
    const valueEmpty = isEmptyOptionField(option.value);
    const labelEmpty = isEmptyOptionField(option.label);

    // 没有 value 和 label 的选项无法用于展示或提交，应直接丢弃。
    if (valueEmpty && labelEmpty) {
      return [];
    }

    if (valueEmpty) {
      return [{ ...option, value: option.label }];
    }

    if (labelEmpty) {
      return [{ ...option, label: String(option.value) }];
    }

    return [{ ...option }];
  });
}

/**
 * 按属性类型清理互斥字段，并规范化枚举选项。
 * @param property 创建或更新后待规范化的完整属性。
 * @returns 仅保留当前类型适用字段的属性副本。
 */
function normalizeLabelProperty(property: LabelProperty): LabelProperty {
  const normalizedProperty = cloneLabelProperty(property);

  if (normalizedProperty.type === "number") {
    delete normalizedProperty.options;
    delete normalizedProperty.optionsMultiple;
    return normalizedProperty;
  }

  if (normalizedProperty.type === "enum") {
    delete normalizedProperty.min;
    delete normalizedProperty.max;
    delete normalizedProperty.unit;

    if (normalizedProperty.options) {
      normalizedProperty.options = normalizeLabelPropertyOptions(
        normalizedProperty.options,
      );
    }

    return normalizedProperty;
  }

  if (normalizedProperty.type === "json") {
    normalizedProperty.defaultValue = null;
    delete normalizedProperty.unit;
    delete normalizedProperty.min;
    delete normalizedProperty.max;
    delete normalizedProperty.options;
    delete normalizedProperty.optionsMultiple;
    delete normalizedProperty.readonly;
    return normalizedProperty;
  }

  // 文本、日期和布尔属性都不保留数值或枚举类型的专属字段。
  delete normalizedProperty.min;
  delete normalizedProperty.max;
  delete normalizedProperty.unit;
  delete normalizedProperty.options;
  delete normalizedProperty.optionsMultiple;
  return normalizedProperty;
}

/** 查询全部标签树节点，返回深层副本避免调用方修改 API 层数据。 */
export async function getLabelTreeNodeListApi(): Promise<LabelTreeNode[]> {
  return mockLabelTreeNodes.map(cloneLabelTreeNode);
}

/** 新增节点，并返回与 mock 数据源隔离的节点副本。 */
export async function createLabelTreeNodeApi(
  input: LabelTreeNodeInput,
): Promise<LabelTreeNode> {
  const nodeData: LabelTreeNode = {
    id: `label-node-${Date.now()}-${mockLabelTreeNodes.length}`,
    ...input,
  };

  const node = cloneLabelTreeNode(nodeData);

  mockLabelTreeNodes = [...mockLabelTreeNodes, node];
  return cloneLabelTreeNode(node);
}

/** 修改节点的可编辑字段，节点 id 与创建时确定的 type 保持不变。 */
export async function updateLabelTreeNodeApi(
  id: string | number,
  input: LabelTreeNodeUpdate,
): Promise<LabelTreeNode> {
  const index = mockLabelTreeNodes.findIndex((node) => node.id === id);

  if (index < 0) {
    throw new Error(`Label tree node not found: ${String(id)}`);
  }

  const currentNode = mockLabelTreeNodes[index];
  const updatedNode = cloneLabelTreeNode(
    currentNode.type === "group"
      ? {
          ...currentNode,
          description: input.description ?? currentNode.description,
          name: input.name ?? currentNode.name,
          pid: input.pid === undefined ? currentNode.pid : input.pid,
        }
      : { ...currentNode, ...input },
  );
  mockLabelTreeNodes = mockLabelTreeNodes.map((node, currentIndex) =>
    currentIndex === index ? updatedNode : node,
  );
  return cloneLabelTreeNode(updatedNode);
}

/** 删除标签或分组；纯分组子树级联删除，任意后代标签都会阻止分组删除。 */
export async function deleteLabelTreeNodeApi(
  id: string | number,
): Promise<void> {
  const node = mockLabelTreeNodes.find((item) => item.id === id);

  if (!node) {
    throw new Error(`Label tree node not found: ${String(id)}`);
  }

  if (node.type === "label") {
    mockLabelTreeNodes = mockLabelTreeNodes.filter((item) => item.id !== id);
    mockLabelProperties = mockLabelProperties.filter(
      (property) => property.labelId !== id,
    );
    return;
  }

  const deletingIds = new Set<string | number>([id]);
  let foundDescendant = true;

  // 分层收集全部后代，避免依赖 mock 数据的排列顺序。
  while (foundDescendant) {
    foundDescendant = false;

    for (const item of mockLabelTreeNodes) {
      if (
        item.pid !== null &&
        deletingIds.has(item.pid) &&
        !deletingIds.has(item.id)
      ) {
        deletingIds.add(item.id);
        foundDescendant = true;
      }
    }
  }

  // 分组删除不能隐式删除业务标签，但纯分组层级允许整体清理。
  const containsLabel = mockLabelTreeNodes.some(
    (item) => item.type === "label" && deletingIds.has(item.id),
  );

  if (containsLabel) {
    throw new Error(`Label group contains labels: ${String(id)}`);
  }

  mockLabelTreeNodes = mockLabelTreeNodes.filter(
    (item) => !deletingIds.has(item.id),
  );
}

/**
 * 按标签 ID 查询属性列表，返回深拷贝以隔离嵌套枚举选项。
 * @param labelId 目标标签节点 ID。
 * @returns 与目标标签关联的属性副本；无数据时返回空数组。
 */
export async function getLabelPropertyListApi(
  labelId: string | number,
): Promise<LabelProperty[]> {
  return mockLabelProperties
    .filter((property) => property.labelId === labelId)
    .map(cloneLabelProperty);
}

/**
 * 创建标签属性并自动生成 ID，同时清理类型不适用字段。
 * @param input 包含所属标签和完整业务字段的属性输入。
 * @returns 已规范化且与内部数据源隔离的属性副本。
 */
export async function createLabelPropertyApi(
  input: LabelPropertyInput,
): Promise<LabelProperty> {
  const property = normalizeLabelProperty({
    ...input,
    id: `label-property-${Date.now()}-${mockLabelProperties.length}`,
  });

  mockLabelProperties = [...mockLabelProperties, cloneLabelProperty(property)];
  return cloneLabelProperty(property);
}

/**
 * 更新标签属性，仅合并可编辑字段并保持原始 id 与 labelId 不变。
 * @param id 待更新属性 ID。
 * @param input 属性可编辑字段；类型变化时会重新清理互斥字段。
 * @returns 更新并规范化后的属性副本。
 */
export async function updateLabelPropertyApi(
  id: string | number,
  input: LabelPropertyUpdate,
): Promise<LabelProperty> {
  const index = mockLabelProperties.findIndex((property) => property.id === id);

  if (index < 0) {
    throw new Error(`Label property not found: ${String(id)}`);
  }

  const currentProperty = mockLabelProperties[index];
  const updatedProperty = normalizeLabelProperty({
    ...currentProperty,
    ...input,
    id: currentProperty.id,
    labelId: currentProperty.labelId,
  });

  mockLabelProperties = mockLabelProperties.map((property, currentIndex) =>
    currentIndex === index ? cloneLabelProperty(updatedProperty) : property,
  );
  return cloneLabelProperty(updatedProperty);
}

/**
 * 按属性 ID 删除标签属性，不存在时抛出与标签 API 一致的明确错误。
 * @param id 待删除属性 ID。
 * @returns 删除完成后不返回业务数据。
 */
export async function deleteLabelPropertyApi(
  id: string | number,
): Promise<void> {
  const index = mockLabelProperties.findIndex((property) => property.id === id);

  if (index < 0) {
    throw new Error(`Label property not found: ${String(id)}`);
  }

  mockLabelProperties = mockLabelProperties.filter(
    (property) => property.id !== id,
  );
}
