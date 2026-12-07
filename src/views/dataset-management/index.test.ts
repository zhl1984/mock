import { createApp, nextTick } from "vue";
import Antd, { Modal } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
  copy: vi.fn(),
  catalog: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/stores/user", () => ({
  useUserStore: () => ({
    user: { userName: "测试创建人", loginName: "tester" },
  }),
}));
vi.mock("@/api/dataset-catalog", async (original) => ({
  ...(await original<typeof import("@/api/dataset-catalog")>()),
  copyDatasetReference: mocks.copy,
  deleteLocalDataset: mocks.remove,
}));
vi.mock("vue-router", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/stores/dataset", () => ({
  useDatasetStore: () => ({
    status: "initialized",
    initialize: async () => undefined,
    refreshSearchDatasets: mocks.refresh,
    refreshCatalog: mocks.catalog,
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
        createdAt: "2026-11-06T04:34:56.000Z",
        createdBy: "原创建人",
        datasetCode: "20261106123456",
        updatedAt: null,
      },
    ].flatMap((dataset) => [
      dataset,
      {
        ...dataset,
        id: 102,
        name: "失败数据集",
        status: "FAILED",
        datasetCode: undefined,
        createdBy: null,
        createdAt: null,
      },
      {
        ...dataset,
        id: 103,
        name: "待上传数据集",
        status: null,
        datasetCode: undefined,
        createdBy: null,
        createdAt: null,
      },
    ]),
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
  const getStyle = window.getComputedStyle;
  vi.spyOn(window, "getComputedStyle").mockImplementation((element) =>
    getStyle(element),
  );
  mocks.refresh.mockResolvedValue(undefined);
  mocks.catalog.mockResolvedValue(undefined);
  mocks.copy.mockResolvedValue({ id: 20261106130000 });
  mocks.remove.mockResolvedValue(undefined);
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
  vi.restoreAllMocks();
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
    await vi.waitFor(() =>
      expect(container.textContent).toContain("图像数据集"),
    );
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>("button"),
    ];
    expect(buttons.some((button) => button.textContent === "检索设置")).toBe(
      false,
    );
    const view = buttons.find(
      (button) => button.textContent?.replace(/\s/g, "") === "查看",
    )!;
    expect(view).toBeDefined();
    expect(
      buttons.some(
        (button) => button.textContent?.replace(/\s/g, "") === "删除",
      ),
    ).toBe(true);
    expect(container.textContent).toContain("数据集ID");
    expect(container.textContent).toContain("创建人");
    expect(container.textContent).toContain("创建时间");
    expect(container.querySelector("tbody")?.textContent).toContain("2D图像");
    expect(container.querySelector("tbody")?.textContent).not.toContain(
      "IMAGE",
    );
    expect(container.textContent).toContain("20261106123456");
    expect(container.textContent).toContain("原创建人");
    const copy = container.querySelector<HTMLButtonElement>(
      '[aria-label="复制 图像数据集"]',
    )!;
    expect(copy.disabled).toBe(false);
    expect(
      container.querySelector<HTMLButtonElement>(
        '[aria-label="复制 失败数据集"]',
      )!.disabled,
    ).toBe(true);
    expect(
      container.querySelector<HTMLButtonElement>(
        '[aria-label="复制 待上传数据集"]',
      )!.disabled,
    ).toBe(true);
    copy.click();
    copy.click();
    await vi.waitFor(() => expect(mocks.catalog).toHaveBeenCalledOnce());
    expect(mocks.copy).toHaveBeenCalledOnce();
    expect(mocks.copy.mock.calls[0]![1]).toMatchObject({
      createdBy: "测试创建人",
      datasetCode: expect.stringMatching(/^\d{14}$/),
      createdAt: expect.any(String),
    });
    view.click();
    expect(mocks.push).toHaveBeenCalledWith({
      name: "dataset-detail",
      params: { id: 101 },
    });
    const confirm = vi.spyOn(Modal, "confirm");
    const remove = container.querySelector<HTMLButtonElement>(
      '[aria-label="删除 图像数据集"]',
    )!;
    expect(remove.disabled).toBe(false);
    remove.click();
    expect(mocks.remove).not.toHaveBeenCalled();
    const config = confirm.mock.calls[0]?.[0];
    expect(config?.onOk).toBeDefined();
    await config?.onOk?.();
    expect(mocks.remove).toHaveBeenCalledWith(
      expect.objectContaining({ id: 101 }),
    );
    expect(mocks.catalog).toHaveBeenCalledTimes(2);
    Modal.destroyAll();
  });
});
