import { describe, expect, it } from "vitest";

import type { MenuTreeNode } from "@/api/auth";
import type { MenuRoute } from "@/router";
import { getRoutes } from "@/router";
import { MENU_TREE } from "@/router/menuTree";
import { getEffectiveMenuTree } from "@/stores/user";
import { getActiveMenuPath, getGroupedMenus } from "@/layouts/main/menu";
import zhCN from "@/locales/messages/zh-CN";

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
  "navigation.menus.labelManagement": "标签模版",
  "navigation.menus.ruleManagement": "规则管理",
  "navigation.menus.modelManagement": "模型管理",
  "navigation.groups.designers": "设计器",
  "navigation.menus.imageAnnotationWorkbench": "2D图像标注",
  "navigation.menus.pointCloudDesigner": "点云设计器",
  "navigation.menus.ctDesigner": "CT设计器",
};

describe("getGroupedMenus", () => {
  it("侧栏隐藏设计器分组，既有独立工作区路由仍可访问", () => {
    const permitted = getRoutes(MENU_TREE);
    // Adding a standalone tool must not change the management login landing page.
    expect(permitted.find((route) => route.meta?.menu === true)?.name).not.toBe(
      "ct-designer",
    );
    const designers = getGroupedMenus(
      MENU_TREE,
      permitted,
      (key) => translations[key] ?? key,
    ).find((group) => group.permissionKey === "designers");

    expect(designers).toBeUndefined();
    // Sidebar visibility must not remove task workbench routes or authentication.
    for (const name of [
      "ct-designer",
      "image-annotation-workbench",
      "point-cloud-designer",
    ]) {
      expect(permitted.find((route) => route.name === name)).toMatchObject({
        meta: { menu: false, requiresAuth: true, layout: "fullscreen" },
      });
    }
  });

  it("场景导航统一显示场景中心和场景列表", () => {
    const group = MENU_TREE.find((item) => item.permissionKey === "config");
    const scenario = group?.children.find(
      (item) => item.permissionKey === "scenario-config",
    );

    expect(group?.menuName).toBe("场景中心");
    expect(scenario?.menuName).toBe("场景列表");
    expect(zhCN.navigation.groups.configuration).toBe("场景中心");
    expect(zhCN.navigation.menus.scenarioConfig).toBe("场景列表");
  });

  it("数据总览分组暂不展示工作总览入口", () => {
    const permitted = getRoutes(MENU_TREE);
    const overview = getGroupedMenus(MENU_TREE, permitted, (key) => key).find(
      (group) => group.permissionKey === "dashboard",
    );

    expect(overview?.children.map((item) => item.permissionKey)).toEqual([
      "executive-dashboard",
      "project-overview",
    ]);
    expect(
      permitted.find((route) => route.name === "work-overview"),
    ).toMatchObject({
      path: "/work-overview",
      meta: {
        menu: false,
        titleKey: "navigation.menus.workOverview",
      },
    });
  });

  it("生产中心依次提供工作台、项目管理、任务管理和数据集管理入口", () => {
    const permitted = getRoutes(MENU_TREE);
    const production = getGroupedMenus(MENU_TREE, permitted, (key) => key).find(
      (group) => group.permissionKey === "production-center",
    );

    expect(production?.children.map((item) => item.permissionKey)).toEqual([
      "workbench",
      "project-management",
      "task-management",
      "dataset-management",
    ]);
    expect(permitted.find((route) => route.name === "workbench")).toMatchObject(
      {
        path: "/workbench",
        meta: {
          layout: "main",
          menu: true,
          titleKey: "navigation.menus.workbench",
        },
      },
    );
    expect(
      permitted.find((route) => route.name === "image-annotation-workbench"),
    ).toMatchObject({
      path: "/uitool/image-annotation",
      meta: {
        layout: "fullscreen",
        menu: false,
        permissionKeys: ["image-annotation-workbench"],
      },
    });
    expect(
      permitted.find((route) => route.name === "task-management"),
    ).toMatchObject({
      path: "/task-management",
      meta: {
        layout: "main",
        menu: true,
        titleKey: "navigation.menus.taskManagement",
      },
    });
    expect(
      permitted.find((route) => route.name === "project-tasks"),
    ).toMatchObject({
      path: "/task-management/:id/tasks",
      meta: {
        layout: "main",
        menu: false,
        permissionKeys: ["task-management"],
        titleKey: "navigation.pages.projectTasks",
      },
    });
    expect(
      permitted.find((route) => route.name === "project-management-tasks"),
    ).toMatchObject({
      path: "/project-management/:id/tasks",
      meta: {
        layout: "main",
        menu: false,
        permissionKeys: ["project-management"],
        titleKey: "navigation.pages.projectTasks",
      },
    });
  });

  it("配置管理和所有详情编辑页面均匹配稳定的列表权限", () => {
    const permitted = getRoutes(MENU_TREE);
    const groups = getGroupedMenus(MENU_TREE, permitted, (key) => key);
    expect(
      groups
        .find((group) => group.permissionKey === "configuration-management")
        ?.children.map((item) => item.permissionKey),
    ).toEqual(["label-management", "rule-center", "quality-plan"]);
    for (const name of ["label-management-detail", "label-management-edit"]) {
      expect(
        permitted.find((route) => route.name === name)?.meta,
      ).toMatchObject({
        layout: "main",
        menu: false,
        permissionKeys: ["label-management"],
      });
    }
    for (const name of ["model-config", "rule-center", "quality-plan"]) {
      for (const mode of ["detail", "edit"]) {
        const route = permitted.find((item) => item.name === name + "-" + mode);
        expect(route?.meta).toMatchObject({
          menu: false,
          layout: "main",
          permissionKeys: [name],
        });
        const active = getActiveMenuPath(groups, route! as MenuRoute);
        expect(active.at(-1)?.permissionKey).toBe(name);
        expect(active[0]?.permissionKey).toBe(
          name === "model-config"
            ? "system-management"
            : "configuration-management",
        );
      }
    }
  });

  it("新建项目路由沿用项目权限且不会被详情路由吞掉", () => {
    const routes = getRoutes(MENU_TREE);
    const create = routes.find((route) => route.name === "project-create");
    expect(create?.path).toBe("/project-management/create");
    expect(create?.meta).toMatchObject({
      layout: "main",
      menu: false,
      permissionKeys: ["project-management"],
    });
    expect(
      getRoutes([]).find((route) => route.name === "project-create"),
    ).toBeUndefined();
    expect(
      getActiveMenuPath(
        getGroupedMenus(MENU_TREE, routes, (key) => key),
        create! as MenuRoute,
      ).at(-1)?.permissionKey,
    ).toBe("project-management");
  });

  it("新建页面沿用列表权限，隐藏侧栏入口且激活对应列表", () => {
    const permitted = getRoutes(syntheticMenuTree);
    const groups = getGroupedMenus(syntheticMenuTree, permitted, (key) => key);
    for (const name of ["model-config", "rule-center"]) {
      const createRoute = permitted.find(
        (route) => route.name === name + "-create",
      );
      expect(createRoute?.path).toBe("/" + name + "/create");
      expect(createRoute?.meta).toMatchObject({
        layout: "main",
        menu: false,
        permissionKeys: [name],
      });
      expect(
        getActiveMenuPath(groups, createRoute! as MenuRoute).at(-1)
          ?.permissionKey,
      ).toBe(name);
    }
    const qualityRoutes = getRoutes([
      {
        id: 99,
        parentId: 0,
        menuName: "质检方案",
        permissionKey: "quality-plan",
        menuType: 2,
        children: [],
      },
    ]);
    expect(
      qualityRoutes.find((route) => route.name === "quality-plan-create")?.meta,
    ).toMatchObject({
      layout: "main",
      menu: false,
      permissionKeys: ["quality-plan"],
    });
    expect(getRoutes([])).toEqual([]);
  });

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
          { path: "/label-management", title: "标签模版" },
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

  it("本地补充的商户菜单保持唯一且可正确激活", () => {
    const merchantRoute: MenuRoute = {
      path: "/merchant-management",
      name: "merchant-management",
      component: () => Promise.resolve({}),
      meta: {
        menu: true,
        titleKey: "navigation.menus.merchantManagement",
      },
    };
    const effectiveMenuTree = getEffectiveMenuTree({
      id: 1,
      loginName: "admin",
      userName: "系统管理员",
      roleId: 1,
      roleCode: "R1",
      roleName: "系统管理员",
      workGroupId: null,
      workGroupName: null,
      jobDescription: null,
      menuTree: [],
    });
    const menus = getGroupedMenus(
      effectiveMenuTree,
      [merchantRoute],
      (key) => translations[key] ?? key,
    );

    expect(
      menus
        .flatMap((group) => group.children)
        .filter((menu) => menu.permissionKey === "merchant-management"),
    ).toHaveLength(1);
    expect(
      getActiveMenuPath(menus, merchantRoute).map((menu) => menu.permissionKey),
    ).toEqual(["system-management", "merchant-management"]);
  });
});
