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
 * 根据本次复选框变化同步一级菜单与直属子菜单。
 * 勾选父菜单会全选直属子菜单；全部直属子菜单选中后父菜单才进入已选集合。
 */
export function normalizePermissionSelection(
  groups: PermissionMenuDto[],
  previousIds: number[],
  changedIds: number[],
): number[] {
  const previous = new Set(previousIds);
  const next = new Set(changedIds);

  groups.forEach((group) => {
    const childIds = group.children.map((child) => child.id);
    const parentAdded = !previous.has(group.id) && next.has(group.id);
    const parentRemoved = previous.has(group.id) && !next.has(group.id);

    // 主动勾选父菜单时同步选中全部直属子菜单。
    if (parentAdded) {
      childIds.forEach((id) => next.add(id));
      return;
    }

    // 主动取消父菜单时同步移除全部直属子菜单。
    if (parentRemoved) {
      childIds.forEach((id) => next.delete(id));
      return;
    }

    // 只有全部直属子菜单选中时才提交父级；部分选中由界面展示半选状态。
    if (childIds.length > 0 && childIds.every((id) => next.has(id))) {
      next.add(group.id);
    } else {
      next.delete(group.id);
    }
  });

  return [...next];
}
