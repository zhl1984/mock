import { message } from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { pushWorkbenchTaskRoute } from "./pushTaskRoute";

const TASK_MANAGEMENT_DENIED =
  "当前角色未开启任务管理菜单权限，请联系管理员开启";

afterEach(() => {
  vi.restoreAllMocks();
});

/** 只挂首页，用来复现任务管理路由未注册。 */
function createRouterWithoutTaskRoutes(): Router {
  return createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/", component: { template: "<div />" } }],
  });
}

describe("pushWorkbenchTaskRoute", () => {
  it("warns and stays when the task detail route is not registered", () => {
    const warning = vi
      .spyOn(message, "warning")
      .mockImplementation(() => undefined as never);
    const router = createRouterWithoutTaskRoutes();

    pushWorkbenchTaskRoute(router, {
      name: "task-management-task-detail",
      params: { id: "PJ202610180001", taskId: "1" },
    });

    expect(warning).toHaveBeenCalledWith({
      key: "workbench-task-management-denied",
      content: TASK_MANAGEMENT_DENIED,
    });
    expect(router.currentRoute.value.name).not.toBe(
      "task-management-task-detail",
    );
  });

  it("warns and stays when the project task route is not registered", () => {
    const warning = vi
      .spyOn(message, "warning")
      .mockImplementation(() => undefined as never);
    const router = createRouterWithoutTaskRoutes();

    pushWorkbenchTaskRoute(router, {
      name: "task-management-project-task",
      params: { id: "PRJ-1001" },
    });

    expect(warning).toHaveBeenCalledWith({
      key: "workbench-task-management-denied",
      content: TASK_MANAGEMENT_DENIED,
    });
    expect(router.currentRoute.value.name).not.toBe(
      "task-management-project-task",
    );
  });

  it("navigates when the named route is registered", async () => {
    const warning = vi
      .spyOn(message, "warning")
      .mockImplementation(() => undefined as never);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", component: { template: "<div />" } },
        {
          path: "/task-management/:id/task/:taskId",
          name: "task-management-task-detail",
          component: { template: "<div />" },
        },
      ],
    });

    pushWorkbenchTaskRoute(router, {
      name: "task-management-task-detail",
      params: { id: "PJ202610180001", taskId: "1" },
    });
    await router.isReady();

    expect(warning).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("task-management-task-detail");
  });

  it("recognizes a plain No match error for the requested route", () => {
    const warning = vi
      .spyOn(message, "warning")
      .mockImplementation(() => undefined as never);
    const router = {
      push: () => {
        throw new Error(
          'No match for\n {"name":"task-management-task-detail","params":{"id":"P"}}',
        );
      },
    } as unknown as Router;

    pushWorkbenchTaskRoute(router, {
      name: "task-management-task-detail",
      params: { id: "P", taskId: "1" },
    });

    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("rethrows a No match error for a different route name", () => {
    const warning = vi
      .spyOn(message, "warning")
      .mockImplementation(() => undefined as never);
    const router = {
      push: () => {
        throw new Error(
          'No match for\n {"name":"project-management","params":{}}',
        );
      },
    } as unknown as Router;

    expect(() =>
      pushWorkbenchTaskRoute(router, {
        name: "task-management-task-detail",
        params: { id: "P", taskId: "1" },
      }),
    ).toThrow("No match for");
    expect(warning).not.toHaveBeenCalled();
  });

  it("rethrows navigation errors that are not a missing task route", () => {
    const warning = vi
      .spyOn(message, "warning")
      .mockImplementation(() => undefined as never);
    const router = {
      push: () => {
        throw new Error("network down");
      },
    } as unknown as Router;

    expect(() =>
      pushWorkbenchTaskRoute(router, {
        name: "task-management-task-detail",
        params: { id: "P", taskId: "1" },
      }),
    ).toThrow("network down");
    expect(warning).not.toHaveBeenCalled();
  });
});
