import { afterEach, describe, expect, it, vi } from "vitest";

// 只隔离鉴权网络边界，路由注册、重定向与参数解析均使用实际实现。
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({
    initialize: async () => undefined,
    user: { id: 1 },
    menus: [{ permissionKey: "project-management", children: [] }],
  }),
}));
import { router, clearUserRoutes, getRoutes } from "./index";

afterEach(async () => {
  await router.push("/404");
  clearUserRoutes();
});
describe("具身智能全屏路由", () => {
  it("VLA新标签直达时保持uitool地址、上下文和全屏鉴权布局", async () => {
    const path =
      "/uitool/vla-annotation?projectId=PJLOCAL9009&taskId=project-task-1&itemId=project-sample-1#timeline";
    await router.push(path);
    expect(router.currentRoute.value.fullPath).toBe(path);
    expect(
      router.currentRoute.value.matched.map((route) => route.name),
    ).toEqual(["vla-annotation-workbench"]);
    expect(router.currentRoute.value.meta).toMatchObject({
      layout: "fullscreen",
      requiresAuth: true,
      menu: false,
    });
  });
  it("VLA沿用项目或任务权限，无权限时不注册", () => {
    for (const permissionKey of ["project-management", "task-management"]) {
      expect(
        getRoutes([{ permissionKey, children: [] }] as never).some(
          (route) => route.name === "vla-annotation-workbench",
        ),
      ).toBe(true);
    }
    expect(
      getRoutes([]).some((route) => route.name === "vla-annotation-workbench"),
    ).toBe(false);
  });
  it("新标签页首次直达后仍保留任务样本参数和 URL hash", async () => {
    await router.push(
      "/uitool/embodied-annotation?projectId=PJLOCAL9008&taskId=project-task-3&itemId=project-sample-2&entry=project-management#timeline",
    );
    expect(router.currentRoute.value.query).toMatchObject({
      projectId: "PJLOCAL9008",
      taskId: "project-task-3",
      itemId: "project-sample-2",
      entry: "project-management",
    });
    expect(router.currentRoute.value.hash).toBe("#timeline");
    expect(router.currentRoute.value.meta).toMatchObject({
      layout: "fullscreen",
      requiresAuth: true,
      menu: false,
    });
    expect(
      router.currentRoute.value.matched.map((route) => route.name),
    ).toEqual(["embodied-annotation-workbench"]);
  });
  it("工作台继承任务入口权限，没有对应权限时不注册", () => {
    expect(
      getRoutes([
        { permissionKey: "task-management", children: [] },
      ] as never).some(
        (route) => route.name === "embodied-annotation-workbench",
      ),
    ).toBe(true);
    expect(
      getRoutes([]).some(
        (route) => route.name === "embodied-annotation-workbench",
      ),
    ).toBe(false);
  });
});
