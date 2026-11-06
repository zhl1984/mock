import { createApp, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import type { Dataset } from "@/api/dataset";
import type { SearchDataset } from "@/api/semantic-search";
import type { ImportDesignRecord } from "@/api/dataset-import-design";
const mocks = vi.hoisted(() => ({
  samples: vi.fn(),
  update: vi.fn(),
  build: vi.fn(),
  refresh: vi.fn(),
  initialize: vi.fn(),
  designUpdate: vi.fn(),
  designRefresh: vi.fn(),
  scenes: vi.fn(),
  breadcrumb: vi.fn(),
}));
const route = reactive({
  params: { id: "920001" },
  fullPath: "/dataset-management/920001",
  meta: { title: undefined as string | undefined },
});
const datasetState = reactive({
  datasets: [] as Dataset[],
  importDesignRecords: [] as ImportDesignRecord[],
  initialize: mocks.initialize,
  refreshImportDesignRecords: mocks.designRefresh,
});
const searchState = reactive({
  datasets: [] as SearchDataset[],
  scenes: [
    { id: 1, name: "自动驾驶" },
    { id: 2, name: "其他" },
  ],
  state: { jobs: [] },
  refresh: mocks.refresh,
});
vi.mock("vue-router", () => ({
  useRoute: () => route,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/stores/dataset", () => ({ useDatasetStore: () => datasetState }));
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => searchState,
}));
vi.mock("@/api/dataset", () => ({ getDatasetSamplesApi: mocks.samples }));
vi.mock("@/api/semantic-search", () => ({
  updateDataset: mocks.update,
  buildDatasetVectors: mocks.build,
  liveSearchEnabled: true,
  getSearchScenes: mocks.scenes,
}));
vi.mock("@/api/dataset-import-design", () => ({
  updateUnifiedImportSettings: mocks.designUpdate,
}));
vi.mock("@/components/ImagePreview/index.vue", () => ({
  default: {
    props: ["open", "imageUrl", "width"],
    template: '<div v-if="open" role="dialog">查看图片</div>',
  },
}));
import Page from "./index.vue";
import DatasetSearchSettings from "../components/DatasetSearchSettings.vue";
let dispose = () => {};
/** 挂载真实Ant卡片和检索组件，覆盖合并后保存、加载及分页协作。 */
async function mountPage() {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(Page);
  app.use(Antd).use(i18n);
  app.provide(MAIN_LAYOUT_BREADCRUMB, mocks.breadcrumb);
  app.mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await vi.waitFor(() => expect(container.textContent).toContain("详情数据集"));
  await nextTick();
  return container;
}
beforeEach(() => {
  route.params.id = "920001";
  route.meta.title = undefined;
  datasetState.datasets = [
    {
      id: 920001,
      name: "详情数据集",
      dataType: "IMAGE",
      status: "SUCCESS",
      itemCount: 11,
      projectReferenceCount: 0,
      description: "说明",
      isDeleted: false,
      createdAt: null,
      updatedAt: null,
    },
  ];
  datasetState.importDesignRecords = [];
  searchState.datasets = [
    {
      id: 920001,
      name: "详情数据集",
      description: "",
      sceneIds: [1],
      autoVector: false,
      sampleIds: ["one"],
      vectorIds: ["one"],
      vectorState: "ready",
      source: "selection",
      createdAt: "",
      imported: 11,
      failed: 0,
      inherited: {},
    },
  ];
  mocks.samples.mockResolvedValue({
    list: Array.from({ length: 11 }, (_, index) => ({
      id: index + 1,
      name: null,
      imagePath: `https://images.test/${index + 1}.jpg`,
    })),
    total: 11,
    page: 1,
    pageSize: 20,
  });
  mocks.initialize.mockResolvedValue(undefined);
  mocks.refresh.mockResolvedValue(undefined);
  mocks.build.mockResolvedValue(undefined);
  mocks.designUpdate.mockResolvedValue(undefined);
  mocks.designRefresh.mockResolvedValue(undefined);
  mocks.scenes.mockResolvedValue(searchState.scenes);
  mocks.update.mockImplementation(
    async (_id: number, patch: Partial<SearchDataset>) => {
      searchState.datasets = [{ ...searchState.datasets[0]!, ...patch }];
    },
  );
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
describe("数据集详情信息合并", () => {
  it("名称与检索控件同属信息卡片，移除图库标题且保留11个样本", async () => {
    const page = await mountPage();
    await vi.waitFor(() =>
      expect(page.querySelectorAll('button[aria-label^="样本 "]')).toHaveLength(
        11,
      ),
    );
    const title = [...page.querySelectorAll("h1")].find(
      (item) => item.textContent === "详情数据集",
    )!;
    const setting = page.querySelector('[aria-label="开始生成向量"]')!;
    expect(title.closest(".ant-card")).toBe(setting.closest(".ant-card"));
    expect(page.textContent).not.toContain("样本图库");
    expect(page.textContent).not.toContain("数据集检索设置");
    expect(page.textContent).toContain("关联场景");
    expect(page.textContent).toContain("1 / 11");
    expect(page.textContent).toContain("生成检索");
    expect(page.querySelector('[role="switch"]')).toBeNull();
  });
  it("一键启动缺失样本向量任务，不改自动策略并保留图片预览", async () => {
    const page = await mountPage();
    page
      .querySelector<HTMLButtonElement>('[aria-label="开始生成向量"]')!
      .click();
    await vi.waitFor(() =>
      expect(mocks.build).toHaveBeenCalledWith(920001, false),
    );
    expect(mocks.update).not.toHaveBeenCalled();
    page
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    await nextTick();
    expect(page.querySelector('[role="dialog"]')).not.toBeNull();
  });
  it.each(["complete", "running", "empty"])(
    "%s数据集禁用生成按钮",
    async (state) => {
      const dataset = searchState.datasets[0]!;
      if (state === "complete") dataset.imported = 1;
      if (state === "running") dataset.vectorState = "running";
      if (state === "empty") {
        dataset.imported = 0;
        dataset.sampleIds = [];
        dataset.vectorIds = [];
      }
      const page = await mountPage();
      const button = page.querySelector<HTMLButtonElement>(
        '[aria-label="开始生成向量"]',
      )!;
      expect(button.disabled).toBe(true);
      button.click();
      expect(mocks.build).not.toHaveBeenCalled();
    },
  );
  it("提交中禁用按钮，失败后恢复重试且不清空统计", async () => {
    let fail: (reason: Error) => void = () => {};
    mocks.build.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    const page = await mountPage();
    const button = page.querySelector<HTMLButtonElement>(
      '[aria-label="开始生成向量"]',
    )!;
    button.click();
    button.click();
    await nextTick();
    expect(mocks.build).toHaveBeenCalledTimes(1);
    await vi.waitFor(() =>
      expect(
        page.querySelector<HTMLButtonElement>('[aria-label="开始生成向量"]')!
          .disabled,
      ).toBe(true),
    );
    fail(new Error("编码失败"));
    await vi.waitFor(() =>
      expect(
        page.querySelector<HTMLButtonElement>('[aria-label="开始生成向量"]')!
          .disabled,
      ).toBe(false),
    );
    expect(page.textContent).toContain("1 / 11");
  });
  it("信息卡片合并后关联场景仍可修改并保存", async () => {
    const page = await mountPage();
    page
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() =>
      expect(
        document.querySelector('.ant-select-item-option[title="其他"]'),
      ).not.toBeNull(),
    );
    document
      .querySelector<HTMLElement>('.ant-select-item-option[title="其他"]')!
      .click();
    await vi.waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith(920001, { sceneIds: [1, 2] }),
    );
  });
  it("移除图库标题后仍按页替换样本并连续编号", async () => {
    mocks.samples.mockResolvedValueOnce({
      list: [{ id: 1, name: null, imagePath: "https://images.test/one.jpg" }],
      total: 40,
      page: 1,
      pageSize: 20,
    });
    const page = await mountPage();
    mocks.samples.mockResolvedValueOnce({
      list: [{ id: 21, name: null, imagePath: "https://images.test/21.jpg" }],
      total: 40,
      page: 2,
      pageSize: 20,
    });
    await vi.waitFor(() =>
      expect(page.querySelector(".ant-pagination-next button")).not.toBeNull(),
    );
    page
      .querySelector<HTMLButtonElement>(".ant-pagination-next button")!
      .click();
    await vi.waitFor(() =>
      expect(mocks.samples).toHaveBeenLastCalledWith({
        datasetId: 920001,
        page: 2,
        pageSize: 20,
      }),
    );
    await vi.waitFor(() =>
      expect(page.querySelector('button[aria-label="样本 21"]')).not.toBeNull(),
    );
    expect(page.querySelector('button[aria-label="样本 1"]')).toBeNull();
  });
  it("列表弹窗模式仍保留自动生成策略开关和原文字按钮", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(DatasetSearchSettings, { datasetId: 920001 });
    app.use(Antd).use(i18n).mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    expect(container.textContent).toContain("自动生成检索向量");
    expect(container.textContent).toContain("补建向量");
    container.querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    await vi.waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith(920001, { autoVector: true }),
    );
  });
  it("大量错误默认折叠，展开仍能查看真实坏图而不替代样本", async () => {
    searchState.datasets[0]!.errors = Array.from(
      { length: 20 },
      (_, index) => ({
        name: `真正坏图-${index}.png`,
        reason: "图片损坏或无法解码",
      }),
    );
    const page = await mountPage();
    await vi.waitFor(() =>
      expect(page.querySelectorAll('button[aria-label^="样本 "]')).toHaveLength(
        11,
      ),
    );
    expect(page.textContent).toContain("异常文件 20 项");
    expect(page.textContent).not.toContain("真正坏图-0.png");
    const expand = [
      ...page.querySelectorAll<HTMLElement>('[role="button"]'),
    ].find((item) => item.textContent?.includes("异常文件 20 项"))!;
    expand.click();
    await nextTick();
    await vi.waitFor(() =>
      expect(page.textContent).toContain("真正坏图-0.png"),
    );
  });
  it("普通平台数据集不新增未提供的检索设置", async () => {
    route.params.id = "101";
    datasetState.datasets[0]!.id = 101;
    const page = await mountPage();
    expect(page.querySelector('[role="switch"]')).toBeNull();
    expect(page.textContent).not.toContain("自动生成检索向量");
    await vi.waitFor(() =>
      expect(mocks.samples).toHaveBeenCalledWith({
        datasetId: 101,
        page: 1,
        pageSize: 20,
      }),
    );
  });
  it("统一导入设计记录复用同一卡片，图库不伪造真实样本", async () => {
    route.params.id = "890001";
    datasetState.datasets[0]!.id = 890001;
    datasetState.importDesignRecords = [
      {
        dataset: { ...datasetState.datasets[0]! },
        type: "image",
        format: "coco",
        sceneIds: [1],
        source: "browser",
        sourceName: "coco.zip",
        autoVector: false,
        frameInterval: null,
        failed: 0,
      },
    ];
    const page = await mountPage();
    const title = page.querySelector("h1")!,
      setting = page.querySelector<HTMLButtonElement>(
        '[aria-label="开始生成向量"]',
      )!;
    expect(title.closest(".ant-card")).toBe(setting.closest(".ant-card"));
    expect(mocks.samples).not.toHaveBeenCalled();
    expect(page.textContent).toContain("COCO");
    expect(page.textContent).toContain("-- / --");
    expect(setting.disabled).toBe(true);
    expect(page.querySelector('[role="switch"]')).toBeNull();
  });
});
