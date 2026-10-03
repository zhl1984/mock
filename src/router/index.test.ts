import { describe, expect, it } from "vitest";
import { getRoutes } from "./index";

describe("project task route separation", () => {
  it("SALT 向量可视化使用全屏布局并沿用项目管理权限", () => {
    const allowed = getRoutes([
      { permissionKey: "project-management" },
    ] as never);
    const route = allowed.find(
      (item) => item.name === "project-salt-visualization",
    );
    expect(route?.path).toBe("/project-management/:id/salt-visualization");
    expect(route?.meta).toMatchObject({
      layout: "fullscreen",
      menu: false,
      requiresAuth: true,
    });
    expect(
      getRoutes([]).some((item) => item.name === "project-salt-visualization"),
    ).toBe(false);
  });
  it("项目管理和任务管理的项目任务路由使用独立页面组件", async () => {
    const routes = getRoutes([
      { permissionKey: "project-management" },
      { permissionKey: "task-management" },
    ] as never);
    const managerRoute = routes.find(
      (route) => route.name === "project-management-tasks",
    );
    const operatorRoute = routes.find(
      (route) => route.name === "project-tasks",
    );

    const [managerPage, operatorPage] = await Promise.all([
      (managerRoute?.component as () => Promise<unknown>)(),
      (operatorRoute?.component as () => Promise<unknown>)(),
    ]);

    expect(managerRoute?.path).toBe("/project-management/:id/tasks");
    expect(operatorRoute?.path).toBe("/task-management/:id/tasks");
    expect(managerPage?.default).not.toBe(operatorPage?.default);
  });
});
