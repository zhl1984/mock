import { describe, expect, it } from "vitest";
import type { MenuTreeNode } from "@/api/auth";
import { getRoutes } from "./index";

describe("project task route separation", () => {
  it("已有角色的退役权限无法匹配旧路由", () => {
    const oldMenus: MenuTreeNode[] = [
      "work-overview",
      "annotation-task",
      "quality-task",
    ].map((permissionKey, index) => ({
      id: index + 1,
      parentId: 0,
      menuName: permissionKey,
      menuType: 2,
      permissionKey,
      children: [],
    }));
    expect(getRoutes(oldMenus)).toEqual([]);
  });

  it("新增标签模板沿用列表权限，并与动态详情路由区分", () => {
    const routes = getRoutes([{ permissionKey: "label-management" }] as never);
    const route = routes.find(
      (item) => item.name === "label-management-create",
    );
    expect(route?.path).toBe("/label-management/create");
    expect(route?.meta).toMatchObject({
      layout: "main",
      menu: false,
      requiresAuth: true,
      titleKey: "labelManagement.templateCreate.title",
    });
    expect(getRoutes([]).some((item) => item.name === route?.name)).toBe(false);
  });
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
