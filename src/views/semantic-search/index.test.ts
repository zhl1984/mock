import {
  useMockFileStorage,
  readTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { createApp, h, nextTick } from "vue";
import { createPinia } from "pinia";
import { createRouter, createMemoryHistory, RouterView } from "vue-router";
import Antd, { Modal } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { useUserStore } from "@/stores/user";
import Page from "./index.vue";
import type { SearchState } from "@/api/semantic-search";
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
  Modal.destroyAll();
  vi.restoreAllMocks();
});
describe("场景检索页面交互", () => {
  it("检索、跨页选择、入池和重新检索形成闭环，旧选择不混入新结果", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/scene-search", component: Page }],
    });
    await router.push("/scene-search");
    const pinia = createPinia();
    const app = createApp({ render: () => h(RouterView) });
    app.use(pinia).use(router).use(Antd).use(i18n);
    useUserStore(pinia).setLocalDesignAdmin();
    const container = document.createElement("div");
    document.body.append(container);
    app.mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await vi.waitFor(() =>
      expect(
        container.querySelectorAll(
          ".ssp-field--datasets .ant-select-selection-item",
        ).length,
      ).toBeGreaterThan(0),
    );
    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="检索描述"]',
    )!;
    input.value = "夜间道路";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const search = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((b) => b.textContent?.replace(/\s/g, "") === "检索")!;
    search.click();
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".sig-card").length).toBeGreaterThan(0),
    );
    const selectAll = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ].find((b) => b.textContent?.includes("选择全部"))!;
    selectAll.click();
    await nextTick();
    const add = [
      ...container.querySelectorAll<HTMLButtonElement>(".ssp-selection button"),
    ].find((b) => b.textContent?.includes("加入候选库"))!;
    expect(add.disabled).toBe(false);
    add.click();
    await vi.waitFor(async () =>
      expect(
        ((await readTestMockRecord("semantic-search-design-v1")) as SearchState)
          .candidates.length,
      ).toBeGreaterThan(0),
    );
    input.value = "白天路口";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    search.click();
    await vi.waitFor(() =>
      expect(container.querySelector(".ssp-selection")?.textContent).toContain(
        "已选 0 张",
      ),
    );
    await vi.waitFor(async () =>
      expect(
        ((await readTestMockRecord("semantic-search-design-v1")) as SearchState)
          .histories.length,
      ).toBe(2),
    );
  });
});
