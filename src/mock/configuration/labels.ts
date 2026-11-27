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
let nextNodeId = 105;
let nextAttributeId = 241;

/** 查找节点，缺失时交由现有页面错误态提示。 */
function requireNode(id: number) {
  const node = nodes.get(id);
  if (!node)
    throw new Error(i18n.global.t("labelManagement.api.nodeDataEmpty"));
  return node;
}

/** 递归生成只读快照，分组和叶子使用统一节点 ID。 */
function withChildren(node: Omit<LabelTreeNode, "children">): LabelTreeNode {
  return { ...node, children: listNodes(node.id) };
}

/** 获取指定父级下的完整树。 */
export function listNodes(parentId = 0): LabelTreeNode[] {
  return [...nodes.values()]
    .filter((node) => node.parentId === parentId)
    .map(withChildren);
}

/** 保存节点前验证父级和类型，禁止把分组移动到自身后代。 */
export function saveNode(
  input: LabelTreeNodeInput,
  id?: number,
): LabelTreeNode {
  const current = id === undefined ? undefined : requireNode(id);
  const name = input.nodeName.trim();
  let parentId = input.parentId;
  while (parentId) {
    const parent = requireNode(parentId);
    if (parentId === id || parent.nodeType !== "GROUP")
      throw new Error(i18n.global.t("labelManagement.api.requestFailed"));
    parentId = parent.parentId;
  }
  if (!name || (current && current.nodeType !== input.nodeType))
    throw new Error(i18n.global.t("labelManagement.api.requestFailed"));
  const node = {
    ...input,
    id: id ?? nextNodeId++,
    nodeName: name,
    sortOrder: current?.sortOrder ?? nextNodeId,
  };
  nodes.set(node.id, node);
  return withChildren(node);
}

/** 删除分组与其子节点，已分配的标识不会被复用。 */
export function deleteNode(id: number): void {
  requireNode(id);
  for (const child of listNodes(id)) deleteNode(child.id);
  nodes.delete(id);
  attributes.delete(id);
}

/** 获取标签字段及属性绑定快照。 */
export function getLabel(id: number) {
  const node = requireNode(id);
  if (node.nodeType !== "LABEL")
    throw new Error(i18n.global.t("labelManagement.api.detailDataEmpty"));
  return {
    id,
    labelName: node.nodeName,
    labelDescription: node.nodeDescription,
    attributes: utils.cloneDeep(attributes.get(id) ?? []),
  };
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
  const { attributes: rows } = getLabel(labelId);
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
      id: nextAttributeId++,
      sortOrder: rows.length + 1,
      toolBindings: [],
    });
  } else {
    Object.assign(requireAttribute(rows, attributeId), fields);
  }
  attributes.set(labelId, rows);
  return getLabel(labelId);
}

/** 删除标签属性并更新详情使用的共享集合。 */
export function deleteAttribute(labelId: number, attributeId: number): void {
  const { attributes: rows } = getLabel(labelId);
  requireAttribute(rows, attributeId);
  attributes.set(
    labelId,
    rows.filter((row) => row.id !== attributeId),
  );
}

/** 整体覆盖属性绑定，保留属性的配置和排序。 */
export function saveBindings(
  labelId: number,
  attributeId: number,
  bindings: LabelPropertyToolBinding[],
) {
  const { attributes: rows } = getLabel(labelId);
  requireAttribute(rows, attributeId).toolBindings = utils.cloneDeep(bindings);
  attributes.set(labelId, rows);
  return getLabel(labelId);
}
