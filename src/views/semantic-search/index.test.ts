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
// 推荐仅在测试中显式模拟接口，运行页面没有固定词回退。
vi.mock("@/api/semantic-search", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/semantic-search")>()),
  getRecommendations: vi.fn().mockResolvedValue({
    phrases: ["夜间道路"],
    cached: false,
  }),
}));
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
    container
      .querySelector<HTMLButtonElement>('button[aria-label="检索选项"]')!
      .click();
    await vi.waitFor(() =>
      expect(document.body.querySelector(".ssp-options")).not.toBeNull(),
    );
    const options = document.body.querySelector(".ssp-options")!;
    expect(options.textContent).toContain("重排召回数量");
    expect(options.textContent).toContain("重排相关度");
    expect(options.textContent).toContain("相似度去重");
    const suppress =
      options.querySelector<HTMLButtonElement>('[role="switch"]')!;
    suppress.click();
    await nextTick();
    expect(suppress.getAttribute("aria-checked")).toBe("true");
    suppress.click();
    await nextTick();
    const input = container.querySelector<HTMLInputElement>(
      'input[aria-label="检索描述"]',
    )!;
    await vi.waitFor(() =>
      expect(container.querySelector(".ssp-examples")?.textContent).toContain(
        "夜间道路",
      ),
    );
    [...container.querySelectorAll<HTMLButtonElement>(".ssp-examples button")]
      .find((button) => button.textContent?.trim() === "夜间道路")!
      .click();
    await nextTick();
    expect(input.value).toBe("夜间道路");
    expect(
      container.querySelector('button[aria-label="换一批"]'),
    ).not.toBeNull();
    const search = container.querySelector<HTMLButtonElement>(
      'button[aria-label="检索"]',
    )!;
    await vi.waitFor(() =>
      expect(container.querySelectorAll(".sig-card").length).toBeGreaterThan(0),
    );
    const stored = (await readTestMockRecord(
      "semantic-search-design-v1",
    )) as SearchState;
    const allCount = stored.histories[0]!.hits.length;
    const selectPage = container.querySelector<HTMLButtonElement>(
      'button[aria-label="选择当前页"]',
    )!;
    const selectAll = container.querySelector<HTMLButtonElement>(
      'button[aria-label="全选"]',
    )!;
    selectPage.click();
    await nextTick();
    expect(selectPage.getAttribute("aria-pressed")).toBe("true");
    selectPage.click();
    await nextTick();
    expect(container.querySelector(".ssp-selection")?.textContent).toContain(
      "已选 0 张",
    );
    selectAll.click();
    await nextTick();
    expect(container.querySelector(".ssp-selection")?.textContent).toContain(
      `已选 ${allCount} 张`,
    );
    container
      .querySelector<HTMLButtonElement>('button[aria-label="取消选择"]')!
      .click();
    await nextTick();
    expect(container.querySelector(".ssp-selection")?.textContent).toContain(
      "已选 0 张",
    );
    selectAll.click();
    await nextTick();
    const score = container.querySelector(".sig-score")?.textContent?.trim();
    expect(score).toMatch(/^\d+%$/);
    const add = container.querySelector<HTMLButtonElement>(
      'button[aria-label="加入候选库"]',
    )!;
    expect(add.disabled).toBe(false);
    add.click();
    await vi.waitFor(async () =>
      expect(
        ((await readTestMockRecord("semantic-search-design-v1")) as SearchState)
          .candidates.length,
      ).toBeGreaterThan(0),
    );
    await vi.waitFor(() =>
      expect(container.querySelector(".sig-name--candidate")).not.toBeNull(),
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
