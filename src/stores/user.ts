import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";

import {
  getMemberInfoApi,
  logoutApi,
  type MemberInfo,
  type MenuTreeNode,
} from "@/api/auth";
import {
  LOCAL_DESIGN_ADMIN_SESSION,
  LOGIN_PLATFORM,
} from "@/constants/storage";
import { MENU_TREE } from "@/router/menuTree";

export type CurrentUser = Omit<MemberInfo, "menuTree">;

function cloneMenuTree(menuTree: readonly MenuTreeNode[]): MenuTreeNode[] {
  return menuTree.map((menu) => ({
    ...menu,
    children: cloneMenuTree(menu.children),
  }));
}

function collectPermissionKeys(
  menuTree: readonly MenuTreeNode[],
  keys = new Set<string>(),
): Set<string> {
  menuTree.forEach((menu) => {
    keys.add(menu.permissionKey);
    collectPermissionKeys(menu.children, keys);
  });
  return keys;
}

const DESIGN_PERMISSION_KEYS = collectPermissionKeys(MENU_TREE);
const RETIRED_PERMISSION_KEYS = new Set([
  "work-overview",
  "annotation-task",
  "quality-task",
]);

function indexMenuTree(
  menuTree: readonly MenuTreeNode[],
  index = new Map<string, MenuTreeNode>(),
): Map<string, MenuTreeNode> {
  menuTree.forEach((menu) => {
    if (!index.has(menu.permissionKey)) index.set(menu.permissionKey, menu);
    indexMenuTree(menu.children, index);
  });
  return index;
}

function cloneServerOnlyMenu(menu: MenuTreeNode): MenuTreeNode[] {
  if (
    DESIGN_PERMISSION_KEYS.has(menu.permissionKey) ||
    RETIRED_PERMISSION_KEYS.has(menu.permissionKey)
  )
    return [];

  const children = menu.children.flatMap(cloneServerOnlyMenu);
  if (menu.menuType === 1 && children.length === 0) return [];
  return [{ ...menu, children }];
}

function mergeDesignMenuTree(
  menuTree: readonly MenuTreeNode[],
): MenuTreeNode[] {
  const serverMenus = indexMenuTree(menuTree);

  function createDesignMenu(template: MenuTreeNode): MenuTreeNode {
    const serverMenu = serverMenus.get(template.permissionKey);
    const serverOnlyChildren =
      serverMenu?.children.flatMap(cloneServerOnlyMenu) ?? [];
    return {
      ...template,
      children: [
        ...template.children.map(createDesignMenu),
        ...serverOnlyChildren,
      ],
    };
  }

  return [
    ...MENU_TREE.map(createDesignMenu),
    ...menuTree.flatMap(cloneServerOnlyMenu),
  ];
}

function normalizeMemberInfo(member: MemberInfo): CurrentUser {
  const { menuTree: _menuTree, ...currentUser } = member;
  return currentUser;
}

function createLocalDesignAdmin(): MemberInfo {
  return {
    id: -1,
    loginName: "admin",
    userName: "本地设计管理员",
    phone: null,
    email: null,
    roleId: -1,
    roleCode: "R0",
    roleName: "系统管理员",
    workGroupId: null,
    workGroupName: null,
    jobDescription: "本地前端设计预览",
    menuTree: cloneMenuTree(MENU_TREE),
  };
}

export function getEffectiveMenuTree(member: MemberInfo): MenuTreeNode[] {
  const merged = mergeDesignMenuTree(member.menuTree);
  if (member.roleCode === "R0") return merged;
  const granted = collectPermissionKeys(member.menuTree);
  // 本地预览兼容已有运维授权；远端构建仍保持仅R0开放配置。
  const searchSettingsGranted =
    import.meta.env.DEV &&
    [
      "system-management",
      "operations-management",
      "merchant-management",
      "search-settings",
    ].some((key) => granted.has(key));
  /** 商户列表及清单导出须保留服务端的独立授权。 */
  function filterNewPermissions(nodes: MenuTreeNode[]): MenuTreeNode[] {
    return nodes
      .filter(
        (node) =>
          (node.permissionKey !== "platform-datasets" ||
            granted.has(node.permissionKey)) &&
          (node.permissionKey !== "prompt-templates" ||
            import.meta.env.DEV ||
            granted.has(node.permissionKey)) &&
          (node.permissionKey !== "search-settings" || searchSettingsGranted) &&
          (node.permissionKey !== "merchant-management" ||
            granted.has(node.permissionKey)) &&
          (node.permissionKey !== "semantic-candidates-export" ||
            granted.has(node.permissionKey)),
      )
      .map((node) => ({
        ...node,
        children: filterNewPermissions(node.children),
      }));
  }
  return filterNewPermissions(merged);
}

export const useUserStore = defineStore("user", () => {
  const user = ref<CurrentUser | null>(null);
  const menus = shallowRef<MenuTreeNode[]>([]);
  let initializationPromise: Promise<void> | null = null;

  function initialize(): Promise<void> {
    if (user.value) return Promise.resolve();
    if (initializationPromise) return initializationPromise;

    if (
      // import.meta.env.DEV &&
      window.sessionStorage.getItem(LOCAL_DESIGN_ADMIN_SESSION) === "1"
    ) {
      setLocalDesignAdmin();
      return Promise.resolve();
    }

    initializationPromise = getMemberInfoApi()
      .then((member) => {
        window.sessionStorage.removeItem(LOCAL_DESIGN_ADMIN_SESSION);
        user.value = normalizeMemberInfo(member);
        menus.value = getEffectiveMenuTree(member);
        if (!window.sessionStorage.getItem(LOGIN_PLATFORM)) {
          window.sessionStorage.setItem(
            LOGIN_PLATFORM,
            member.roleCode === "R0" ? "2" : "1",
          );
        }
      })
      .catch(() => {
        user.value = null;
      })
      .finally(() => {
        initializationPromise = null;
      });

    return initializationPromise;
  }

  function setUser(member: MemberInfo) {
    window.sessionStorage.removeItem(LOCAL_DESIGN_ADMIN_SESSION);
    user.value = normalizeMemberInfo(member);
    // Merge the CT designer entry from MENU_TREE while retaining server-only menus.
    menus.value = getEffectiveMenuTree(member);
  }

  function setLocalDesignAdmin(): boolean {
    // if (!import.meta.env.DEV) return false;
    const member = createLocalDesignAdmin();
    user.value = normalizeMemberInfo(member);
    menus.value = getEffectiveMenuTree(member);
    window.sessionStorage.setItem(LOCAL_DESIGN_ADMIN_SESSION, "1");
    return true;
  }

  /** 清除当前用户及会话标记，避免刷新后恢复已经清除的登录。 */
  function clearSession() {
    user.value = null;
    menus.value = [];
    window.sessionStorage.removeItem(LOCAL_DESIGN_ADMIN_SESSION);
    void logoutApi();
  }

  return {
    clearSession,
    initialize,
    setLocalDesignAdmin,
    setUser,
    user,
    menus,
  };
});
