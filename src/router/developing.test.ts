import { afterEach, describe, expect, it, vi } from "vitest";
import type { MenuTreeNode } from "@/api/auth";
import {
  clearUserRoutes,
  getRoutes,
  registerUserRoutes,
  router,
} from "@/router";
import { getGroupedMenus } from "@/layouts/main/menu";

// 使用真实菜单协议，防止只验证人工构造的菜单展示而漏掉权限路由注册。
const permissions: MenuTreeNode[] = [
  {
    id: 1,
    parentId: 0,
    menuName: "任务",
    menuType: 2,
    permissionKey: "annotation-task",
    children: [],
  },
];
// 从权限结果取得真实配置，避免导出业务路由表或增加仅供测试使用的生产接口。
const taskRoute = getRoutes(permissions)[0]!;
const originalDeveloping = taskRoute.meta?.developing;

/** 恢复共享路由配置与环境变量，避免开发放行污染生产权限用例。 */
afterEach(() => {
  taskRoute.meta!.developing = originalDeveloping;
  vi.unstubAllEnvs();
});

describe("开发环境在建路由与菜单", () => {
  it("数据集在建入口在开发环境可访问且不改变生产环境权限", () => {
    vi.stubEnv("DEV", true);
    const routes = getRoutes([]);
    const datasetRoute = routes.find((route) => route.name === "dataset");
    expect(datasetRoute?.path).toBe("/dataset");
    expect(routes.find((route) => route.name === "dataset-import")?.path).toBe(
      "/dataset/import",
    );
    const groups = getGroupedMenus([], routes, (key) => key);
    const developingGroup = groups[groups.length - 1];
    expect(
      developingGroup?.children.some((item) => item.path === "/dataset"),
    ).toBe(true);
    expect(
      developingGroup?.children.some((item) => item.path === "/dataset/import"),
    ).toBe(false);
    vi.stubEnv("DEV", false);
    expect(getRoutes([]).some((route) => route.name === "dataset")).toBe(false);
  });
  it("专家云业务布局在注册前初始化，且不污染普通用户及非业务路由", () => {
    // 防止布局仅写入导航快照，导致路由表与实际展示不一致。
    vi.stubEnv("DEV", false);
    const originalLayout = taskRoute.meta?.layout;
    const expertRoutes = getRoutes(permissions, "EXPERT_CLOUD");
    expect(expertRoutes[0]?.meta?.layout).toBe("external");
    expect(taskRoute.meta?.layout).toBe(originalLayout);
    expect(getRoutes(permissions)[0]?.meta?.layout).toBe(originalLayout);
    expect(router.resolve("/login").meta.layout).toBe("fullscreen");
    expect(router.resolve("/scenario-iframe/text/1/2").meta.layout).toBe(
      "fullscreen",
    );
  });

  it("切换用户来源时替换已注册布局，同一来源重复注册保持幂等", () => {
    // 相同权限的用户切换来源后，也必须重新匹配最新布局。
    vi.stubEnv("DEV", false);
    try {
      registerUserRoutes(getRoutes(permissions));
      expect(registerUserRoutes(getRoutes(permissions, "EXPERT_CLOUD"))).toBe(
        true,
      );
      expect(router.resolve(taskRoute.path).meta.layout).toBe("external");
      expect(registerUserRoutes(getRoutes(permissions, "EXPERT_CLOUD"))).toBe(
        false,
      );
      expect(registerUserRoutes(getRoutes(permissions))).toBe(true);
      expect(router.resolve(taskRoute.path).meta.layout).toBe(
        taskRoute.meta?.layout,
      );
    } finally {
      clearUserRoutes();
    }
  });

  it("开发环境注册没有菜单权限的在建路由，且保留已有权限路由", () => {
    // 空菜单代表已登录但尚未配置该页面权限，并不代表跳过登录。
    vi.stubEnv("DEV", true);
    taskRoute.meta!.developing = true;
    expect(getRoutes([]).map((route) => route.name)).toContain(
      "annotation-task",
    );
    // 重复授权不应产生两份动态路由，重复入口只发生在菜单层。
    expect(
      getRoutes(permissions).filter(
        (route) => route.name === "annotation-task",
      ),
    ).toHaveLength(1);
  });

  it("生产环境不因 developing 绕过菜单权限", () => {
    // 同一配置在生产环境必须重新受后端菜单权限约束。
    vi.stubEnv("DEV", false);
    taskRoute.meta!.developing = true;
    expect(getRoutes([])).toEqual([]);
    expect(getRoutes(permissions).map((route) => route.name)).toContain(
      "annotation-task",
    );
  });

  it("已有权限的开发页面保留原入口并追加独立入口，隐藏非菜单页面", () => {
    vi.stubEnv("DEV", true);
    taskRoute.meta!.developing = true;
    const hiddenRoute = {
      ...taskRoute,
      name: "hidden",
      path: "/hidden",
      meta: { ...taskRoute.meta!, menu: false },
    };
    // 详情等隐藏页面即使处于开发状态，也不能变成可点击菜单入口。
    const groups = getGroupedMenus(
      permissions,
      [taskRoute, hiddenRoute],
      (key) => key,
    );
    expect(groups).toHaveLength(2);
    expect(groups[0]?.path).toBe("/annotation-task");
    expect(groups[1]?.title).toBe("navigation.groups.developing");
    expect(groups[1]?.children.map((item) => item.path)).toEqual([
      "/annotation-task",
    ]);
    // 地址相同但 key 必须隔离，否则 Ant Design 菜单会出现重复标识。
    expect(groups[1]?.children[0]?.key).not.toBe(groups[0]?.key);
  });

  it("开发环境默认保留空目录，生产环境没有额外目录", () => {
    // 目录是开发环境默认能力，不依赖当下是否已经标记在建页面。
    vi.stubEnv("DEV", true);
    expect(getGroupedMenus([], [], (key) => key)).toHaveLength(1);
    vi.stubEnv("DEV", false);
    expect(getGroupedMenus([], [], (key) => key)).toEqual([]);
  });
});
