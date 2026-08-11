export type LabelProperty = {
  id: string | number;
  name: string;
  code: string;
  description: string;
  type: "text" | "number";
  defaultValue: string | number | null;
  min: number | null;
  max: number | null;
  unit: string;
  readonly: boolean;
  required: boolean;
  options: Array<string | number>;
};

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
  tools?: string[];
  props?: LabelProperty[];
};

export type LabelTreeNode = LabelGroupTreeNode | LabelTreeLeafNode;

export type LabelTreeNodeInput =
  | Omit<LabelGroupTreeNode, "id">
  | Omit<LabelTreeLeafNode, "id">;

export type LabelTreeNodeUpdate = Partial<
  Omit<LabelTreeNodeBase, "id"> &
    Pick<LabelTreeLeafNode, "code" | "tools" | "props">
>;

// 后端协议未确定前，使用模块内扁平数据模拟服务端标签树数据源。
let mockLabelTreeNodes: LabelTreeNode[] = [
  {
    pid: null,
    id: "group-thyroid",
    type: "group",
    name: "甲状腺超声精细标注标签体系",
    description: "甲状腺超声标注使用的分组。",
  },
  {
    pid: "group-thyroid",
    id: "group-thyroid-nodule",
    type: "group",
    name: "甲状腺结节",
    description: "甲状腺结节相关标签。",
  },
  {
    pid: "group-thyroid-nodule",
    id: "label-nodule",
    type: "label",
    name: "结节",
    code: "NODULE",
    description: "甲状腺结节标注标签。",
    tools: ["bbox", "mask", "polyline"],
    props: [
      {
        id: "prop-component",
        name: "成分",
        code: "COMPONENT",
        description: "甲状腺结节的成分属性。",
        type: "text",
        defaultValue: null,
        min: null,
        max: null,
        unit: "",
        readonly: false,
        required: true,
        options: ["实性", "囊实性", "囊性"],
      },
    ],
  },
  {
    pid: null,
    id: "group-segmentation",
    type: "group",
    name: "甲状腺结构分割标签体系",
    description: "甲状腺结构分割使用的分组。",
  },
  {
    pid: "group-segmentation",
    id: "label-thyroid",
    type: "label",
    name: "甲状腺",
    code: "THYROID",
    description: "甲状腺区域标签。",
    tools: ["mask"],
    props: [],
  },
  {
    pid: null,
    id: "group-point-cloud",
    type: "group",
    name: "3D 点云融合标注标签体系",
    description: "3D 点云融合标注使用的分组。",
  },
];

/** 深拷贝属性，防止 options 数组被 API 调用方直接修改。 */
function cloneLabelProperty(property: LabelProperty): LabelProperty {
  return {
    ...property,
    options: [...property.options],
  };
}

/** 深拷贝节点及其可变数组字段，隔离 mock 数据源与业务调用方。 */
function cloneLabelTreeNode(node: LabelTreeNode): LabelTreeNode {
  if (node.type === "group") {
    return { ...node };
  }

  return {
    ...node,
    tools: node.tools ? [...node.tools] : undefined,
    props: node.props?.map(cloneLabelProperty),
  };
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
