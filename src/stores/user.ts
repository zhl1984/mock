import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";

import {
  getMemberInfoApi,
  type MemberInfo,
  type MenuTreeNode,
} from "@/api/auth";
import { MemberRoleCode } from "@/constants/member";
import { LOGIN_PLATFORM, LOGIN_SOURCE } from "@/constants/storage";

export type CurrentUser = Omit<MemberInfo, "menuTree">;

/** 复制用户资料并整理菜单树，避免直接修改 API 返回对象。 */
function normalizeMemberInfo(member: MemberInfo): CurrentUser {
  const { menuTree: _menuTree, ...currentUser } = member;
  return currentUser;
}

/** 按用户来源优先、角色其次保存固定入口标识，不缓存凭据或跳转 URL。 */
function saveLoginSource(member: MemberInfo): void {
  const source =
    member.userType === "EXPERT_CLOUD"
      ? LOGIN_SOURCE.EXPERT_CLOUD
      : member.roleCode === MemberRoleCode.MerchantAdministrator
        ? LOGIN_SOURCE.ADMIN
        : LOGIN_SOURCE.NORMAL;
  window.sessionStorage.setItem(LOGIN_PLATFORM, source);
}

export const useUserStore = defineStore("user", () => {
  const user = ref<CurrentUser | null>(null);
  const menus = shallowRef<MenuTreeNode[]>([]);
  /** 账号密码登录返回需要修改默认密码时，进入主页后展示提示。 */
  const pwdChangeRequired = ref(false);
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
        setUser(member);
      })
      .catch(() => {
        user.value = null;
      })
      .finally(() => {
        initializationPromise = null;
      });

    return initializationPromise;
  }

  /** 更新内存用户资料和登录来源，凭证仍由服务端 Cookie 管理。 */
  function setUser(member: MemberInfo) {
    saveLoginSource(member);
    user.value = normalizeMemberInfo(member);
    menus.value = member.menuTree ?? [];
  }

  /** 清理内存中的用户资料，不尝试读取或删除 HttpOnly Cookie。 */
  function clearSession() {
    user.value = null;
    menus.value = [];
    pwdChangeRequired.value = false;
  }

  return {
    clearSession,
    initialize,
    pwdChangeRequired,
    setUser,
    user,
    menus,
  };
});
