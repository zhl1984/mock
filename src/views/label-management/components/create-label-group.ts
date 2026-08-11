import type { LabelTreeNode, LabelTreeNodeInput } from "@/api/label";
import { deepFilter, deepMap, type TreeMapResult } from "@/utils/tree";

export const NO_PARENT_VALUE = "__no_parent_label_group__";

export type LabelGroupCascaderOption = {
  value: string | number;
  label: string;
  children?: LabelGroupCascaderOption[];
};

export type CreateLabelGroupFormValues = {
  name: string;
  description: string;
  parentPath: Array<string | number>;
};

export type CreateLabelFormValues = CreateLabelGroupFormValues & {
  code: string;
};

type LabelGroupPathNode = {
  type: LabelTreeNode["type"];
  pid: LabelTreeNode["pid"];
  path: readonly (string | number)[];
};

/** 将完整标签树转换为仅包含分组的级联选项，并补充无父分组选项。 */
export function buildGroupCascaderOptions(
  tree: readonly TreeMapResult<LabelTreeNode>[],
  noParentLabel: string,
): LabelGroupCascaderOption[] {
  const groupTree = deepFilter(tree, (node) => node.type === "group");
  const groupOptions = deepMap(groupTree, (node) => ({
    label: node.name,
    value: node.id,
  }));

  return [{ label: noParentLabel, value: NO_PARENT_VALUE }, ...groupOptions];
}

/** 将弹窗表单值转换为不包含标签专属 code 的分组创建参数。 */
export function buildCreateLabelGroupInput(
  values: CreateLabelGroupFormValues,
): LabelTreeNodeInput {
  const parentValue = values.parentPath[values.parentPath.length - 1];

  return {
    description: values.description.trim(),
    name: values.name.trim(),
    pid:
      parentValue === undefined || parentValue === NO_PARENT_VALUE
        ? null
        : parentValue,
    type: "group",
  };
}

/** 根据当前分组或标签节点计算表单默认使用的完整分组路径。 */
export function resolveLabelGroupPath(
  nodeId: string | number | null,
  mapping: ReadonlyMap<string | number, LabelGroupPathNode>,
): Array<string | number> {
  const selectedNode = nodeId === null ? undefined : mapping.get(nodeId);

  if (selectedNode?.type === "group") {
    return [...selectedNode.path];
  }

  if (selectedNode?.pid !== null && selectedNode?.pid !== undefined) {
    return [...(mapping.get(selectedNode.pid)?.path ?? [NO_PARENT_VALUE])];
  }

  return [NO_PARENT_VALUE];
}

/** 将标签弹窗表单值转换为标签创建接口所需的参数。 */
export function buildCreateLabelInput(
  values: CreateLabelFormValues,
): LabelTreeNodeInput {
  const parentValue = values.parentPath[values.parentPath.length - 1];

  return {
    code: values.code.trim(),
    description: values.description.trim(),
    name: values.name.trim(),
    pid:
      parentValue === undefined || parentValue === NO_PARENT_VALUE
        ? null
        : parentValue,
    type: "label",
  };
}
