import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";

import {
  getMemberInfoApi,
  type MemberInfo,
  type MenuTreeNode,
} from "@/api/auth";
import {
  LOCAL_DESIGN_ADMIN_SESSION,
  LOGIN_PLATFORM,
} from "@/constants/storage";
import { MENU_TREE } from "@/router/menuTree";

export type CurrentUser = Omit<MemberInfo, "menuTree">;

/** 复制菜单树，确保菜单展示不会改写共享配置或接口响应。 */
function cloneMenuTree(menuTree: readonly MenuTreeNode[]): MenuTreeNode[] {
  return menuTree.map((menu) => ({
    ...menu,
    children: cloneMenuTree(menu.children),
  }));
}

/** 收集静态设计树权限键，用于合并时消除服务端旧层级中的重复入口。 */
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
const RETIRED_PERMISSION_KEYS = new Set(["annotation-task", "quality-task"]);

/** 按权限键索引服务端菜单，设计节点可复用其额外按钮配置。 */
function indexMenuTree(
  menuTree: readonly MenuTreeNode[],
  index = new Map<string, MenuTreeNode>(),
): Map<string, MenuTreeNode> {
  menuTree.forEach((menu) => {
    // 服务端偶发重复权限时仅保留第一个节点，确保设计入口唯一。
    if (!index.has(menu.permissionKey)) index.set(menu.permissionKey, menu);
    indexMenuTree(menu.children, index);
  });
  return index;
}

/** 复制服务端专属节点，同时移除已迁移到设计树的静态权限。 */
function cloneServerOnlyMenu(menu: MenuTreeNode): MenuTreeNode[] {
  if (
    DESIGN_PERMISSION_KEYS.has(menu.permissionKey) ||
    RETIRED_PERMISSION_KEYS.has(menu.permissionKey)
  )
    return [];

  const children = menu.children.flatMap(cloneServerOnlyMenu);
  // 子页面已迁移后不保留空的旧分组，避免侧栏出现无效入口。
  if (menu.menuType === 1 && children.length === 0) return [];
  return [{ ...menu, children }];
}

/** 将完整设计菜单与服务端额外菜单合并，供所有已登录账号预览。 */
function mergeDesignMenuTree(
  menuTree: readonly MenuTreeNode[],
): MenuTreeNode[] {
  const serverMenus = indexMenuTree(menuTree);

  /** 静态结构决定分组与顺序，服务端节点只补充不属于设计树的子权限。 */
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

/** 复制用户资料并整理菜单树，避免直接修改 API 返回对象。 */
function normalizeMemberInfo(member: MemberInfo): CurrentUser {
  const { menuTree: _menuTree, ...currentUser } = member;
  return currentUser;
}

/** 构造只在开发预览使用的管理员资料，不包含凭证或服务端会话数据。 */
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

/** 为所有已登录账号补齐设计菜单，同时保留服务端专属权限。 */
export function getEffectiveMenuTree(member: MemberInfo): MenuTreeNode[] {
  return mergeDesignMenuTree(member.menuTree);
}

export const useUserStore = defineStore("user", () => {
  const user = ref<CurrentUser | null>(null);
  const menus = shallowRef<MenuTreeNode[]>([]);
  let initializationPromise: Promise<void> | null = null;

  /** 用户资料为空时通过 HttpOnly Cookie 获取最新用户资料。 */
  function initialize(): Promise<void> {
    if (user.value) {
      return Promise.resolve();
    }

    if (initializationPromise) {
      return initializationPromise;
    }

    if (
      import.meta.env.DEV &&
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
        window.sessionStorage.setItem(
          LOGIN_PLATFORM,
          member.roleCode === "R0" ? "2" : "1",
        );
      })
      .catch(() => {
        user.value = null;
      })
      .finally(() => {
        initializationPromise = null;
      });

    return initializationPromise;
  }

  /** 登录成功后仅更新内存用户资料，凭证由服务端 Cookie 管理。 */
  function setUser(member: MemberInfo) {
    window.sessionStorage.removeItem(LOCAL_DESIGN_ADMIN_SESSION);
    user.value = normalizeMemberInfo(member);
    menus.value = getEffectiveMenuTree(member);
  }

  /** 后端开发账号角色缺失时创建本地设计会话；生产构建始终拒绝。 */
  function setLocalDesignAdmin(): boolean {
    if (!import.meta.env.DEV) return false;
    const member = createLocalDesignAdmin();
    user.value = normalizeMemberInfo(member);
    menus.value = getEffectiveMenuTree(member);
    window.sessionStorage.setItem(LOCAL_DESIGN_ADMIN_SESSION, "1");
    return true;
  }

  /** 清理内存中的用户资料，不尝试读取或删除 HttpOnly Cookie。 */
  function clearSession() {
    user.value = null;
    menus.value = [];
    window.sessionStorage.removeItem(LOCAL_DESIGN_ADMIN_SESSION);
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
