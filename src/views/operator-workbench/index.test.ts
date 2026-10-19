import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import { WORKBENCH_QUALITY_REMINDERS } from "@/api/operator-workbench";
import * as workbenchData from "./mock-data";

const infoMessage = vi.hoisted(() => vi.fn());
const routerPush = vi.hoisted(() => vi.fn());
const routerHasRoute = vi.hoisted(() => vi.fn());

vi.mock("ant-design-vue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ant-design-vue")>();
  return {
    ...actual,
    message: {
      ...actual.message,
      info: infoMessage,
    },
  };
});

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: routerPush, hasRoute: routerHasRoute }),
}));

import OperatorWorkbench from "./index.vue";

const mountedApps: Array<() => void> = [];

beforeEach(() => {
  infoMessage.mockReset();
  routerPush.mockReset();
  routerHasRoute.mockReturnValue(true);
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
  vi.restoreAllMocks();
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

/** 点击 Ant Design 的真实标签页，以可见任务验证状态筛选。 */
async function selectTab(page: HTMLElement, name: string): Promise<void> {
  const tab = [...page.querySelectorAll<HTMLElement>("[role='tab']")].find(
    (item) => item.textContent?.trim() === name,
  );
  if (!tab) throw new Error(`Tab not found: ${name}`);
  tab.click();
  await nextTick();
}

describe("operator workbench", () => {
  it("默认展示个人统计、返修优先的全部任务及六个项目", () => {
    const page = mountPage();
    expect(page.querySelectorAll("[data-overview-metric]")).toHaveLength(6);
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(6);
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(5);
    expect(page.querySelector(".ow-task-pagination")?.textContent).toContain(
      "第 1-5 条，共 14 条",
    );
    expect(page.querySelector("[data-current-task]")?.textContent).toContain(
      "查看并返修",
    );
    expect(
      page.querySelector("[data-metric='annotation']")?.textContent,
    ).toContain("486");
  });

  it("工作概览按六项顺序展示，待办标题替换且保留任务标签", () => {
    const page = mountPage();
    const metrics = [...page.querySelectorAll("[data-overview-metric]")];
    expect(
      metrics.map((metric) => [
        metric.querySelector(".sm-label")?.textContent,
        metric.querySelector(".sm-value")?.textContent,
      ]),
    ).toEqual([
      ["可参与项目", "6"],
      ["可领取任务", "22"],
      ["可领取标注样本", "486"],
      ["可领取质检样本", "124"],
      ["今日已标注样本", "48"],
      ["今日已质检样本", "20"],
    ]);
    expect(
      page.querySelector("#current-tasks-title")?.textContent?.trim(),
    ).toBe("我的待办");
    expect(
      page.querySelector(".ow-task-tabs")?.getAttribute("aria-label"),
    ).toBe("我的待办");
    expect(
      [...page.querySelectorAll(".ow-task-tabs [role=tab]")].map((tab) =>
        tab.textContent?.trim(),
      ),
    ).toEqual(["全部", "待标注", "待质检", "待返修"]);
    expect(page.textContent).not.toContain("今日已完成样本");
    expect(page.textContent).not.toContain("我的任务");
  });

  it("顶部提供工作台标题和唯一刷新入口，项目区仅保留搜索", () => {
    const page = mountPage();
    expect(page.querySelector("h1")?.textContent?.trim()).toBe("工作台");
    expect(page.querySelectorAll("[data-refresh-workbench]")).toHaveLength(1);
    expect(button(page, "刷新")).toBeTruthy();
    const toolbar = page.querySelector(".ow-project-toolbar");
    expect(toolbar?.querySelector("[data-project-search]")).not.toBeNull();
    expect(toolbar?.textContent).not.toContain("刷新");
    expect(page.querySelector("[data-refresh-projects]")).toBeNull();
  });

  it("页面级刷新提供加载反馈、防重复点击并保留搜索与标签", async () => {
    vi.useFakeTimers();
    const page = mountPage();
    await selectTab(page, "待质检");
    await selectTab(page, "有质检任务 (2)");
    const search = page.querySelector<HTMLInputElement>(
      "[data-project-search]",
    );
    if (!search) throw new Error("Project search not found");
    search.value = "城市";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    const timeout = vi.spyOn(window, "setTimeout");
    const refresh = button(page, "刷新");
    refresh.click();
    refresh.click();
    await nextTick();
    expect(refresh.className).toContain("ant-btn-loading");
    expect(timeout.mock.calls.filter((call) => call[1] === 400)).toHaveLength(
      1,
    );
    await vi.advanceTimersByTimeAsync(400);
    await nextTick();
    expect(refresh.className).not.toContain("ant-btn-loading");
    expect(search.value).toBe("城市");
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(1);
    expect(page.querySelector("[data-project-card]")?.textContent).toContain(
      "城市点云项目",
    );
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(3);
    expect(
      page.querySelector("[data-current-task]")?.getAttribute("data-task-kind"),
    ).toBe("review");
    expect(infoMessage).not.toHaveBeenCalled();
  });

  it("离开工作台时清理尚未结束的刷新计时器", async () => {
    vi.useFakeTimers();
    const page = mountPage();
    const timeout = vi.spyOn(window, "setTimeout");
    const clearTimeout = vi.spyOn(window, "clearTimeout");
    button(page, "刷新").click();
    await nextTick();
    const refreshCall = timeout.mock.calls.findIndex((call) => call[1] === 400);
    expect(refreshCall).toBeGreaterThanOrEqual(0);
    const timer = timeout.mock.results[refreshCall]?.value;
    mountedApps.pop()?.();
    expect(clearTimeout).toHaveBeenCalledWith(timer);
  });

  it("项目卡片仅展示当前类型的任务数与样本数，顺序一致", () => {
    const page = mountPage();
    const cards = [...page.querySelectorAll("[data-project-card]")];
    const expected = [
      ["annotation", "可领取标注任务", "6", "可领取标注样本", "120"],
      ["review", "可领取质检任务", "3", "可领取质检样本", "60"],
      ["annotation", "可领取标注任务", "5", "可领取标注样本", "96"],
      ["review", "可领取质检任务", "2", "可领取质检样本", "28"],
      ["annotation", "可领取标注任务", "3", "可领取标注样本", "44"],
      ["annotation", "可领取标注任务", "3", "可领取标注样本", "46"],
    ];
    expect(cards).toHaveLength(expected.length);
    cards.forEach((card, index) => {
      expect([
        card.getAttribute("data-project-kind"),
        ...[
          ...card.querySelectorAll(
            ".ow-project-stats span, .ow-project-stats strong",
          ),
        ].map((item) => item.textContent?.trim()),
      ]).toEqual(expected[index]);
    });
  });

  it("可领取数量为零时显示零而不是另一种任务或暂未开放", () => {
    const projects = workbenchData.createWorkbenchProjects();
    vi.spyOn(workbenchData, "createWorkbenchProjects").mockReturnValueOnce([
      { ...projects[0]!, availableTaskCount: 0, availableSampleCount: 0 },
      { ...projects[1]!, availableTaskCount: 0, availableSampleCount: 0 },
    ]);
    const page = mountPage();
    const cards = [...page.querySelectorAll("[data-project-card]")];
    expect(cards).toHaveLength(2);
    expect(
      page.querySelector('[data-metric="availableTasks"] .sm-value')
        ?.textContent,
    ).toBe("0");
    cards.forEach((card) => {
      expect(
        [...card.querySelectorAll(".ow-project-stats strong")].map((item) =>
          item.textContent?.trim(),
        ),
      ).toEqual(["0", "0"]);
      expect(card.textContent).not.toContain("暂未开放");
    });
  });

  it("支持项目类型筛选和名称或项目ID搜索", async () => {
    const page = mountPage();

    await selectTab(page, "有标注任务 (4)");
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(4);
    expect(page.querySelector("[data-project-kind='review']")).toBeNull();

    await selectTab(page, "有质检任务 (2)");
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(2);
    expect(page.querySelector("[data-project-kind='annotation']")).toBeNull();

    const search = page.querySelector<HTMLInputElement>(
      "[data-project-search]",
    );
    if (!search) throw new Error("Project search not found");
    search.value = "PJ202609220002";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();

    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(1);
    expect(page.querySelector("[data-project-card]")?.textContent).toContain(
      "城市点云项目",
    );

    search.value = "视频";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(1);
    expect(page.querySelector("[data-project-card]")?.textContent).toContain(
      "视频分析项目",
    );

    await selectTab(page, "有标注任务 (4)");
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(0);
    expect(page.querySelector(".ow-project-empty")).not.toBeNull();
    expect(
      page.querySelector('[data-metric="availableTasks"] .sm-value')
        ?.textContent,
    ).toBe("22");
  });

  it("可参与项目展示无点击功能的进入项目按钮且不提供项目抽屉", () => {
    const page = mountPage();

    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(6);
    expect(button(page, "进入项目")).toBeTruthy();
    expect(page.querySelector("[data-project-drawer]")).toBeNull();
    expect(page.querySelector(".ant-drawer")).toBeNull();
  });

  it("未接通的工作区入口提示建设中", async () => {
    const page = mountPage();
    await selectTab(page, "待标注");

    button(page, "继续标注").click();

    expect(infoMessage).toHaveBeenCalledWith("工作区建设中");
  });

  it("任务标签独立筛选标注、质检及返修，保留原返修处理入口", async () => {
    const page = mountPage();
    await selectTab(page, "待标注");
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(3);
    expect(
      [...page.querySelectorAll<HTMLElement>("[data-current-task] h3")].map(
        (item) => item.textContent,
      ),
    ).toEqual([
      "客服文本标注任务 · 第 01 批",
      "城市点云标注任务 · 第 03 批",
      "医学影像标注任务 · 第 04 批",
    ]);
    expect(page.querySelector("[data-current-task]")?.textContent).toContain(
      "继续标注",
    );
    expect(page.querySelectorAll("[data-project-card]")).toHaveLength(6);
    await selectTab(page, "待质检");
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(3);
    expect(
      [...page.querySelectorAll<HTMLElement>("[data-current-task] h3")].map(
        (item) => item.textContent,
      ),
    ).toEqual([
      "卫星遥感质检任务 · 第 01 批",
      "视频分析质检任务 · 第 01 批",
      "城市点云质检任务 · 第 02 批",
    ]);
    expect(page.querySelector("[data-current-task]")?.textContent).toContain(
      "继续质检",
    );
    await selectTab(page, "待返修");
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(5);
    button(page, "查看并返修").click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "quality-task-detail",
      params: { id: "quality-task-1" },
    });
    await selectTab(page, "全部");
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(5);
  });

  it("全部待办分页无重复遗漏，末页保持原截止时间排序", async () => {
    const page = mountPage();
    const expected = [
      ...WORKBENCH_QUALITY_REMINDERS.map((task) => task.task),
      ...[...workbenchData.WORKBENCH_CURRENT_TASKS]
        .sort((left, right) => right.deadline.localeCompare(left.deadline))
        .map((task) => task.taskName),
    ];
    const shown: string[] = [];
    for (const [index, count] of [5, 5, 4].entries()) {
      if (index > 0) {
        page
          .querySelector<HTMLElement>(
            ".ow-task-pagination .ant-pagination-next",
          )
          ?.click();
        await nextTick();
      }
      const rows = [
        ...page.querySelectorAll<HTMLElement>("[data-current-task] h3"),
      ];
      expect(rows).toHaveLength(count);
      shown.push(...rows.map((row) => row.textContent ?? ""));
    }
    expect(shown).toEqual(expected);
    expect(page.querySelector(".ant-pagination-total-text")?.textContent).toBe(
      "第 11-14 条，共 14 条",
    );
    expect(
      page.querySelector(".ant-pagination-next")?.getAttribute("aria-disabled"),
    ).toBe("true");
    expect(page.querySelector(".ant-pagination-options")).toBeNull();
  });

  it("切换待办标签重置页码，小于等于五条时隐藏分页", async () => {
    const page = mountPage();
    page
      .querySelector<HTMLElement>(".ow-task-pagination .ant-pagination-item-3")
      ?.click();
    await nextTick();
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(4);
    await selectTab(page, "待返修");
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(5);
    expect(page.querySelector(".ant-pagination-total-text")?.textContent).toBe(
      "第 1-5 条，共 8 条",
    );
    page
      .querySelector<HTMLElement>(".ow-task-pagination .ant-pagination-next")
      ?.click();
    await nextTick();
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(3);
    button(page, "查看并返修").click();
    expect(routerPush).toHaveBeenCalledWith({
      name: "quality-task-detail",
      params: { id: "quality-task-6" },
    });
    await selectTab(page, "待质检");
    expect(page.querySelectorAll("[data-current-task]")).toHaveLength(3);
    expect(page.querySelector(".ow-task-pagination")).toBeNull();
    await selectTab(page, "全部");
    expect(page.querySelector(".ant-pagination-total-text")?.textContent).toBe(
      "第 1-5 条，共 14 条",
    );
  });

  it("恰好五条及空待办均不展示分页", async () => {
    const original = [...workbenchData.WORKBENCH_CURRENT_TASKS];
    try {
      const annotation = original.find((task) => task.kind === "annotation")!;
      workbenchData.WORKBENCH_CURRENT_TASKS.splice(
        0,
        original.length,
        ...Array.from({ length: 5 }, (_, index) => ({
          ...annotation,
          id: `test-${index}`,
        })),
      );
      const page = mountPage();
      await selectTab(page, "待标注");
      expect(page.querySelectorAll("[data-current-task]")).toHaveLength(5);
      expect(page.querySelector(".ow-task-pagination")).toBeNull();
      await selectTab(page, "待质检");
      expect(page.querySelectorAll("[data-current-task]")).toHaveLength(0);
      expect(page.querySelector(".ow-task-empty")).not.toBeNull();
      expect(page.querySelector(".ow-task-pagination")).toBeNull();
    } finally {
      workbenchData.WORKBENCH_CURRENT_TASKS.splice(
        0,
        workbenchData.WORKBENCH_CURRENT_TASKS.length,
        ...original,
      );
    }
  });

  it("公告仅作为轮播展示，不打开侧面抽屉", async () => {
    const page = mountPage();
    expect(page.querySelector('[aria-label="上一条公告"]')).toBeNull();
    expect(page.querySelector('[aria-label="下一条公告"]')).toBeNull();
    expect(page.textContent).toContain("全部公告");
    expect(page.querySelector(".ow-announcement-title")).not.toBeNull();
    page.querySelector<HTMLElement>(".ow-announcement-title")?.click();
    await nextTick();
    expect(document.body.querySelector(".ant-drawer")).toBeNull();
  });

  it("公告卡片滚轮按上下方向切换，并暂停自动轮播", async () => {
    vi.useFakeTimers();
    const page = mountPage();
    const announcementPanel = page.querySelector<HTMLElement>(
      ".ow-announcement-panel",
    );
    const carousel = page.querySelector<HTMLElement>(".ant-carousel");
    if (!announcementPanel || !carousel) {
      throw new Error("Announcement carousel not found");
    }

    expect(carousel.className).toContain("ant-carousel-vertical");
    expect(
      carousel.querySelector(".slick-current time")?.textContent?.trim(),
    ).toBe("2026-09-24");
    announcementPanel.dispatchEvent(
      new WheelEvent("wheel", { deltaY: 120, bubbles: true }),
    );
    await vi.advanceTimersByTimeAsync(800);
    await nextTick();
    expect(carousel.querySelector(".slick-current")?.textContent).toContain(
      "标注工具将于本周六",
    );
    expect(
      carousel.querySelector(".slick-current time")?.getAttribute("datetime"),
    ).toBe("2026-09-23");

    announcementPanel.dispatchEvent(
      new WheelEvent("wheel", { deltaY: -120, bubbles: true }),
    );
    await nextTick();
    expect(carousel.querySelector(".slick-current")?.textContent).toContain(
      "标注工具将于本周六",
    );

    vi.advanceTimersByTime(450);
    announcementPanel.dispatchEvent(
      new WheelEvent("wheel", { deltaY: -120, bubbles: true }),
    );
    await vi.advanceTimersByTimeAsync(800);
    await nextTick();
    expect(carousel.querySelector(".slick-current")?.textContent).toContain(
      "医学影像项目标注规范已更新",
    );
    expect(
      carousel.querySelector(".slick-current time")?.textContent?.trim(),
    ).toBe("2026-09-24");
    vi.useRealTimers();
  });

  it("旧质检详情路由停用时，返修提示建设中而不跳转失效入口", () => {
    routerHasRoute.mockReturnValue(false);
    const page = mountPage();
    button(page, "查看并返修").click();
    expect(routerPush).not.toHaveBeenCalled();
    expect(infoMessage).toHaveBeenCalledWith("工作区建设中");
  });
});
