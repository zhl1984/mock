import { describe, expect, it } from "vitest";

import type { MenuTreeNode } from "@/api/auth";
import type { MenuRoute } from "@/router";
import { getGroupedMenus } from "@/layouts/main/menu";

const syntheticMenuTree: MenuTreeNode[] = [
  {
    id: -3,
    parentId: 0,
    menuName: "服务端旧生产分组名称",
    menuType: 1,
    permissionKey: "production-center",
    children: [
      {
        id: -4,
        parentId: -3,
        menuName: "标签管理",
        menuType: 2,
        permissionKey: "label-management",
        children: [],
      },
      {
        id: -5,
        parentId: -3,
        menuName: "规则管理",
        menuType: 2,
        permissionKey: "rule-center",
        children: [],
      },
    ],
  },
  {
    id: -6,
    parentId: 0,
    menuName: "服务端旧运维分组名称",
    menuType: 1,
    permissionKey: "operations-management",
    children: [
      {
        id: -7,
        parentId: -6,
        menuName: "模型管理",
        menuType: 2,
        permissionKey: "model-config",
        children: [],
      },
    ],
  },
];

const routes: MenuRoute[] = [
  {
    path: "/label-management",
    name: "label-management",
    component: () => Promise.resolve({}),
    meta: {
      menu: true,
      titleKey: "navigation.menus.labelManagement",
    },
  },
  {
    path: "/rule-center",
    name: "rule-center",
    component: () => Promise.resolve({}),
    meta: {
      menu: true,
      titleKey: "navigation.menus.ruleManagement",
    },
  },
  {
    path: "/model-config",
    name: "model-config",
    component: () => Promise.resolve({}),
    meta: {
      menu: true,
      titleKey: "navigation.menus.modelManagement",
    },
  },
];

const translations: Record<string, string> = {
  "navigation.groups.production": "生产中心",
  "navigation.groups.merchant": "运维管理",
  "navigation.menus.labelManagement": "标签管理",
  "navigation.menus.ruleManagement": "规则管理",
  "navigation.menus.modelManagement": "模型管理",
};

describe("getGroupedMenus", () => {
  it("uses localized synthetic group titles and target route paths", () => {
    const menus = getGroupedMenus(
      syntheticMenuTree,
      routes,
      (key) => translations[key] ?? key,
    );

    expect(menus).toMatchObject([
      {
        permissionKey: "production-center",
        title: "生产中心",
        children: [
          { path: "/label-management", title: "标签管理" },
          { path: "/rule-center", title: "规则管理" },
        ],
      },
      {
        permissionKey: "operations-management",
        title: "运维管理",
        children: [{ path: "/model-config", title: "模型管理" }],
      },
    ]);
  });
});
