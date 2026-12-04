import { createApp, nextTick, reactive } from "vue";
import Antd, { message } from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { MAIN_LAYOUT_BREADCRUMB } from "@/constants/inject";
import type { DatasetReferenceCopy } from "@/api/dataset-catalog";
import type { Dataset } from "@/api/dataset";
import type { SearchDataset } from "@/api/semantic-search";
import type { ImportDesignRecord } from "@/api/dataset-import-design";
import { getEmbodiedVideoDataset } from "@/api/embodied-video-dataset";
import {
  getLlmDesignDataset,
  getLlmVideoDesignDataset,
} from "@/api/llm-image-project/demo-dataset";
const mocks = vi.hoisted(() => ({
  samples: vi.fn(),
  published: vi.fn(),
  update: vi.fn(),
  build: vi.fn(),
  refresh: vi.fn(),
  initialize: vi.fn(),
  designUpdate: vi.fn(),
  designRefresh: vi.fn(),
  saveDemoScenes: vi.fn(),
  refreshCatalog: vi.fn(),
  scenes: vi.fn(),
  breadcrumb: vi.fn(),
  routerPush: vi.fn(),
  readAnnotationSettings: vi.fn(),
  saveAnnotationSettings: vi.fn(),
  startAnnotation: vi.fn(),
  readVideoSettings: vi.fn(),
  saveVideoSettings: vi.fn(),
}));
vi.mock("@/api/embodied-video-dataset", async (original) => ({
  ...(await original<typeof import("@/api/embodied-video-dataset")>()),
  getEmbodiedVideoSettings: mocks.readVideoSettings,
  saveEmbodiedVideoSettings: mocks.saveVideoSettings,
}));
vi.mock("@/api/prompt-templates", async (original) => ({
  ...(await original<typeof import("@/api/prompt-templates")>()),
  listDatasetPromptTemplates: async () => [{ id: "roads", name: "道路模板" }],
  getDatasetAnnotationRun: async () => undefined,
  getDatasetPromptSettings: mocks.readAnnotationSettings,
  saveDatasetPromptSettings: mocks.saveAnnotationSettings,
  submitDatasetAnnotation: mocks.startAnnotation,
}));
const route = reactive({
  name: "dataset-detail",
  params: { id: "920001", videoId: undefined as string | undefined },
  fullPath: "/dataset-management/920001",
  meta: { title: undefined as string | undefined },
});
const datasetState = reactive({
  datasets: [] as Dataset[],
  importDesignRecords: [] as ImportDesignRecord[],
  referenceCopies: [] as DatasetReferenceCopy[],
  initialize: mocks.initialize,
  refreshImportDesignRecords: mocks.designRefresh,
  refreshCatalog: mocks.refreshCatalog,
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
vi.mock("vue-router", async (original) => ({
  ...(await original<typeof import("vue-router")>()),
  useRoute: () => route,
  useRouter: () => ({ push: mocks.routerPush, hasRoute: () => true }),
}));
vi.mock("@/stores/dataset", () => ({ useDatasetStore: () => datasetState }));
vi.mock("@/stores/semantic-search", () => ({
  useSemanticSearchStore: () => searchState,
}));
vi.mock("@/api/dataset-annotations", () => ({
  getDatasetAnnotationResults: mocks.published,
}));
vi.mock("@/api/dataset", () => ({ getDatasetSamplesApi: mocks.samples }));
vi.mock("@/api/dataset-catalog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/dataset-catalog")>()),
  updateLlmDemoScenes: mocks.saveDemoScenes,
}));
vi.mock("@/api/semantic-search", () => ({
  updateDataset: mocks.update,
  buildDatasetVectors: mocks.build,
  liveSearchEnabled: true,
  getSearchScenes: mocks.scenes,
  resolveSearchImageUrl: (url: string) => url,
  downloadSearchImage: vi.fn(),
}));
vi.mock("@/api/dataset-import-design", () => ({
  updateUnifiedImportSettings: mocks.designUpdate,
}));
import Page from "./index.vue";
import { publishedResult } from "./result-test-fixtures";
import DatasetSearchSettings from "../components/DatasetSearchSettings.vue";
let dispose = () => {};
/** 挂载真实Ant卡片和检索组件，覆盖合并后保存、加载及分页协作。 */
async function mountPage(expected = "详情数据集") {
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
  await vi.waitFor(() => expect(container.textContent).toContain(expected));
  await nextTick();
  return container;
}
beforeEach(() => {
  mocks.readVideoSettings.mockReset().mockResolvedValue(null);
  mocks.saveVideoSettings.mockReset();
  mocks.readAnnotationSettings
    .mockReset()
    .mockResolvedValue({ enabled: false });
  mocks.saveAnnotationSettings.mockReset().mockResolvedValue(undefined);
  mocks.startAnnotation.mockReset().mockResolvedValue(undefined);
  mocks.published.mockReset().mockResolvedValue([]);
  route.params.id = "920001";
  route.params.videoId = undefined;
  route.fullPath = "/dataset-management/920001";
  route.name = "dataset-detail";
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
  datasetState.referenceCopies = [];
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
  it("打开视频样本时展示播放进度与文件信息，不展示空标注或图片工具", async () => {
    mocks.samples.mockResolvedValueOnce({
      list: [
        {
          id: 1,
          name: "first.mp4",
          filePath: "video/first.mp4",
          videoUrl: "/first.mp4",
        },
        { id: 2, name: "second.mp4", videoUrl: "/second.mp4" },
      ],
      total: 2,
    });
    const page = await mountPage("second.mp4");
    page
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    const dialog = await vi.waitFor(() => {
      const preview = document.querySelector<HTMLElement>(
        '[role="dialog"][aria-label="视频详情"]',
      );
      expect(preview).not.toBeNull();
      return preview!;
    });
    expect(dialog.textContent).toContain("video/first.mp4");
    expect(dialog.textContent).not.toContain("大模型标注");
    const video = dialog.querySelector("video")!;
    expect(video.controls).toBe(false);
    const seek = dialog.querySelector<HTMLInputElement>(
      'input[aria-label="播放进度"]',
    )!;
    Object.defineProperty(video, "duration", { value: 10 });
    video.dispatchEvent(new Event("loadedmetadata"));
    await nextTick();
    expect(seek.disabled).toBe(false);
    seek.value = "4";
    seek.dispatchEvent(new Event("input"));
    seek.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    expect(video.currentTime).toBe(4);
    expect(dialog.querySelector("video")).toBe(video);
    dialog
      .querySelector<HTMLButtonElement>('button[aria-current="false"]')!
      .click();
    await vi.waitFor(() =>
      expect(dialog.querySelector("video")?.getAttribute("src")).toBe(
        "/second.mp4",
      ),
    );
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(dialog.isConnected).toBe(false);
  });

  it("视频示例按帧统计处理进度，不调用真实向量接口", async () => {
    route.params.id = "920021";
    route.fullPath = "/dataset-management/920021";
    datasetState.datasets = [getEmbodiedVideoDataset()];
    mocks.readAnnotationSettings.mockResolvedValue({
      enabled: true,
      templateId: "roads",
    });
    mocks.startAnnotation.mockResolvedValueOnce({
      total: 50,
      retry: false,
      submittedAt: new Date().toISOString(),
      templateId: "roads",
    });
    mocks.saveVideoSettings.mockResolvedValueOnce({
      vectorStartedAt: Date.now() - 3000,
    });
    const page = await mountPage("具身智能视频抽帧（示例）");
    const basic = page.querySelector('[aria-label="基本信息"]')!;
    const processing = page.querySelector('[aria-label="数据处理"]')!;
    expect(basic.textContent).toContain("视频");
    expect(processing.textContent?.match(/0 \/ 50/g)).toHaveLength(2);
    const generate = processing.querySelector<HTMLButtonElement>(
      '[aria-label="开始生成向量"]',
    )!;
    await vi.waitFor(() => expect(generate.disabled).toBe(false));
    generate.click();
    await vi.waitFor(() => expect(processing.textContent).toContain("50 / 50"));
    expect(
      processing.querySelector<HTMLButtonElement>('[aria-label="开始生成向量"]')
        ?.disabled,
    ).toBe(true);
    expect(mocks.saveVideoSettings).toHaveBeenCalledWith({
      vectorStartedAt: expect.any(Number),
    });
    expect(mocks.build).not.toHaveBeenCalled();
    processing
      .querySelector<HTMLButtonElement>('[aria-label="开始多模态标注"]')!
      .click();
    await vi.waitFor(() =>
      expect(mocks.startAnnotation).toHaveBeenCalledWith(
        920021,
        50,
        expect.any(Function),
      ),
    );
  });

  it("帧数打开独立图库，保留分页与 2D 图片详情", async () => {
    route.params.id = "920021";
    route.fullPath = "/dataset-management/920021";
    mocks.samples.mockResolvedValueOnce({
      list: [
        {
          id: 9200210,
          name: "ego-retail-item-grasping.mp4",
          imagePath: "/cover.jpg",
          videoUrl: "/video.mp4",
          frameCount: 50,
        },
      ],
      total: 1,
    });
    const page = await mountPage("50f");
    page
      .querySelector<HTMLButtonElement>(
        'button[aria-label^="查看 ego-retail"]',
      )!
      .click();
    expect(mocks.routerPush).toHaveBeenCalledWith({
      name: "dataset-video-frames",
      params: { id: 920021, videoId: 9200210 },
    });
    expect(document.querySelector("video")).toBeNull();
    route.name = "dataset-video-frames";
    route.params.videoId = "9200210";
    route.fullPath = "/dataset-management/920021/videos/9200210/frames";
    await vi.waitFor(() => expect(page.textContent).toContain("frame-020.jpg"));
    expect(mocks.breadcrumb).toHaveBeenCalledTimes(2);
    expect(mocks.breadcrumb.mock.lastCall?.[0]()).toEqual([
      { path: "/dataset-management", title: "数据集管理" },
      { path: "/dataset-management/920021", title: "数据集详情" },
      { path: route.fullPath, title: "抽帧列表" },
    ]);
    expect(page.textContent).toContain("共 50 条");
    expect(page.textContent).not.toContain("基本信息");
    page
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("图片详情"),
    );
    const dialog = document.querySelector('[role="dialog"]')!;
    [...dialog.querySelectorAll<HTMLElement>(".ant-collapse-header")]
      .find((header) => header.textContent?.trim() === "文件信息")!
      .click();
    await vi.waitFor(() => expect(dialog.textContent).toContain("来源视频"));
    expect(mocks.samples).toHaveBeenCalledTimes(1);
    route.name = "dataset-detail";
    route.params.videoId = undefined;
    route.fullPath = "/dataset-management/920021";
    await nextTick();
    expect(mocks.breadcrumb).toHaveBeenCalledTimes(3);
    expect(mocks.breadcrumb.mock.lastCall?.[0]()).toEqual([
      { path: "/dataset-management", title: "数据集管理" },
      { path: route.fullPath, title: "数据集详情" },
    ]);
  });
  it("样本当前正式来源的画布与侧栏同步切换，隐藏叠加及切图保留原文件信息", async () => {
    mocks.samples.mockResolvedValueOnce({
      list: [
        {
          id: 1,
          name: "one.jpg",
          imagePath: "/one.jpg",
          width: 800,
          height: 600,
        },
        {
          id: 2,
          name: "two.jpg",
          imagePath: "/two.jpg",
          width: 800,
          height: 600,
        },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });
    const oldResult = {
      ...publishedResult("旧目标", "P1", 1),
      datasetId: 920001,
      sampleId: "1",
    };
    const latestResult = {
      ...publishedResult("新目标", "P1", 2),
      datasetId: 920001,
      sampleId: "1",
    };
    mocks.published.mockResolvedValueOnce([oldResult, latestResult]);
    const page = await mountPage();
    page
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    await vi.waitFor(() =>
      expect(
        document.querySelector(".dataset-result-overlay")?.textContent,
      ).toContain("新目标"),
    );
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(mocks.published).toHaveBeenCalledWith(920001, "1");
    expect(
      dialog.querySelectorAll('.dataset-result-overlay [role="button"]'),
    ).toHaveLength(1);
    expect(
      dialog.querySelector('[aria-label="选择目标 新目标"]'),
    ).not.toBeNull();
    dialog
      .querySelector<HTMLElement>('svg.dataset-result-overlay [role="button"]')!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await nextTick();
    expect(
      dialog
        .querySelector('svg.dataset-result-overlay [role="button"]')!
        .getAttribute("aria-pressed"),
    ).toBe("true");
    dialog
      .querySelector<HTMLButtonElement>('[aria-label="显示检测框"]')!
      .click();
    await nextTick();
    expect(dialog.querySelector(".dataset-result-overlay")).toBeNull();
    dialog
      .querySelector<HTMLButtonElement>('[aria-label="选择目标 新目标"]')!
      .click();
    await nextTick();
    expect(dialog.querySelector(".dataset-result-overlay")).not.toBeNull();
    dialog
      .querySelector('[aria-label="结果版本"]')!
      .closest(".ant-select")!
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() =>
      expect(
        document.querySelector('.ant-select-item-option[title="v1"]'),
      ).not.toBeNull(),
    );
    document
      .querySelector<HTMLElement>('.ant-select-item-option[title="v1"]')!
      .click();
    await vi.waitFor(() =>
      expect(
        dialog.querySelector(".dataset-result-overlay")?.textContent,
      ).toContain("旧目标"),
    );
    expect(
      dialog.querySelector(".dataset-result-overlay")?.textContent,
    ).not.toContain("新目标");
    expect(
      dialog
        .querySelector('svg.dataset-result-overlay [role="button"]')!
        .getAttribute("aria-pressed"),
    ).toBe("false");
    expect(dialog.textContent).toContain("文件信息");
    expect(dialog.querySelector('[aria-label="下载"]')).not.toBeNull();
    dialog.querySelector<HTMLButtonElement>('[aria-label="下一张"]')!.click();
    await vi.waitFor(() =>
      expect(mocks.published).toHaveBeenLastCalledWith(920001, "2"),
    );
    expect(dialog.querySelector(".dataset-result-overlay")).toBeNull();
    [...dialog.querySelectorAll<HTMLElement>(".ant-collapse-header")]
      .find((header) => header.textContent?.trim() === "文件信息")!
      .click();
    await nextTick();
    expect(dialog.textContent).toContain("two.jpg");
  });
  it("翻页中收到向量更新时，先完成新页再刷新元信息，不回到旧页", async () => {
    const first = {
      list: [
        { id: 1, name: "第一页.jpg", imagePath: "https://images.test/one.jpg" },
      ],
      total: 40,
      page: 1,
      pageSize: 20,
    };
    mocks.samples.mockResolvedValueOnce(first);
    const page = await mountPage();
    await vi.waitFor(() => expect(page.textContent).toContain("第一页.jpg"));
    let resolve!: (value: typeof first) => void;
    mocks.samples.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const second = {
      ...first,
      page: 2,
      list: [
        {
          id: 21,
          name: "第二页.jpg",
          imagePath: "https://images.test/two.jpg",
        },
      ],
    };
    mocks.samples.mockResolvedValue(second);
    page
      .querySelector<HTMLButtonElement>(".ant-pagination-next button")!
      .click();
    await nextTick();
    searchState.datasets[0]!.vectorIds = ["one", "new-vector"];
    await nextTick();
    expect(mocks.samples).toHaveBeenCalledTimes(2);
    resolve(second);
    await vi.waitFor(() =>
      expect(mocks.samples).toHaveBeenLastCalledWith({
        datasetId: 920001,
        page: 2,
        pageSize: 20,
      }),
    );
    await vi.waitFor(() => expect(page.textContent).toContain("第二页.jpg"));
    expect(page.textContent).not.toContain("第一页.jpg");
  });
  it("向量任务更新后刷新当前页元信息，不关闭已打开的图片详情", async () => {
    mocks.samples.mockResolvedValueOnce({
      list: [
        {
          id: 1,
          name: "图片.jpg",
          imagePath: "https://images.test/one.jpg",
          vectorState: "none",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    const page = await mountPage();
    await vi.waitFor(() => expect(page.textContent).toContain("图片.jpg"));
    page
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    await nextTick();
    // 元信息只在文件栏目展开时展示，后台更新不应关闭该栏目。
    [
      ...document.body.querySelectorAll<HTMLElement>(
        '[role="dialog"] .ant-collapse-header',
      ),
    ]
      .find((header) => header.textContent?.trim() === "文件信息")!
      .click();
    await nextTick();
    expect(
      document.body.querySelector('[role="dialog"]')?.textContent,
    ).toContain("未生成");
    mocks.samples.mockResolvedValue({
      list: [
        {
          id: 1,
          name: "图片.jpg",
          imagePath: "https://images.test/one.jpg",
          vectorState: "ready",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    searchState.datasets[0]!.vectorIds = ["one", "new-vector"];
    await vi.waitFor(() =>
      expect(
        document.body.querySelector('[role="dialog"]')?.textContent,
      ).toContain("已生成"),
    );
    expect(mocks.samples).toHaveBeenLastCalledWith({
      datasetId: 920001,
      page: 1,
      pageSize: 20,
    });
  });
  it("已确认加载失败的图片不进入预览导航，仍保留占位样本卡片", async () => {
    const page = await mountPage();
    await vi.waitFor(() =>
      expect(page.querySelectorAll('button[aria-label^="样本 "]')).toHaveLength(
        11,
      ),
    );
    page
      .querySelector('button[aria-label="样本 2"] img')!
      .dispatchEvent(new Event("error"));
    await nextTick();
    page
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    await nextTick();
    const dialog = document.body.querySelector('[role="dialog"]')!;
    expect(dialog.querySelector('button[aria-label="查看 2"]')).toBeNull();
    expect(dialog.querySelectorAll(".sid-thumbnail")).toHaveLength(10);
    expect(
      page.querySelector('button[aria-label="样本 2"]')?.textContent,
    ).toContain("暂无图片");
  });
  it("文件名卡片打开共享图片详情，六项元数据正确展示并可切图关闭", async () => {
    mocks.samples.mockResolvedValueOnce({
      list: [
        {
          id: 1,
          name: "街景.jpg",
          imagePath: "https://images.test/one.jpg",
          filePath: "road-images/one.jpg",
          width: 1920,
          height: 1080,
          ingestedAt: "2026-11-06T10:00:00+08:00",
          vectorState: "ready",
        },
        { id: 2, name: "第二张.jpg", imagePath: "https://images.test/two.jpg" },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });
    const page = await mountPage();
    await vi.waitFor(() => expect(page.textContent).toContain("街景.jpg"));
    page
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    await nextTick();
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    // 文件信息与标注分类同级，需先展开当前栏目再查看已有元信息。
    [...dialog.querySelectorAll<HTMLElement>(".ant-collapse-header")]
      .find((header) => header.textContent?.trim() === "文件信息")!
      .click();
    await nextTick();
    expect(
      [...dialog.querySelectorAll("dt")].map((node) => node.textContent),
    ).toEqual([
      "文件名称",
      "文件路径",
      "分辨率",
      "入库时间",
      "生成向量",
      "所属数据集",
    ]);
    expect(dialog.textContent).toContain("road-images/one.jpg");
    expect(dialog.textContent).toContain("1920 × 1080");
    expect(dialog.textContent).toContain("已生成");
    expect(dialog.textContent).toContain("详情数据集");
    expect(dialog.textContent).not.toContain("查询来源");
    expect(dialog.querySelector('[aria-label="下载"]')).not.toBeNull();
    dialog.querySelector<HTMLButtonElement>('[aria-label="下一张"]')!.click();
    await nextTick();
    [...dialog.querySelectorAll<HTMLElement>(".ant-collapse-header")]
      .find((header) => header.textContent?.trim() === "文件信息")!
      .click();
    await nextTick();
    expect(dialog.textContent).toContain("第二张.jpg");
    expect(dialog.textContent).not.toContain("road-images/one.jpg");
    expect(dialog.querySelectorAll("dd")[1]!.textContent).toBe("--");
    expect(dialog.querySelectorAll("dd")[3]!.textContent).toBe("--");
    expect(dialog.querySelectorAll("dd")[4]!.textContent).toBe("--");
    const image = dialog.querySelector<HTMLImageElement>(".sid-original")!;
    Object.defineProperties(image, {
      naturalWidth: { value: 800 },
      naturalHeight: { value: 600 },
    });
    image.dispatchEvent(new Event("load"));
    await nextTick();
    expect(dialog.textContent).toContain("800 × 600");
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });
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
    expect(page.textContent).toContain("2D图像");
    expect(page.textContent).toContain("描述");
    expect(page.textContent).toContain("样本数");
    expect(page.textContent).not.toContain("数据集说明");
    expect(page.textContent).not.toContain("数据单元数");
    expect(page.textContent).toContain("1 / 11");
    expect(page.textContent).toContain("生成向量");
    expect(page.querySelector('[role="switch"]')).toBeNull();
    expect(page.querySelector('[aria-label="设置多模态标注"]')).not.toBeNull();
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
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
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
    expect(
      page.querySelector('[aria-label="基本信息"] .ant-select'),
    ).not.toBeNull();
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
  it("无需模板即可开始，失败可重试，完成后换模板可重新标注", async () => {
    const page = await mountPage();
    const start = page.querySelector<HTMLButtonElement>(
      '[aria-label="开始多模态标注"]',
    )!;
    mocks.startAnnotation.mockResolvedValueOnce({
      total: 11,
      retry: false,
      submittedAt: new Date().toISOString(),
    });
    start.click();
    await vi.waitFor(() => expect(page.textContent).toContain("标注中"));
    expect(mocks.startAnnotation).toHaveBeenCalledWith(
      920001,
      11,
      expect.any(Function),
    );
    await vi.waitFor(() => expect(page.textContent).toContain("10 / 11失败"), {
      timeout: 3000,
    });
    mocks.startAnnotation.mockResolvedValueOnce({
      total: 11,
      retry: true,
      submittedAt: new Date(Date.now() - 3000).toISOString(),
    });
    page
      .querySelector<HTMLButtonElement>('[aria-label="重试多模态标注"]')!
      .click();
    await vi.waitFor(() => expect(page.textContent).toContain("11 / 11已完成"));
    expect(
      page.querySelector<HTMLButtonElement>('[aria-label="开始多模态标注"]')!
        .disabled,
    ).toBe(true);
    page
      .querySelector<HTMLButtonElement>('[aria-label="设置多模态标注"]')!
      .click();
    await vi.waitFor(() =>
      expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
    );
    const dialog = document.querySelector('[role="dialog"]')!;
    dialog
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() =>
      expect(
        document.querySelector('.ant-select-item-option[title="道路模板"]'),
      ).not.toBeNull(),
    );
    document
      .querySelector<HTMLElement>('.ant-select-item-option[title="道路模板"]')!
      .click();
    await nextTick();
    [...dialog.querySelectorAll("button")]
      .find((button) => button.textContent?.replace(/\s/g, "") === "确认")!
      .click();
    await vi.waitFor(() =>
      expect(mocks.saveAnnotationSettings).toHaveBeenCalledWith(920001, {
        enabled: true,
        templateId: "roads",
      }),
    );
    expect(mocks.startAnnotation).toHaveBeenCalledTimes(2);
    const findStart = () =>
      page.querySelector<HTMLButtonElement>('[aria-label="开始多模态标注"]')!;
    await vi.waitFor(() => expect(findStart().disabled).toBe(false));
    expect(page.textContent).toContain("11 / 11已完成");
    mocks.startAnnotation.mockResolvedValueOnce({
      total: 11,
      retry: false,
      submittedAt: new Date().toISOString(),
      templateId: "roads",
    });
    findStart().click();
    await vi.waitFor(() => expect(page.textContent).toContain("标注中"));
    expect(mocks.startAnnotation).toHaveBeenCalledTimes(3);
    message.destroy();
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
      .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
      .click();
    await nextTick();
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();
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
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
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
    expect(container.textContent).toContain("生成向量");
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
  it.each([920011, 920012])(
    "本地设计数据集%s可打开图片且不挂载无效检索配置",
    async (id) => {
      route.params.id = String(id);
      const sample =
        id === 920011 ? getLlmDesignDataset() : getLlmVideoDesignDataset();
      datasetState.datasets = [{ ...sample, name: "详情数据集" }];
      mocks.scenes.mockResolvedValue([{ id: 11, name: "治安防控" }]);
      mocks.samples.mockResolvedValue({
        list: [
          {
            id: 9200100,
            name: "设计原图.png",
            imagePath: "/src/assets/image-annotation-samples/sample-1.png",
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      });
      const page = await mountPage();
      const thumb = page.querySelector<HTMLImageElement>(".dsc-thumb__image")!;
      expect(thumb.getAttribute("src")).toBe(
        "/src/assets/image-annotation-samples/sample-1.png",
      );
      expect(page.textContent).not.toContain("检索设置");
      expect(mocks.refresh).not.toHaveBeenCalled();
      if (id === 920011) {
        expect(page.querySelector("#demo-dataset-scenes")).not.toBeNull();
      } else {
        expect(page.textContent).not.toContain("治安防控");
      }
      page
        .querySelector<HTMLButtonElement>('button[aria-label="样本 1"]')!
        .click();
      await vi.waitFor(() =>
        expect(document.querySelector('[role="dialog"]')).not.toBeNull(),
      );
      expect(mocks.published).toHaveBeenCalledWith(id, "9200100");
    },
  );
  it("内置图像数据集可移除默认关联并重新选择场景", async () => {
    route.params.id = "920011";
    datasetState.datasets = [{ ...getLlmDesignDataset(), name: "详情数据集" }];
    mocks.scenes.mockResolvedValue([
      { id: 11, name: "治安防控" },
      { id: 1, name: "自动驾驶" },
    ]);
    let saved: number[] = [];
    mocks.saveDemoScenes.mockImplementation(async (sceneIds: number[]) => {
      saved = sceneIds;
    });
    mocks.refreshCatalog.mockImplementation(async () => {
      datasetState.datasets = [
        { ...datasetState.datasets[0]!, sceneIds: saved },
      ];
    });
    const page = await mountPage();
    page
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    const initial = '.ant-select-item-option-selected[title="治安防控"]';
    await vi.waitFor(() =>
      expect(document.querySelector(initial)).not.toBeNull(),
    );
    document.querySelector<HTMLElement>(initial)!.click();
    await vi.waitFor(() =>
      expect(mocks.saveDemoScenes).toHaveBeenCalledWith([]),
    );
    await vi.waitFor(() => expect(document.querySelector(initial)).toBeNull());
    document
      .querySelector<HTMLElement>('.ant-select-item-option[title="自动驾驶"]')!
      .click();
    await vi.waitFor(() =>
      expect(mocks.saveDemoScenes).toHaveBeenCalledWith([1]),
    );
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("普通平台数据集不新增未提供的检索设置", async () => {
    route.params.id = "101";
    datasetState.datasets[0]!.id = 101;
    const page = await mountPage();
    expect(page.textContent).not.toContain("检索设置");
    expect(page.querySelector('[role="switch"]')).toBeNull();
    expect(page.textContent).not.toContain("生成向量");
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
  it("副本详情回显复制的关联场景及向量数量", async () => {
    const dataset = { ...datasetState.datasets[0]!, sourceDatasetId: 101 };
    datasetState.datasets = [dataset];
    datasetState.referenceCopies = [
      {
        dataset,
        samples: [],
        search: {
          ...searchState.datasets[0]!,
          sceneIds: [2],
          vectorIds: ["one"],
          imported: 11,
        },
      },
    ];
    searchState.datasets = [];
    const page = await mountPage();
    page
      .querySelector(".ant-select-selector")!
      .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await vi.waitFor(() =>
      expect(
        document.body.querySelector(
          '.ant-select-item-option-selected[title="其他"]',
        ),
      ).not.toBeNull(),
    );
    expect(page.textContent).toContain("1 / 11");
    expect(page.querySelector('[aria-label="开始生成向量"]')).not.toBeNull();
    expect(mocks.build).not.toHaveBeenCalled();
  });
});
