import { afterEach, describe, expect, it } from "vitest";

import type { MemberInfo } from "@/api/auth";
import {
  clearUserRoutes,
  getActiveMenuPath,
  getGroupedMenus,
  getRoutesForUser,
  registerUserRoutes,
  router,
} from "@/router";

const user: MemberInfo = {
  id: 1,
  loginName: "ADMIN",
  userName: "ADMIN",
  phone: "18012345678",
  email: "admin@example.com",
  roleId: 1,
  roleCode: "ADMIN",
  roleName: "管理员",
  workGroupId: null,
  workGroupName: null,
  jobDescription: null,
  menuTree: [
    "project-management",
    "annotation-task",
    "quality-task",
    "dataset-management",
    "development-config",
    "model-config",
    "label-management",
    "rule-center",
    "quality-plan",
    "scenario-config",
    "member-management",
  ].map((permissionKey, index) => ({
    id: index + 1,
    parentId: 0,
    menuName: permissionKey,
    menuType: 1,
    permissionKey,
    children: [],
  })),
};

const businessRouteNames = [
  "project-management",
  "annotation-task",
  "quality-task",
  "dataset-management",
  "development-config",
  "model-config",
  "label-management",
  "rule-center",
  "quality-plan",
  "scenario-config",
  "member-management",
  "project-detail",
  "annotation-task-detail",
  "quality-task-detail",
] as const;

afterEach(() => {
  businessRouteNames.forEach((name) => {
    if (router.hasRoute(name)) {
      router.removeRoute(name);
    }
  });
});

describe("getRoutesForUser", () => {
  it("returns no business routes when the user is absent", () => {
    expect(getRoutesForUser(null)).toEqual([]);
  });

  it("returns only routes granted by the user menu tree", () => {
    const routes = getRoutesForUser(user);

    expect(routes).toHaveLength(14);
    expect(routes.map((route) => route.name)).toEqual([
      "project-management",
      "annotation-task",
      "quality-task",
      "dataset-management",
      "development-config",
      "model-config",
      "label-management",
      "rule-center",
      "quality-plan",
      "scenario-config",
      "member-management",
      "project-detail",
      "annotation-task-detail",
      "quality-task-detail",
    ]);
  });

  it("does not return routes absent from the user menu tree", () => {
    const routes = getRoutesForUser({ ...user, menuTree: [] });

    expect(routes).toEqual([]);
  });

  it("reads permission keys from nested menu nodes", () => {
    const nestedUser: MemberInfo = {
      ...user,
      menuTree: [
        {
          id: 100,
          parentId: 0,
          menuName: "配置中心",
          menuType: 0,
          permissionKey: "configuration",
          children: [user.menuTree[4]],
        },
      ],
    };

    expect(getRoutesForUser(nestedUser).map((route) => route.name)).toEqual([
      "development-config",
    ]);
  });

  it("maps dataset management to its own page instead of the 404 placeholder", () => {
    const routes = getRoutesForUser(user);
    const datasetRoute = routes.find(
      (route) => route.name === "dataset-management",
    );
    const placeholderRoute = routes.find(
      (route) => route.name === "project-management",
    );

    expect(datasetRoute?.component).toBeDefined();
    expect(datasetRoute?.component).not.toBe(placeholderRoute?.component);
    expect(datasetRoute?.meta?.developing).toBeUndefined();
  });

  it("provides authenticated detail routes without exposing menu entries", () => {
    const routes = getRoutesForUser(user);
    const detailRoutes = routes.filter((route) =>
      [
        "project-detail",
        "annotation-task-detail",
        "quality-task-detail",
      ].includes(String(route.name)),
    );

    expect(
      detailRoutes.map(({ meta, name, path }) => ({
        layout: meta?.layout,
        menu: meta?.menu,
        name,
        path,
        requiresAuth: meta?.requiresAuth,
        titleKey: meta?.titleKey,
      })),
    ).toEqual([
      {
        layout: "main",
        menu: false,
        name: "project-detail",
        path: "/project-management/:id",
        requiresAuth: true,
        titleKey: "navigation.pages.projectDetail",
      },
      {
        layout: "main",
        menu: false,
        name: "annotation-task-detail",
        path: "/annotation-task/:id",
        requiresAuth: true,
        titleKey: "navigation.pages.annotationTaskDetail",
      },
      {
        layout: "main",
        menu: false,
        name: "quality-task-detail",
        path: "/quality-task/:id",
        requiresAuth: true,
        titleKey: "navigation.pages.qualityTaskDetail",
      },
    ]);
  });
});

describe("getGroupedMenus", () => {
  it("projects visible routes into three ordered translated groups", () => {
    const groups = getGroupedMenus(
      getRoutesForUser(user),
      (key) => `translated:${key}`,
    );

    expect(groups.map((group) => group.title)).toEqual([
      "translated:navigation.groups.production",
      "translated:navigation.groups.configuration",
      "translated:navigation.groups.members",
    ]);
    expect(
      groups.map((group) => group.children.map((item) => item.path)),
    ).toEqual([
      [
        "/project-management",
        "/annotation-task",
        "/quality-task",
        "/dataset-management",
      ],
      [
        "/development-config",
        "/model-config",
        "/label-management",
        "/rule-center",
        "/quality-plan",
        "/scenario-config",
      ],
      ["/member-management"],
    ]);
  });
});

describe("registerUserRoutes", () => {
  it("does not register routes when the permission filter returns no routes", () => {
    expect(registerUserRoutes([])).toBe(false);
    expect(router.hasRoute("project-management")).toBe(false);
  });

  it("registers all routes once for a current user", () => {
    const routes = getRoutesForUser(user);

    expect(registerUserRoutes(routes)).toBe(true);
    expect(businessRouteNames.every((name) => router.hasRoute(name))).toBe(
      true,
    );
    expect(registerUserRoutes(routes)).toBe(false);
  });

  it("registers permitted routes under the home layout", () => {
    registerUserRoutes(getRoutesForUser(user));

    const matchedRouteNames = router
      .resolve("/project-management")
      .matched.map((route) => route.name);

    expect(router.hasRoute("home")).toBe(true);
    expect(matchedRouteNames).toEqual(["home", "project-management"]);
  });

  it("removes routes that are not granted to the next user", () => {
    registerUserRoutes(getRoutesForUser(user));
    const limitedUser = { ...user, menuTree: [user.menuTree[4]] };

    registerUserRoutes(getRoutesForUser(limitedUser));

    expect(router.hasRoute("development-config")).toBe(true);
    expect(router.hasRoute("member-management")).toBe(false);
  });

  it("clears all dynamic business routes on logout", () => {
    registerUserRoutes(getRoutesForUser(user));

    clearUserRoutes();

    expect(businessRouteNames.every((name) => !router.hasRoute(name))).toBe(
      true,
    );
  });
});

describe("getActiveMenuPath", () => {
  const groups = getGroupedMenus(getRoutesForUser(user), (key) => key);

  it("selects an exact menu route", () => {
    expect(getActiveMenuPath("/dataset-management", groups)).toBe(
      "/dataset-management",
    );
  });

  it("selects the parent menu for a descendant path", () => {
    expect(getActiveMenuPath("/dataset-management/12", groups)).toBe(
      "/dataset-management",
    );
  });

  it("returns an empty key when no menu route matches", () => {
    expect(getActiveMenuPath("/unknown", groups)).toBe("");
  });
});
