import type { PermissionMenuDto } from "@/api/member-management";

/** 角色表格行，在接口角色基础上补充列表展示字段。 */
export interface RoleRow {
  accountCount: number;
  createTime: string;
  createdAt: string;
  description: string;
  id: number;
  name: string;
  roleCode: string;
}

/** 收集一级菜单及其直属子菜单中 checked=true 的 ID，不提交界面未展示的更深层目录。 */
export function collectCheckedPermissionIds(
  nodes: PermissionMenuDto[],
): number[] {
  return nodes.flatMap((node) => {
    const childIds = node.children
      .filter((child) => child.checked)
      .map((child) => child.id);
    const allChildrenChecked =
      node.children.length > 0 && childIds.length === node.children.length;
    const parentChecked =
      node.children.length === 0 ? node.checked : allChildrenChecked;
    return [...(parentChecked ? [node.id] : []), ...childIds];
  });
}

/**
 * 根据本次明确切换的复选框同步一级菜单与直属子菜单。
 * 勾选父菜单会全选直属子菜单；全部直属子菜单选中后父菜单才进入已选集合。
 */
export function normalizePermissionSelection(
  groups: PermissionMenuDto[],
  previousIds: number[],
  changedId: number,
  checked: boolean,
): number[] {
  const next = new Set(previousIds);
  const group = groups.find(
    (item) =>
      item.id === changedId ||
      item.children.some((child) => child.id === changedId),
  );

  // 接口树变更导致节点暂时不在当前层级时，仍忠实保留用户的单项操作。
  if (!group) {
    if (checked) next.add(changedId);
    else next.delete(changedId);
    return [...next];
  }

  const childIds = group.children.map((child) => child.id);
  // 一级菜单由用户直接切换时，直属子菜单必须保持相同状态。
  if (group.id === changedId) {
    [group.id, ...childIds].forEach((id) => {
      if (checked) next.add(id);
      else next.delete(id);
    });
    return [...next];
  }

  // 子菜单切换只影响当前分组，避免组件派生父级值缺失时误清其他分组。
  if (checked) next.add(changedId);
  else next.delete(changedId);
  if (childIds.length > 0 && childIds.every((id) => next.has(id))) {
    next.add(group.id);
  } else {
    next.delete(group.id);
  }

  return [...next];
}
