import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { createApp, h } from "vue";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import {
  MAIN_LAYOUT_BREADCRUMB,
  type MainLayoutBreadcrumbCallback,
} from "@/constants/inject";
import { initialSearchState } from "@/api/semantic-search/seed";
import { TABLE_PAGE_SIZE } from "@/constants/table";
import Page from "./index.vue";
let dispose = () => {};
beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => {
  dispose();
  vi.restoreAllMocks();
});
describe("候选库二级页面", () => {
  it("面包屑以场景检索开始，分页沿用平台默认页大小和总数文案", async () => {
    const state = structuredClone(initialSearchState);
    state.candidates = Array.from({ length: 24 }, (_, i) => ({
      sampleId: `img-${String(i + 1).padStart(3, "0")}`,
      addedAt: new Date().toISOString(),
      contexts: [],
      generatedIds: [],
    }));
    await writeTestMockRecord("semantic-search-design-v1", state);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/semantic-candidates", component: Page }],
    });
    await router.push("/semantic-candidates");
    let breadcrumb: MainLayoutBreadcrumbCallback | undefined;
    const app = createApp({ render: () => h(RouterView) });
    app.provide(MAIN_LAYOUT_BREADCRUMB, (callback) => {
      breadcrumb = callback;
    });
    app.use(createPinia()).use(router).use(Antd).use(i18n);
    const container = document.createElement("div");
    document.body.append(container);
    app.mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".sig-card")).toHaveLength(
        TABLE_PAGE_SIZE,
      ),
    );
    const actual = breadcrumb!(
      [{ path: "/semantic-candidates", title: "候选库" }],
      router.currentRoute.value,
    );
    expect(actual.map((item) => item.title)).toEqual(["场景检索", "候选库"]);
    expect(container.textContent).not.toContain("当前商户共享");
    expect(container.textContent).not.toContain("交互演示：");
    expect(
      container.querySelector(".ant-pagination-total-text")?.textContent,
    ).toMatch(/24/);
    expect(
      container.querySelector(".ant-pagination-options-size-changer"),
    ).not.toBeNull();
    container
      .querySelector<HTMLElement>(".ant-pagination-next button")!
      .click();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".sig-card")).toHaveLength(4),
    );
  });
});
