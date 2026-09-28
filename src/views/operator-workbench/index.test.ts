import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";

const infoMessage = vi.hoisted(() => vi.fn());
const successMessage = vi.hoisted(() => vi.fn());

vi.mock("ant-design-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ant-design-vue")>();
  return {
    ...actual,
    message: {
      ...actual.message,
      info: infoMessage,
      success: successMessage,
    },
  };
});

import OperatorWorkbench from "./index.vue";

const mountedApps: Array<() => void> = [];

beforeEach(() => {
  infoMessage.mockReset();
  successMessage.mockReset();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  vi.useRealTimers();
  document.body.innerHTML = "";
});

function mountPage(): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(OperatorWorkbench);
  app.use(i18n).use(Antd);
  app.mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

function button(container: HTMLElement, name: string): HTMLButtonElement {
  const target = [
    ...container.querySelectorAll<HTMLButtonElement>("button"),
  ].find(
    (item) => item.textContent?.replace(/\s/g, "") === name.replace(/\s/g, ""),
  );
  if (!target) throw new Error(`Button not found: ${name}`);
  return target;
}

describe("operator workbench", () => {
  it("以左右两列展示工作概览、进行中任务、公告栏和任务提醒", () => {
    const page = mountPage();
    expect(page.querySelector("[data-workbench-hero]")).toBeNull();
    expect(page.textContent).not.toContain("早上好，林玥");
    expect(page.textContent).not.toContain("OPERATOR WORKBENCH");
    expect(
      page.querySelector(".ow-dashboard-grid")?.previousElementSibling,
    ).toBe(null);
    expect(page.textContent).toContain("我的工作概览");
    expect(page.textContent).toContain("我正在处理");
    expect(page.textContent).toContain("公告栏");
    expect(page.textContent).toContain("任务提醒");
    expect(page.textContent).not.toContain("今日进度");
    expect(page.textContent).not.toContain("查看统计详情");
    expect(page.textContent).not.toContain("刚刚更新");
    expect(page.querySelectorAll("[data-overview-metric]")).toHaveLength(4);
    expect(page.querySelectorAll("[data-announcement]")).toHaveLength(3);
    expect(
      page
        .querySelector("[data-workbench-column='main']")
        ?.textContent?.indexOf("我的工作概览"),
    ).toBeLessThan(
      page
        .querySelector("[data-workbench-column='main']")
        ?.textContent?.indexOf("我正在处理") ?? -1,
    );
    expect(
      page
        .querySelector("[data-workbench-column='side']")
        ?.textContent?.indexOf("公告栏"),
    ).toBeLessThan(
      page
        .querySelector("[data-workbench-column='side']")
        ?.textContent?.indexOf("任务提醒") ?? -1,
    );
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(4);
    expect(
      page.querySelector("[data-metric='annotation']")?.textContent,
    ).toContain("486");
  });

  it("搜索框后提供刷新按钮并在刷新完成后反馈成功", async () => {
    vi.useFakeTimers();
    const page = mountPage();
    const toolbar = page.querySelector(".ow-project-toolbar");
    const search = toolbar?.querySelector("[data-project-search]");
    const refresh = toolbar?.querySelector<HTMLButtonElement>(
      "[data-refresh-projects]",
    );
    const projectTools = toolbar?.querySelector(".ow-project-tools");

    expect(search).not.toBeNull();
    expect(refresh).not.toBeNull();
    expect(projectTools?.firstElementChild?.contains(search ?? null)).toBe(
      true,
    );
    expect(projectTools?.lastElementChild).toBe(refresh);
    expect(refresh?.textContent).toContain("刷新");

    refresh?.click();
    await nextTick();
    expect(refresh?.className).toContain("ant-btn-loading");

    await vi.advanceTimersByTimeAsync(400);
    await nextTick();
    expect(successMessage).toHaveBeenCalledWith("刷新成功");
    expect(refresh?.className).not.toContain("ant-btn-loading");
    vi.useRealTimers();
  });

  it("支持项目类型筛选和名称或项目ID搜索", async () => {
    const page = mountPage();

    button(page, "有标注任务 (3)").click();
    await nextTick();
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(3);

    const search = page.querySelector<HTMLInputElement>(
      "[data-project-search]",
    );
    if (!search) throw new Error("Project search not found");
    search.value = "PJ202609220002";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(1);
    expect(page.textContent).toContain("城市点云项目");
  });

  it("进入项目后可领取20个标注样本并同步概览数据", async () => {
    const page = mountPage();

    page
      .querySelector<HTMLButtonElement>("[data-enter-project='PJ202609220001']")
      ?.click();
    await nextTick();

    expect(page.querySelector(".ow-drawer-title")?.textContent).toContain(
      "医学影像项目",
    );
    expect(page.querySelector("[data-drawer-annotation]")?.textContent).toBe(
      "120",
    );

    button(page, "领取标注").click();
    await nextTick();

    expect(
      page.querySelector("[data-metric='annotation']")?.textContent,
    ).toContain("466");
    expect(page.querySelector("[data-drawer-annotation]")?.textContent).toBe(
      "100",
    );
    expect(button(page, "已领取").disabled).toBe(true);
    expect(successMessage).toHaveBeenCalledWith("已领取 20 个标注样本");
  });

  it("未接通的工作区入口提示建设中", () => {
    const page = mountPage();

    button(page, "继续标注").click();

    expect(infoMessage).toHaveBeenCalledWith("工作区建设中");
  });
});
