import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
const mocks = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/stores/dataset", () => ({
  useDatasetStore: () => ({
    status: "initialized",
    importDesignRecords: [],
    datasets: [
      {
        id: 101,
        name: "图像数据集",
        dataType: "IMAGE",
        status: "SUCCESS",
        itemCount: 20,
        projectReferenceCount: 0,
        description: null,
        isDeleted: false,
        createdAt: null,
        updatedAt: null,
      },
    ],
  }),
}));
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => ({
    datasets: [],
    scenes: [],
    refresh: mocks.refresh,
  }),
}));
import Page from "./index.vue";
let dispose = () => {};
beforeEach(() => {
  mocks.refresh.mockResolvedValue(undefined);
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
  vi.clearAllMocks();
});
describe("数据集列表操作", () => {
  it("移除检索设置入口后保留查看及删除，查看仍进入详情", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(Page);
    app.use(Antd).use(i18n).mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ];
    expect(buttons.some((button) => button.textContent === "检索设置")).toBe(
      false,
    );
    const view = buttons.find(
      (button) => button.textContent?.trim() === "查看",
    )!;
    expect(view).toBeDefined();
    expect(
      buttons.some((button) => button.textContent?.trim() === "删除"),
    ).toBe(true);
    view.click();
    expect(mocks.push).toHaveBeenCalledWith({
      name: "dataset-detail",
      params: { id: 101 },
    });
  });
});
