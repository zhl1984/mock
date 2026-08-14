import { afterEach, describe, expect, it } from "vitest";

import type { MemberInfo } from "@/api/auth";
import {
  getActiveMenuPath,
  getDynamicRouteNavigationTarget,
  getFirstMenuPath,
  getGroupedMenus,
  getRoutesForUser,
  registerUserRoutes,
  router,
} from "@/router";

const user: MemberInfo = {
  userId: 1,
  loginName: "ADMIN",
  userName: "ADMIN",
  phone: "18012345678",
  email: "admin@example.com",
  roleId: 1,
  roleCode: "ADMIN",
  roleName: "管理员",
  status: 1,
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

  it("returns every documented business route for a current user", () => {
    const routes = getRoutesForUser(user);

    expect(routes).toHaveLength(14);
    expect(routes.map((route) => route.name)).toEqual([
      "project-management",
      "project-detail",
      "annotation-task",
      "annotation-task-detail",
      "quality-task",
      "quality-task-detail",
      "dataset-management",
      "development-config",
      "model-config",
      "label-management",
      "rule-center",
      "quality-plan",
      "scenario-config",
      "member-management",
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

describe("getFirstMenuPath", () => {
  it("returns the first visible menu in group and item order", () => {
    expect(
      getFirstMenuPath([
        {
          path: "/later-group",
          meta: {
            layout: "main",
            menu: true,
            groupOrder: 20,
            order: 10,
          },
        },
        {
          path: "/detail/1",
          meta: { layout: "main", menu: false },
        },
        {
          path: "/first-menu",
          meta: {
            layout: "main",
            menu: true,
            groupOrder: 10,
            order: 20,
          },
        },
      ]),
    ).toBe("/first-menu");
  });

  it("returns an empty path when no visible menu is available", () => {
    expect(
      getFirstMenuPath([
        {
          path: "/detail/1",
          meta: { layout: "main", menu: false },
        },
      ]),
    ).toBe("");
  });
});

describe("registerUserRoutes", () => {
  it("does not register business routes without a current user", () => {
    expect(registerUserRoutes(null)).toBe(false);
    expect(router.hasRoute("project-management")).toBe(false);
  });

  it("registers all routes once for a current user", () => {
    expect(registerUserRoutes(user)).toBe(true);
    expect(businessRouteNames.every((name) => router.hasRoute(name))).toBe(
      true,
    );
    expect(registerUserRoutes(user)).toBe(false);
  });
});

describe("dynamic route navigation", () => {
  it("re-resolves the original path after registering user routes", () => {
    expect(
      getDynamicRouteNavigationTarget(
        {
          fullPath: "/dataset-management",
          name: "not-found-catch-all",
        },
        true,
      ),
    ).toEqual({ path: "/dataset-management", replace: true });
  });

  it("redirects a remaining catch-all match to the not-found page", () => {
    expect(
      getDynamicRouteNavigationTarget(
        { fullPath: "/missing-page", name: "not-found-catch-all" },
        false,
      ),
    ).toEqual({
      path: "/404",
      query: { from: "/missing-page" },
      replace: true,
    });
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
