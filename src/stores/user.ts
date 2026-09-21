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
  menuName: "运维管理",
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

const LOCAL_TARGET_GROUP_KEYS = new Set([
  "production-center",
  "configuration-management",
  "system-management",
]);
const LOCAL_TARGET_GROUPS = MENU_TREE.filter((menu) =>
  LOCAL_TARGET_GROUP_KEYS.has(menu.permissionKey),
);
const LOCAL_TARGET_GROUP_BY_PERMISSION = new Map(
  LOCAL_TARGET_GROUPS.flatMap((group) =>
    group.children.map((menu) => [menu.permissionKey, group.permissionKey]),
  ),
);

/** 复制本地设计菜单，确保菜单展示不会改写共享的静态配置。 */
function cloneMenuTree(menuTree: readonly MenuTreeNode[]): MenuTreeNode[] {
  return menuTree.map((menu) => ({
    ...menu,
    children: cloneMenuTree(menu.children),
  }));
}

/** 按本地目标分组重排服务端已授权菜单，不扩大页面权限集合。 */
function projectGrantedMenuTree(menuTree: readonly MenuTreeNode[]): {
  hasMerchantPermission: boolean;
  menuTree: MenuTreeNode[];
} {
  const projectedMenus = new Map<string, MenuTreeNode>();
  const retainedTargetGroupChildren = new Map<string, MenuTreeNode[]>();

  /** 从原树抽离需要迁移的页面，其余菜单保持原有层级。 */
  function extractProjectedMenus(
    menus: readonly MenuTreeNode[],
  ): MenuTreeNode[] {
    return menus.flatMap((menu) => {
      const targetGroupKey = LOCAL_TARGET_GROUP_BY_PERMISSION.get(
        menu.permissionKey,
      );

      if (targetGroupKey) {
        // 同一权限只投影一次，避免服务端重复节点造成多个激活入口。
        if (!projectedMenus.has(menu.permissionKey)) {
          projectedMenus.set(menu.permissionKey, cloneMenuTree([menu])[0]);
        }
        return [];
      }

      const children = extractProjectedMenus(menu.children);

      // 旧运维分组并入原系统管理，未知子项也保留在合并后的分组。
      const groupKey =
        menu.permissionKey === "operations-management"
          ? "system-management"
          : menu.permissionKey;
      if (LOCAL_TARGET_GROUP_KEYS.has(groupKey)) {
        retainedTargetGroupChildren.set(groupKey, [
          ...(retainedTargetGroupChildren.get(groupKey) ?? []),
          ...children,
        ]);
        return [];
      }

      // 纯分组的子菜单全部迁移后不再保留空壳。
      if (menu.menuType === 1 && children.length === 0) {
        return [];
      }

      return [{ ...menu, children }];
    });
  }

  const retainedMenus = extractProjectedMenus(menuTree);
  const targetGroups = LOCAL_TARGET_GROUPS.flatMap<MenuTreeNode>((group) => {
    const projectedChildren = group.children.flatMap<MenuTreeNode>(
      (template) => {
        const grantedMenu = projectedMenus.get(template.permissionKey);

        if (!grantedMenu) {
          return [];
        }

        return [
          {
            ...grantedMenu,
            menuName: template.menuName,
            parentId: group.id,
            menuType: template.menuType,
          },
        ];
      },
    );
    const retainedChildren =
      retainedTargetGroupChildren.get(group.permissionKey) ?? [];
    const children = [...projectedChildren, ...retainedChildren];

    if (children.length === 0) {
      return [];
    }

    return [{ ...group, children }];
  });

  return {
    hasMerchantPermission: projectedMenus.has("merchant-management"),
    menuTree: [...retainedMenus, ...targetGroups],
  };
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

  const projection = projectGrantedMenuTree(member.menuTree);
  const menus = projection.menuTree;

  if (!projection.hasMerchantPermission) {
    const systemGroup = menus.find(
      (menu) => menu.permissionKey === "system-management",
    );
    // 模型已投影到系统组时，商户设计入口追加到同组，避免重复分组。
    if (systemGroup) {
      systemGroup.children.unshift({
        ...cloneMenuTree(LOCAL_SYSTEM_MANAGEMENT_MENU.children)[0],
        parentId: systemGroup.id,
      });
    } else {
      menus.push(cloneMenuTree([LOCAL_SYSTEM_MANAGEMENT_MENU])[0]);
    }
  }

  const teamIndex = menus.findIndex((menu) => menu.permissionKey === "member");
  if (teamIndex >= 0) {
    const [team] = menus.splice(teamIndex, 1);
    team.menuName = "团队管理";
    // 团队管理排在配置管理之后；无配置权限时仍紧接生产中心。
    const configurationIndex = menus.findIndex(
      (menu) => menu.permissionKey === "configuration-management",
    );
    const precedingIndex =
      configurationIndex >= 0
        ? configurationIndex
        : menus.findIndex((menu) => menu.permissionKey === "production-center");
    menus.splice(precedingIndex >= 0 ? precedingIndex + 1 : teamIndex, 0, team);
  }
  return menus;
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
