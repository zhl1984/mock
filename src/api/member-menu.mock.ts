import type { MenuTreeNode } from "@/api/auth";

/** 后端「数据总览」菜单权限键。mock 只替换这个节点。 */
export const EXECUTIVE_DASHBOARD_MENU_KEY = "executive-dashboard";

/** 「数据总览」子菜单权限键，对应原数据总览页面。 */
export const EXECUTIVE_DATA_OVERVIEW_MENU_KEY = "executive-dashboard-data";

/** 「项目总览」子菜单权限键，对应项目状态与进度页。 */
export const EXECUTIVE_PROJECT_OVERVIEW_MENU_KEY =
  "executive-dashboard-project";

/** 分组类型。侧栏只有分组节点才会展开子菜单。 */
const MENU_GROUP_TYPE = 1;

/** 路由类型，与当前 users/me 菜单节点的 menuType 一致。 */
const MENU_ROUTE_TYPE = 2;

/**
 * 设计分支临时菜单。
 * 节点字段与 users/me 的 menuTree 一致；父节点改为分组，才能挂出两个子页面。
 * 后端菜单下发子节点后删除本 mock。
 */
function createExecutiveDashboardMenu(parent: MenuTreeNode): MenuTreeNode {
  return {
    id: parent.id,
    parentId: parent.parentId,
    menuName: parent.menuName || "数据总览",
    menuType: MENU_GROUP_TYPE,
    permissionKey: EXECUTIVE_DASHBOARD_MENU_KEY,
    children: [
      {
        id: -91001,
        parentId: parent.id,
        menuName: "数据总览",
        menuType: MENU_ROUTE_TYPE,
        permissionKey: EXECUTIVE_DATA_OVERVIEW_MENU_KEY,
        children: [],
      },
      {
        id: -91002,
        parentId: parent.id,
        menuName: "项目总览",
        menuType: MENU_ROUTE_TYPE,
        permissionKey: EXECUTIVE_PROJECT_OVERVIEW_MENU_KEY,
        children: [],
      },
    ],
  };
}

/** 在 users/me 的 menuTree 中替换数据总览节点，其余菜单保持接口原样。 */
export function mockUsersMeMenuTree(
  menuTree: readonly MenuTreeNode[] | null | undefined,
): MenuTreeNode[] {
  const source = Array.isArray(menuTree) ? menuTree : [];
  return source.map((node) => replaceExecutiveDashboardMenu(node));
}

/** 递归替换数据总览节点，未命中的节点保持原引用。 */
function replaceExecutiveDashboardMenu(node: MenuTreeNode): MenuTreeNode {
  // 命中后整段替换，避免接口原有空 children 覆盖设计子菜单。
  if (node.permissionKey === EXECUTIVE_DASHBOARD_MENU_KEY) {
    return createExecutiveDashboardMenu(node);
  }

  const sourceChildren = node.children ?? [];
  const children = sourceChildren.map((child) =>
    replaceExecutiveDashboardMenu(child),
  );
  const childrenChanged = children.some(
    (child, index) => child !== sourceChildren[index],
  );
  return childrenChanged ? { ...node, children } : node;
}
