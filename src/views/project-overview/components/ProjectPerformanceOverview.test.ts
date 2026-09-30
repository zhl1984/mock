import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import ProjectPerformanceOverview from "./ProjectPerformanceOverview.vue";

const mountedApps: Array<() => void> = [];

beforeEach(() => {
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
  document.body.innerHTML = "";
});

/** 挂载绩效概览，验证真实表格与字段管理协作行为。 */
function mountOverview(): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(ProjectPerformanceOverview);
  app.use(i18n).use(Antd).mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

describe("ProjectPerformanceOverview", () => {
  it("补齐标注质检结果字段并在切换后展示完整质检列", async () => {
    const page = mountOverview();
    await nextTick();
    await nextTick();

    expect(page.textContent).toContain("被质检样本数");
    expect(page.textContent).toContain("质检通过样本数");
    expect(page.textContent).toContain("样本通过率");
    expect(page.textContent).toContain("结果准确率");

    const qualityTab = [
      ...page.querySelectorAll<HTMLElement>(".ant-tabs-tab"),
    ].find((tab) => tab.textContent?.trim() === "质检");
    if (!qualityTab) throw new Error("Quality tab not found");
    qualityTab.click();
    await nextTick();

    expect(page.textContent).toContain("质检题目数");
    expect(page.textContent).toContain("通过题目数");
    expect(page.textContent).toContain("复审效率");
    expect(page.textContent).not.toContain("标注样本数");
    expect(page.textContent).not.toContain("题目通过率");
    expect(page.textContent).not.toContain("结果准确率");
  });
});
