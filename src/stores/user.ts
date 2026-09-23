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

/** 复制用户资料并整理菜单树，避免直接修改 API 返回对象。 */
function normalizeMemberInfo(member: MemberInfo): CurrentUser {
  const { menuTree: _menuTree, ...currentUser } = member;
  return currentUser;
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
        window.sessionStorage.removeItem(LOCAL_DESIGN_ADMIN_SESSION);
        user.value = normalizeMemberInfo(member);
        menus.value = MENU_TREE;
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
    menus.value = MENU_TREE;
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
    setUser,
    user,
    menus,
  };
});
