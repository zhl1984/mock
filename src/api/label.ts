import * as mock from "@/mock/configuration/labels";

export type LabelTreeNodeType = "GROUP" | "LABEL";

/** 标签树节点，与标签节点接口的请求和响应字段保持一致。 */
export type LabelTreeNode = {
  id: number;
  parentId: number;
  nodeType: LabelTreeNodeType;
  nodeName: string;
  nodeDescription?: string | null;
  sortOrder: number;
  children: LabelTreeNode[];
};

export type LabelGroupTreeNode = LabelTreeNode & { nodeType: "GROUP" };
export type LabelTreeLeafNode = LabelTreeNode & { nodeType: "LABEL" };

/** 创建和更新标签节点时完整提交的请求体。 */
export type LabelTreeNodeInput = {
  parentId: number;
  nodeType: LabelTreeNodeType;
  nodeName: string;
  nodeDescription?: string | null;
};

export type LabelTreeNodeUpdate = LabelTreeNodeInput;

export type LabelAttributeValueType =
  | "NUMBER"
  | "TEXT"
  | "DATE"
  | "BOOLEAN"
  | "ENUM"
  | "JSON";

export type LabelAttributeDefaultValue = unknown;

export type LabelAttributeOption = {
  /** 通用规则编辑草稿保留选项控件身份，不参与真实标签API。 */
  editorId?: string;
  value: string;
  label: string;
  description?: string;
};

/** 不同属性值类型共用的约束对象，未适用字段由接口忽略。 */
export type LabelAttributeConstraint = {
  min?: number | null;
  max?: number | null;
  unit?: string | null;
  maxLength?: number | null;
  pattern?: string | null;
  minDate?: string | null;
  maxDate?: string | null;
  options?: LabelAttributeOption[];
};

export type LabelAttributeConfig = {
  valueType: LabelAttributeValueType;
  defaultValue: LabelAttributeDefaultValue;
  readOnly: boolean;
  required: boolean;
  constraint: LabelAttributeConstraint;
};

export type LabelPropertyToolBinding = {
  toolId: number;
  toolCode: string;
  toolName: string;
  toolDescription?: string | null;
  toolPropertyCode: string;
  toolPropertyName: string;
  toolPropertyType: string;
};

/** 标签详情中的属性对象，字段与接口文档完全一致。 */
export type LabelAttribute = {
  /** 仅通用规则Mock属性使用，真实标签接口保持原协议。 */
  optionsMultiple?: boolean;
  id: number;
  attributeName: string;
  config: LabelAttributeConfig;
  attributeDescription?: string | null;
  sortOrder: number;
  toolBindings: LabelPropertyToolBinding[];
};

/** 创建和更新标签属性时完整提交的请求体。 */
export type LabelAttributeInput = {
  attributeName: string;
  config: LabelAttributeConfig;
  attributeDescription?: string | null;
};

export type LabelDetail = {
  id: number;
  labelName: string;
  labelDescription?: string | null;
  attributes: LabelAttribute[];
};

export type LabelPropertyToolBindingsInput = {
  bindings: LabelPropertyToolBinding[];
};

export type LabelApiResponse<T> = {
  code: string | number;
  message?: string | null;
  data?: T | null;
};

/** 查询完整标签树。 */
export async function getLabelTreeNodeListApi(): Promise<LabelTreeNode[]> {
  return mock.listNodes();
}
/** 新建标签或分组。 */
export async function createLabelTreeNodeApi(
  input: LabelTreeNodeInput,
): Promise<LabelTreeNode> {
  return mock.saveNode(input);
}
/** 更新标签或分组，并保持节点类型。 */
export async function updateLabelTreeNodeApi(
  id: number,
  input: LabelTreeNodeUpdate,
): Promise<LabelTreeNode> {
  return mock.saveNode(input, id);
}
/** 删除标签节点及子节点。 */
export async function deleteLabelTreeNodeApi(id: number): Promise<void> {
  await mock.deleteNode(id);
}
/** 查询标签详情及属性。 */
export async function getLabelDetailApi(id: number): Promise<LabelDetail> {
  return mock.getLabel(id);
}
/** 查询某标签的属性集合。 */
export async function getLabelPropertyListApi(
  id: number,
): Promise<LabelAttribute[]> {
  return (await mock.getLabel(id)).attributes;
}
/** 创建标签属性并返回完整详情。 */
export async function createLabelPropertyApi(
  id: number,
  input: LabelAttributeInput,
): Promise<LabelDetail> {
  return mock.saveAttribute(id, input);
}
/** 修改已有属性并返回完整详情。 */
export async function updateLabelPropertyApi(
  id: number,
  attributeId: number,
  input: LabelAttributeInput,
): Promise<LabelDetail> {
  return mock.saveAttribute(id, input, attributeId);
}
/** 删除指定属性。 */
export async function deleteLabelPropertyApi(
  id: number,
  attributeId: number,
): Promise<void> {
  await mock.deleteAttribute(id, attributeId);
}
/** 保存指定标签属性的全部工具绑定。 */
export async function saveLabelPropertyToolBindingsApi(
  id: number,
  attributeId: number,
  bindings: LabelPropertyToolBinding[],
): Promise<LabelDetail> {
  return mock.saveBindings(id, attributeId, bindings);
}
