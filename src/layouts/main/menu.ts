import type { Component } from "vue";
import {
  AppstoreOutlined,
  BarChartOutlined,
  DeploymentUnitOutlined,
  ClusterOutlined,
  TeamOutlined,
  MenuOutlined,
  CodeOutlined,
} from "@ant-design/icons-vue";
import { getPermissionKeys, type MenuRoute } from "@/router/index";
import type { RouteLocationNormalizedLoaded } from "vue-router";
import { deepEach2, deepMap, deepFilter } from "@/utils/tree";
import type { MemberInfo } from "@/api/auth";

export type MenuItem = {
  icon?: Component;
  order: number;
  path: string;
  permissionKey: string;
  title: string;
};

export type MenuGroup = {
  children: MenuGroup[];
  type: string;
  path?: string;
  permissionKey: string;
  key: string;
  icon?: Component;
  order: number;
  title: string;
};

export const menuGroupIcons: Record<string, Component> = {
  dashboard: BarChartOutlined,
  // 数据总览改为分组后不再读取路由图标，继续使用原图表图标。
  "executive-dashboard": BarChartOutlined,
  config: AppstoreOutlined,
  project: DeploymentUnitOutlined,
  member: TeamOutlined,
  "system-management": ClusterOutlined,
};

export const MENU_GROUP = "GROUP";
export const MENU_ROUTE = "ROUTE";
export const MENU_BTN = "BUTTON";

export const menuTypeMap: Map<number, string> = new Map([
  [1, MENU_GROUP],
  [2, MENU_ROUTE],
  [3, MENU_BTN],
]);

/** 保留后端权限菜单，并仅在开发环境追加独立的在建功能目录。 */
export function getGroupedMenus(
  menuTree: readonly MemberInfo["menuTree"][number][],
  routes: readonly MenuRoute[],
  translate: (key: string) => string,
): MenuGroup[] {
  const routeMap = new Map<string, MenuRoute>();
  routes.forEach((route) => {
    const keys = route.meta?.permissionKeys ?? [String(route.name)];
    keys.forEach((key) => {
      // 同一权限可能对应页面和详情等多个路由，菜单只绑定一个可展示入口。
      if (route.meta?.menu === true && !routeMap.has(key)) {
        routeMap.set(key, route);
      }
    });
  });

  const groupTree = deepMap(menuTree, (item, index) => {
    const route = routeMap.get(item.permissionKey);
    const type = menuTypeMap.get(item.menuType);
    const isRoute = type === MENU_ROUTE;
    return {
      type,
      path: route?.path,
      permissionKey: item.permissionKey,
      key: String(item.id),
      icon: isRoute
        ? route?.meta?.icon
        : menuGroupIcons[item.permissionKey] || MenuOutlined,
      order: index,
      title: route?.meta?.titleKey
        ? translate(route?.meta?.titleKey)
        : item.menuName,
    };
  });
  const filteredTree = deepFilter(groupTree, (item) =>
    Boolean(item.path || item.children?.length),
  ) as MenuGroup[];

  // 开发目录是原权限菜单之外的第二份入口，不移动或删除后端配置。
  if (import.meta.env.DEV) {
    // 路由表包含详情与表单等隐藏页面，开发目录继续遵守 menu 标记。
    const developingRoutes = routes
      .filter(
        (route) => route.meta?.developing === true && route.meta?.menu === true,
      )
      .sort(
        (left, right) => (left.meta?.order ?? 0) - (right.meta?.order ?? 0),
      );
    // 即使暂无在建页面也保留目录，明确开发环境的固定入口位置。
    filteredTree.push({
      type: MENU_GROUP,
      key: "developing:group",
      permissionKey: "developing:group",
      icon: CodeOutlined,
      order: filteredTree.length,
      title: translate("navigation.groups.developing"),
      // 名称用于隔离重复入口的 key；地址保持原样，不注册第二份路由。
      children: developingRoutes.map((route, index) => ({
        type: MENU_ROUTE,
        key: `developing:route:${String(route.name)}`,
        permissionKey: String(route.name),
        path: route.path,
        icon: route.meta?.icon,
        order: index,
        title: route.meta?.titleKey
          ? translate(route.meta.titleKey)
          : String(route.name),
        children: [],
      })),
    });
  }
  return filteredTree;
}

/* 根据当前路由获取激活的菜单 */
export function getActiveMenuPath(
  groupTree: readonly MenuGroup[],
  route: MenuRoute | RouteLocationNormalizedLoaded,
): MenuGroup[] {
  let path: MenuGroup[] = [];
  const permissionKeys = getPermissionKeys(route);
  if (!permissionKeys.length) return path;
  let isFind = false;
  deepEach2(groupTree, (item, index, parent, depth) => {
    path = path.slice(0, depth).concat(item);
    // 代表已经找到对应权限
    if (permissionKeys.includes(item.permissionKey)) {
      isFind = true;
      return false;
    }
  });
  return isFind ? path : [];
}
