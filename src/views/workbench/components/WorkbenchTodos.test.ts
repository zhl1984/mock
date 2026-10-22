import { createApp, defineComponent, h, nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import { createI18n } from "vue-i18n";

import type { WorkbenchTask } from "@/api/workbench";
import zhCN from "@/locales/messages/zh-CN";
import WorkbenchTodos from "./WorkbenchTodos.vue";

const mountedApps: Array<() => void> = [];

/** 生成一条进行中待办，只变化序号和名称，方便断言当前页。 */
function createTask(index: number): WorkbenchTask {
  return {
    taskId: index,
    taskType: "ANNOTATION",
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

/** 挂载待办列表，使用真实分页组件确认超过 5 条才出现翻页。 */
function mountTodos(count: number) {
  installMatchMedia();
  const items = Array.from({ length: count }, (_, index) =>
    createTask(index + 1),
  );
  const root = defineComponent({
    setup: () => () => h(WorkbenchTodos, { items }),
  });
  const container = document.createElement("div");
  const app = createApp(root);
  app.use(
    createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN } }),
  );
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

afterEach(() => mountedApps.splice(0).forEach((unmount) => unmount()));

describe("WorkbenchTodos pagination", () => {
  it("shows every row and hides the pager when there are 5 todos", () => {
    const text = mountTodos(5).textContent ?? "";

    expect(text).toContain("待办 5");
    expect(text).not.toContain("共 5 条");
  });

  it("pages 6 todos by 5 and keeps the sixth row on the next page", async () => {
    const container = mountTodos(6);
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
