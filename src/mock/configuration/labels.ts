import { createLocalSnapshot } from "@/mock/shared/local-snapshot";
import type {
  LabelAttribute,
  LabelAttributeInput,
  LabelPropertyToolBinding,
  LabelTreeNode,
  LabelTreeNodeInput,
} from "@/api/label";
import { i18n } from "@/locales";
import utils from "@/utils";

const groups = ["自动驾驶", "医学影像", "工业视觉", "遥感测绘"];
const names = [
  "车辆",
  "行人",
  "道路边界",
  "交通标志",
  "骑行者",
  "交通灯",
  "肺结节",
  "肝脏",
  "脊柱",
  "骨折",
  "胸腔",
  "血管",
  "划痕",
  "异物",
  "裂纹",
  "尺寸异常",
  "装配缺陷",
  "颜色异常",
  "道路",
  "水体",
  "植被",
  "建筑",
  "农田",
  "裸地",
];
const nodes = new Map<number, Omit<LabelTreeNode, "children">>();
const attributes = new Map<number, LabelAttribute[]>();
groups.forEach((nodeName, index) =>
  nodes.set(101 + index, {
    id: 101 + index,
    parentId: 0,
    nodeType: "GROUP",
    nodeName,
    sortOrder: index + 1,
  }),
);
names.forEach((nodeName, index) => {
  const id = index + 1;
  nodes.set(id, {
    id,
    parentId: 101 + Math.floor(index / 6),
    nodeName,
    nodeType: "LABEL",
    sortOrder: (index % 6) + 1,
  });
  attributes.set(id, [
    {
      id: id * 10,
      attributeName: "已确认",
      sortOrder: 1,
      config: {
        valueType: "BOOLEAN",
        defaultValue: false,
        readOnly: false,
        required: false,
        constraint: {},
      },
      toolBindings: [],
    },
  ]);
});
const initialCatalog = {
  nodes: Object.fromEntries(nodes),
  attributes: Object.fromEntries(attributes),
  nextNodeId: 105,
  nextAttributeId: 241,
};
type LabelCatalog = typeof initialCatalog;
const catalog = createLocalSnapshot(
  "label-catalog-v1",
  initialCatalog,
  (value): value is LabelCatalog => {
    const state = value as Partial<LabelCatalog> | null;
    return (
      !!state?.nodes &&
      typeof state.nodes === "object" &&
      Object.values(state.nodes).every(
        (node) =>
          typeof node?.nodeName === "string" &&
          Number.isSafeInteger(node.parentId),
      ) &&
      !!state.attributes &&
      typeof state.attributes === "object" &&
      Object.values(state.attributes).every(Array.isArray) &&
      Number.isSafeInteger(state.nextNodeId) &&
      Number.isSafeInteger(state.nextAttributeId)
    );
  },
);

/** 查找节点，缺失时交由现有页面错误态提示。 */
function requireNode(state: LabelCatalog, id: number) {
  const node = state.nodes[id];
  if (!node)
    throw new Error(i18n.global.t("labelManagement.api.nodeDataEmpty"));
  return node;
}

/** 递归生成只读快照，分组和叶子使用统一节点 ID。 */
function withChildren(
  state: LabelCatalog,
  node: Omit<LabelTreeNode, "children">,
): LabelTreeNode {
  return { ...node, children: treeNodes(state, node.id) };
}

/** 获取指定父级下的完整树。 */
function treeNodes(state: LabelCatalog, parentId: number): LabelTreeNode[] {
  return Object.values(state.nodes)
    .filter((node) => node.parentId === parentId)
    .map((node) => withChildren(state, node));
}

/** 从当前目录快照读取树，不重新加载内置样例。 */
export async function listNodes() {
  return treeNodes(await catalog.read(), 0);
}

/** 保存节点前验证父级和类型，禁止把分组移动到自身后代。 */
export function saveNode(input: LabelTreeNodeInput, id?: number) {
  return catalog.update((state) => {
    const current = id === undefined ? undefined : requireNode(state, id);
    const name = input.nodeName.trim();
    let parentId = input.parentId;
    while (parentId) {
      const parent = requireNode(state, parentId);
      if (parentId === id || parent.nodeType !== "GROUP")
        throw new Error(i18n.global.t("labelManagement.api.requestFailed"));
      parentId = parent.parentId;
    }
    if (!name || (current && current.nodeType !== input.nodeType))
      throw new Error(i18n.global.t("labelManagement.api.requestFailed"));
    const node = {
      ...input,
      id: id ?? state.nextNodeId++,
      nodeName: name,
      sortOrder: current?.sortOrder ?? state.nextNodeId,
    };
    state.nodes[node.id] = node;
    return withChildren(state, node);
  });
}

/** 删除分组与其子节点，已分配的标识不会被复用。 */
function removeNode(state: LabelCatalog, id: number): void {
  requireNode(state, id);
  for (const child of treeNodes(state, id)) removeNode(state, child.id);
  delete state.nodes[id];
  delete state.attributes[id];
}

/** 删除整棵子树后一次提交。 */
export function deleteNode(id: number) {
  return catalog.update((state) => removeNode(state, id));
}

/** 获取标签字段及属性绑定快照。 */
function labelDetail(state: LabelCatalog, id: number) {
  const node = requireNode(state, id);
  if (node.nodeType !== "LABEL")
    throw new Error(i18n.global.t("labelManagement.api.detailDataEmpty"));
  return {
    id,
    labelName: node.nodeName,
    labelDescription: node.nodeDescription,
    attributes: utils.cloneDeep(state.attributes[id] ?? []),
  };
}

/** 为规则样例提供稳定名称，用户改动从当前目录读取。 */
export function getInitialLabel(id: number) {
  return labelDetail(initialCatalog, id);
}

/** 如允许缺失，用于兼容其他记录中的旧标签引用。 */
export function getLabel(id: number): Promise<ReturnType<typeof labelDetail>>;
export function getLabel(
  id: number,
  allowMissing: true,
): Promise<ReturnType<typeof labelDetail> | undefined>;
export async function getLabel(id: number, allowMissing = false) {
  const state = await catalog.read();
  if (allowMissing && state.nodes[id]?.nodeType !== "LABEL") return undefined;
  return labelDetail(state, id);
}

/** 获取需要修改的已有属性，避免更新其他标签的同名字段。 */
function requireAttribute(rows: LabelAttribute[], id: number) {
  const row = rows.find((item) => item.id === id);
  if (!row)
    throw new Error(i18n.global.t("labelManagement.api.detailDataEmpty"));
  return row;
}

/** 新建或修改属性，编辑时保留原属性 ID 与绑定。 */
export function saveAttribute(
  labelId: number,
  input: LabelAttributeInput,
  attributeId?: number,
) {
  return catalog.update((state) => {
    const { attributes: rows } = labelDetail(state, labelId);
    const name = input.attributeName.trim();
    if (
      !name ||
      rows.some((row) => row.id !== attributeId && row.attributeName === name)
    )
      throw new Error(i18n.global.t("labelManagement.api.requestFailed"));
    const fields = { ...utils.cloneDeep(input), attributeName: name };
    if (attributeId === undefined) {
      rows.push({
        ...fields,
        id: state.nextAttributeId++,
        sortOrder: rows.length + 1,
        toolBindings: [],
      });
    } else {
      Object.assign(requireAttribute(rows, attributeId), fields);
    }
    state.attributes[labelId] = rows;
    return labelDetail(state, labelId);
  });
}

/** 删除标签属性并更新详情使用的共享集合。 */
export function deleteAttribute(labelId: number, attributeId: number) {
  return catalog.update((state) => {
    const { attributes: rows } = labelDetail(state, labelId);
    requireAttribute(rows, attributeId);
    state.attributes[labelId] = rows.filter((row) => row.id !== attributeId);
  });
}

/** 整体覆盖属性绑定，保留属性的配置和排序。 */
export function saveBindings(
  labelId: number,
  attributeId: number,
  bindings: LabelPropertyToolBinding[],
) {
  return catalog.update((state) => {
    const { attributes: rows } = labelDetail(state, labelId);
    requireAttribute(rows, attributeId).toolBindings =
      utils.cloneDeep(bindings);
    state.attributes[labelId] = rows;
    return labelDetail(state, labelId);
  });
}
