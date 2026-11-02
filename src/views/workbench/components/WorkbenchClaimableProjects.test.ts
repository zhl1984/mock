import { message } from "ant-design-vue";
import { createApp, defineComponent, h, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter } from "vue-router";

import type { WorkbenchProject } from "@/api/workbench";
import zhCN from "@/locales/messages/zh-CN";
import WorkbenchClaimableProjects from "./WorkbenchClaimableProjects.vue";

const mountedApps: Array<() => void> = [];

/** 生成一个进行中项目，路径参数只依赖 projectCode。 */
function createProject(): WorkbenchProject {
  return {
    projectCode: "PRJ-1001",
    projectName: "客服文本项目",
    projectDesc: null,
    projectTypeCategory: null,
    projectStatus: "RUNNING",
    taskType: "ANNOTATION",
    deadline: null,
    taskCount: 2,
    sampleCount: 10,
    progressPercent: 20,
  };
}

/** 挂载可领取项目。未注册任务管理路由时用于验证权限提示。 */
function mountProjects(includeTaskRoute = true) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      ...(includeTaskRoute
        ? [
            {
              path: "/task-management/:id",
              name: "task-management-project-task",
              component: { template: "<div />" },
            },
          ]
        : []),
    ],
  });
  const root = defineComponent({
    setup: () => () =>
      h(WorkbenchClaimableProjects, { items: [createProject()] }),
  });
  const container = document.createElement("div");
  const app = createApp(root);
  app.use(router);
  app.use(
    createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN } }),
  );
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return { container, router };
}

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  vi.restoreAllMocks();
});

describe("WorkbenchClaimableProjects navigation", () => {
  it("opens the project task page with the card project code", async () => {
    const { container, router } = mountProjects();
    const action = [...container.querySelectorAll("button")].find((item) =>
      item.textContent?.includes("进入项目"),
    );

    action?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();
    await router.isReady();

    expect(router.currentRoute.value.name).toBe("task-management-project-task");
    expect(router.currentRoute.value.params.id).toBe("PRJ-1001");
  });

  it("warns when task management is unavailable", async () => {
    const warning = vi
      .spyOn(message, "warning")
      .mockImplementation(() => undefined as never);
    const { container, router } = mountProjects(false);
    const action = [...container.querySelectorAll("button")].find((item) =>
      item.textContent?.includes("进入项目"),
    );

    action?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();

    expect(warning).toHaveBeenCalledWith({
      key: "workbench-task-management-denied",
      content: "当前角色未开启任务管理菜单权限，请联系管理员开启",
    });
    expect(router.currentRoute.value.name).not.toBe(
      "task-management-project-task",
    );
  });
});
