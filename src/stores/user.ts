import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";

import {
  getMemberInfoApi,
  type MemberInfo,
  type MenuTreeNode,
} from "@/api/auth";
import { MemberRoleCode } from "@/constants/member";
import { LOGIN_PLATFORM } from "@/constants/storage";

export type CurrentUser = Omit<MemberInfo, "menuTree">;

/**
 * 设计分支临时菜单根节点。
 * 使用负数，避免和后端菜单主键撞车；去掉本段后侧栏恢复为接口原树。
 */
const DEV_MENU_ROOT_ID = -9000;

/**
 * 在后端菜单后面追加 dev 分组，方便直接打开项目管理、标注任务和质检任务。
 * menuType 1 是分组、2 是路由，与侧栏协议一致。
 * 子项 permissionKey 使用路由名，列表页和对应详情页会一起放行。
 */
function appendDevMenu(menuTree: MenuTreeNode[]): MenuTreeNode[] {
  return [
    ...menuTree,
    {
      id: DEV_MENU_ROOT_ID,
      parentId: 0,
      menuName: "old menu(dev)",
      menuType: 1,
      permissionKey: "dev",
      children: [
        {
          id: DEV_MENU_ROOT_ID - 3,
          parentId: DEV_MENU_ROOT_ID,
          menuName: "project-management",
          menuType: 2,
          permissionKey: "project-management",
          children: [],
        },
        {
          id: DEV_MENU_ROOT_ID - 4,
          parentId: DEV_MENU_ROOT_ID,
          menuName: "task-management",
          menuType: 2,
          permissionKey: "task-management",
          children: [],
        },
        {
          id: DEV_MENU_ROOT_ID - 1,
          parentId: DEV_MENU_ROOT_ID,
          menuName: "annotation-task",
          menuType: 2,
          permissionKey: "annotation-task",
          children: [],
        },
        {
          id: DEV_MENU_ROOT_ID - 2,
          parentId: DEV_MENU_ROOT_ID,
          menuName: "quality-task",
          menuType: 2,
          permissionKey: "quality-task",
          children: [],
        },
      ],
    },
  ];
}

/** 复制用户资料并整理菜单树，避免直接修改 API 返回对象。 */
function normalizeMemberInfo(member: MemberInfo): CurrentUser {
  const { menuTree: _menuTree, ...currentUser } = member;
  return currentUser;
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
        user.value = normalizeMemberInfo(member);
        menus.value = appendDevMenu(member.menuTree ?? []);
        window.sessionStorage.setItem(
          LOGIN_PLATFORM,
          member.roleCode === MemberRoleCode.MerchantAdministrator ? "2" : "1",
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
    menus.value = appendDevMenu(member.menuTree ?? []);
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
