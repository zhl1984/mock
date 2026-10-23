import { createApp, defineComponent, h, nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import type { WorkbenchTask, WorkbenchTaskType } from "@/api/workbench";
import zhCN from "@/locales/messages/zh-CN";
import WorkbenchTodos from "./WorkbenchTodos.vue";

const mountedApps: Array<() => void> = [];

/** 生成一条进行中待办，只变化序号、名称和任务类型。 */
function createTask(
  index: number,
  taskType: WorkbenchTaskType = "ANNOTATION",
): WorkbenchTask {
  return {
    taskId: index,
    taskType,
    taskName: `待办 ${index}`,
    status: "IN_PROGRESS",
    assigneeId: 1,
    sampleTotal: 10,
    processedCount: 1,
    startAt: null,
    endAt: "2026-10-18T00:00:00.000",
    projectName: "客服文本项目",
  };
}

/** 分页组件会读取 matchMedia，jsdom 默认没有这个方法。 */
function installMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

/** 挂载待办列表，可指定任务类型与样本计数以验证跳转和进度边界。 */
function mountTodos(
  count: number,
  taskType: WorkbenchTaskType = "ANNOTATION",
  progress: Pick<WorkbenchTask, "processedCount" | "sampleTotal"> = {
    processedCount: 1,
    sampleTotal: 10,
  },
): { container: HTMLElement; router: Router } {
  installMatchMedia();
  const items = Array.from({ length: count }, (_, index) => ({
    ...createTask(index + 1, taskType),
    ...progress,
  }));
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      {
        path: "/annotation-task/:id",
        name: "annotation-task-detail",
        component: { template: "<div />" },
      },
      {
        path: "/quality-task/:id",
        name: "quality-task-detail",
        component: { template: "<div />" },
      },
    ],
  });
  const root = defineComponent({
    setup: () => () => h(WorkbenchTodos, { items }),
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

afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

// 防止未完成任务因四舍五入提前显示 100%，并覆盖空任务与完成边界。
describe("WorkbenchTodos progress", () => {
  it.each(["ANNOTATION", "QUALITY"] as const)(
    "floors progress for %s todos and handles zero and completion",
    (taskType) => {
      const cases = [
        { processedCount: 97, sampleTotal: 98, percent: 98 },
        { processedCount: 199, sampleTotal: 200, percent: 99 },
        { processedCount: 200, sampleTotal: 200, percent: 100 },
        { processedCount: 0, sampleTotal: 200, percent: 0 },
        { processedCount: 0, sampleTotal: 0, percent: 0 },
      ];

      for (const { processedCount, sampleTotal, percent } of cases) {
        const { container } = mountTodos(1, taskType, {
          processedCount,
          sampleTotal,
        });

        expect(container.textContent).toContain(
          `已完成 ${processedCount} / ${sampleTotal} · ${percent}%`,
        );
        expect(
          container
            .querySelector('[role="progressbar"] .ant-progress-bg')
            ?.getAttribute("style"),
        ).toContain(`width: ${percent}%`);
      }
    },
  );
});

describe("WorkbenchTodos pagination", () => {
  it("shows every row and hides the pager when there are 5 todos", () => {
    const text = mountTodos(5).container.textContent ?? "";

    expect(text).toContain("待办 5");
    expect(text).not.toContain("共 5 条");
  });

  it("opens the annotation detail for a labeling todo", async () => {
    const { container, router } = mountTodos(1);
    const action = [...container.querySelectorAll("button")].find((item) =>
      item.textContent?.includes("继续标注"),
    );

    action?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();
    await router.isReady();

    expect(router.currentRoute.value.name).toBe("annotation-task-detail");
    expect(router.currentRoute.value.params.id).toBe("1");
  });

  it("opens the quality detail for a review todo", async () => {
    const { container, router } = mountTodos(1, "QUALITY");
    const action = [...container.querySelectorAll("button")].find((item) =>
      item.textContent?.includes("继续审核"),
    );

    action?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();
    await router.isReady();

    expect(router.currentRoute.value.name).toBe("quality-task-detail");
    expect(router.currentRoute.value.params.id).toBe("1");
  });

  it("pages 6 todos by 5 and keeps the sixth row on the next page", async () => {
    const { container } = mountTodos(6);
    const pageTwo = [...container.querySelectorAll("a")].find(
      (item) => item.textContent === "2",
    );

    expect(container.textContent).toContain("第 1-5 条，共 6 条");
    expect(container.textContent).toContain("待办 5");
    expect(container.textContent).not.toContain("待办 6");

    pageTwo?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();

    expect(container.textContent).toContain("待办 6");
    expect(container.textContent).not.toContain("待办 5");
  });
});
