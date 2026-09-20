import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";

import {
  getMemberInfoApi,
  type MemberInfo,
  type MenuTreeNode,
} from "@/api/auth";
import { LOGIN_PLATFORM } from "@/constants/storage";
import { MENU_TREE } from "@/router/menuTree";

export type CurrentUser = Omit<MemberInfo, "menuTree">;

const LOCAL_SYSTEM_MANAGEMENT_MENU: MenuTreeNode = {
  id: -1,
  parentId: 0,
  menuName: "系统管理",
  menuType: 1,
  permissionKey: "system-management",
  children: [
    {
      id: -2,
      parentId: -1,
      menuName: "商户列表",
      menuType: 2,
      permissionKey: "merchant-management",
      children: [],
    },
  ],
};

/** 复制本地设计菜单，确保菜单展示不会改写共享的静态配置。 */
function cloneMenuTree(menuTree: readonly MenuTreeNode[]): MenuTreeNode[] {
  return menuTree.map((menu) => ({
    ...menu,
    children: cloneMenuTree(menu.children),
  }));
}

/** 复制用户资料并整理菜单树，避免直接修改 API 返回对象。 */
function normalizeMemberInfo(member: MemberInfo): CurrentUser {
  const { menuTree: _menuTree, ...currentUser } = member;
  return currentUser;
}

/** 本地设计时为 admin 投影目标导航，生产环境保持服务端权限不变。 */
export function getEffectiveMenuTree(member: MemberInfo): MenuTreeNode[] {
  if (!import.meta.env.DEV || member.loginName !== "admin") {
    return member.menuTree;
  }

  return [
    ...cloneMenuTree(MENU_TREE),
    cloneMenuTree([LOCAL_SYSTEM_MANAGEMENT_MENU])[0],
  ];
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

    initializationPromise = getMemberInfoApi()
      .then((member) => {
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
    user.value = normalizeMemberInfo(member);
    menus.value = getEffectiveMenuTree(member);
  }

  /** 清理内存中的用户资料，不尝试读取或删除 HttpOnly Cookie。 */
  function clearSession() {
    user.value = null;
    menus.value = [];
  }

  return {
    clearSession,
    initialize,
    setUser,
    user,
    menus,
  };
});
