import { ref, shallowRef } from "vue";
import { defineStore } from "pinia";

import {
  getMemberInfoApi,
  type MemberInfo,
  type MenuTreeNode,
} from "@/api/auth";
import { LOGIN_PLATFORM } from "@/constants/storage";
import { i18n } from "@/locales";

export type CurrentUser = Omit<MemberInfo, "menuTree">;

const EXECUTIVE_DASHBOARD_PERMISSION_KEY = "executive-dashboard";
const PROJECT_OVERVIEW_PERMISSION_KEY = "project-overview";
const WORK_OVERVIEW_PERMISSION_KEY = "work-overview";
const OVERVIEW_GROUP_PERMISSION_KEYS = new Set(["overview", "dashboard"]);

type OverviewMenuDefinition = {
  id: number;
  permissionKey: string;
  titleKey:
    | "navigation.menus.executiveDashboard"
    | "navigation.menus.projectOverview"
    | "navigation.menus.workOverview";
};

const OVERVIEW_MENU_DEFINITIONS: OverviewMenuDefinition[] = [
  {
    id: -101,
    permissionKey: EXECUTIVE_DASHBOARD_PERMISSION_KEY,
    titleKey: "navigation.menus.executiveDashboard",
  },
  {
    id: -102,
    permissionKey: PROJECT_OVERVIEW_PERMISSION_KEY,
    titleKey: "navigation.menus.projectOverview",
  },
  {
    id: -103,
    permissionKey: WORK_OVERVIEW_PERMISSION_KEY,
    titleKey: "navigation.menus.workOverview",
  },
];

/** 补齐数据总览分组的三个入口，避免依赖后端菜单配置的发布时序。 */
function withOverviewMenus(member: MemberInfo): MenuTreeNode[] {
  const menuTree = member.menuTree.map((item) => ({
    ...item,
    children: [...item.children],
  }));
  const overviewGroup = menuTree.find(
    (item) =>
      OVERVIEW_GROUP_PERMISSION_KEYS.has(item.permissionKey) ||
      item.children.some((child) =>
        OVERVIEW_MENU_DEFINITIONS.some(
          (definition) => definition.permissionKey === child.permissionKey,
        ),
      ),
  );

  if (!overviewGroup) {
    return [
      {
        id: -100,
        parentId: 0,
        menuName: i18n.global.t("navigation.menus.executiveDashboard"),
        menuType: 1,
        permissionKey: "overview",
        children: OVERVIEW_MENU_DEFINITIONS.map((definition) => ({
          id: definition.id,
          parentId: -100,
          menuName: i18n.global.t(definition.titleKey),
          menuType: 2,
          permissionKey: definition.permissionKey,
          children: [],
        })),
      },
      ...menuTree,
    ];
  }

  const existingKeys = new Set(
    overviewGroup.children.map((child) => child.permissionKey),
  );
  const missingMenus = OVERVIEW_MENU_DEFINITIONS.filter(
    (definition) => !existingKeys.has(definition.permissionKey),
  ).map((definition) => ({
    id: definition.id,
    parentId: overviewGroup.id,
    menuName: i18n.global.t(definition.titleKey),
    menuType: 2,
    permissionKey: definition.permissionKey,
    children: [],
  }));
  // 后端已有入口维持原始顺序，只在末尾补充尚未下发的路由节点。
  overviewGroup.children.push(...missingMenus);
  return menuTree;
}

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
        user.value = normalizeMemberInfo(member);
        menus.value = withOverviewMenus(member);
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
    menus.value = withOverviewMenus(member);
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
