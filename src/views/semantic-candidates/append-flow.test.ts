import { createApp, h, nextTick } from "vue";
import { createPinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import Antd from "ant-design-vue";
import { afterEach, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import {
  useMockFileStorage,
  writeTestMockRecord,
  readTestMockRecord,
} from "@/test/mock-file-storage";
import { initialSearchState } from "@/api/semantic-search/seed";
import type { SearchState } from "@/api/semantic-search";
const dataset = vi.hoisted(() => ({
  refresh: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/stores/dataset", () => ({ useDatasetStore: () => dataset }));
import Page from "./index.vue";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
useMockFileStorage();
let dispose = () => {};
afterEach(() => {
  dispose();
  vi.clearAllMocks();
});

it("imports selected candidates into an existing dataset then refreshes and removes them from the pool", async () => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: () => ({ matches: false, addListener() {}, removeListener() {} }),
  });
  const state = structuredClone(initialSearchState);
  state.candidates = ["img-001", "img-030"].map((sampleId) => ({
    sampleId,
    addedAt: "now",
    contexts: [],
    generatedIds: [],
  }));
  await writeTestMockRecord("semantic-search-design-v1", state);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/semantic-candidates", component: Page }],
  });
  await router.push("/semantic-candidates");
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({ render: () => h(Page) });
  app.provide(MAIN_LAYOUT_BREADCRUMB, () => undefined);
  app.use(createPinia()).use(router).use(i18n).use(Antd).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await vi.waitFor(() =>
    expect(container.querySelectorAll(".sig-card")).toHaveLength(2),
  );
  const open = container.querySelector<HTMLButtonElement>(
    'button[aria-label="导入已有数据集"]',
  )!;
  expect(open.disabled).toBe(true);
  container
    .querySelector<HTMLButtonElement>('button[aria-label="全选"]')!
    .click();
  await nextTick();
  await vi.waitFor(() =>
    expect(
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="导入已有数据集"]',
      )!.disabled,
    ).toBe(false),
  );
  container
    .querySelector<HTMLButtonElement>('button[aria-label="导入已有数据集"]')!
    .click();
  await vi.waitFor(() =>
    expect(document.body.textContent).toContain("待建向量样例集"),
  );
  await vi.waitFor(() =>
    expect(
      document.querySelector('tr[data-row-key="910003"] input[type="radio"]'),
    ).not.toBeNull(),
  );
  document
    .querySelector<HTMLInputElement>(
      'tr[data-row-key="910003"] input[type="radio"]',
    )!
    .click();
  await nextTick();
  document
    .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-primary")!
    .click();
  await vi.waitFor(() =>
    expect(container.querySelectorAll(".sig-card")).toHaveLength(0),
  );
  const after = await readTestMockRecord<SearchState>(
    "semantic-search-design-v1",
  );
  expect(after.candidates).toEqual([]);
  expect(after.datasets[2]?.sampleIds).toContain("img-030");
  expect(
    after.datasets[2]?.sampleIds.filter((id) => id === "img-001"),
  ).toHaveLength(1);
  expect(dataset.refresh).toHaveBeenCalledTimes(1);
  expect(open.disabled).toBe(true);
});
