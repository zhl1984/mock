import { createApp, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import DatasetDetailView from "./index.vue";
import { getProcessingReasonKey } from "./utils";

const api = vi.hoisted(() => ({
  getDatasetDetailApi: vi.fn(),
  getDatasetSamplesApi: vi.fn(),
  startDatasetVectorJobApi: vi.fn(),
  startDatasetMultimodalJobApi: vi.fn(),
  updateDatasetScenesApi: vi.fn(),
}));
vi.mock("@/stores/scenario", () => ({
  useScenarioStore: () => ({
    scenarios: [
      { id: 12, sceneName: "自动驾驶" },
      { id: 18, sceneName: "医学影像" },
    ],
    status: "initialized",
    initialize: async () => undefined,
  }),
}));
vi.mock("@/api/dataset", () => ({
  ...api,
  DATASET_SAMPLE_DEFAULT_PAGE_SIZE: 10,
}));
vi.mock("@/components/Image/ImagePreviewOverlay.vue", () => ({
  default: { template: "<div />" },
}));
vi.mock("./components/DatasetSampleCard.vue", () => ({
  default: { template: "<div />" },
}));

const cleanups: Array<() => void> = [];

/** 使用真实路由挂载详情页并等待初次数据加载。 */
async function mountDetail(): Promise<HTMLElement> {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/dataset-management/:id", component: DatasetDetailView }],
  });
  await router.push("/dataset-management/297");
  await router.isReady();
  const host = document.createElement("div");
  document.body.appendChild(host);
  const app = createApp(RouterView);
  app.use(i18n);
  app.use(router);
  app.mount(host);
  cleanups.push(() => {
    app.unmount();
    host.remove();
  });
  await nextTick();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
  return host;
}

/** 构造同一数据集的处理权限及进度快照。 */
function detailResponse(enabled: boolean) {
  return {
    code: "0",
    data: {
      dataset: {
        id: 297,
        name: "数据集",
        status: "SUCCESS",
        dataType: "IMAGE_2D",
        vectorGeneration: {
          finished: !enabled,
          generatedCount: 2,
          totalCount: 5,
        },
        actions: {
          runVector: { enabled, reason: enabled ? null : "JOB_ACTIVE" },
        },
      },
      importRecord: null,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getDatasetSamplesApi.mockResolvedValue({
    list: [],
    page: 1,
    pageSize: 10,
    total: 0,
  });
});
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

describe("关联场景", () => {
  it("选择场景后提交完整列表并按保存结果回显", async () => {
    api.getDatasetDetailApi.mockResolvedValue({
      code: "0",
      data: {
        dataset: {
          id: 297,
          name: "数据集",
          scenes: [{ id: 12, sceneName: "自动驾驶", available: true }],
        },
        importRecord: null,
      },
    });
    api.updateDatasetScenesApi.mockResolvedValue({
      code: "0",
      data: {
        scenes: [
          { id: 12, sceneName: "自动驾驶", available: true },
          { id: 18, sceneName: "医学影像", available: true },
        ],
      },
    });
    const host = await mountDetail();
    const selector = host.querySelector<HTMLElement>(
      ".dd-scene-select .ant-select-selector",
    );
    selector?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    await nextTick();
    const option = Array.from(
      document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ).find((item) => item.textContent?.includes("医学影像"));
    expect(option).toBeDefined();
    option?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
    expect(api.updateDatasetScenesApi).toHaveBeenCalledWith(297, [12, 18]);
  });
});

describe("数据处理任务启动", () => {
  it.each([
    ["PROCESSING_UNAVAILABLE", "数据集不支持处理或已进入删除流程"],
    ["IMPORT_NOT_READY", "数据集尚未成功导入"],
    ["JOB_ACTIVE", "同类型任务尚未结束，不能重复启动"],
    ["ALREADY_SUCCEEDED", "最近一次同类型任务已全部成功，无需再次运行"],
    ["TEMPLATE_REQUIRED", "尚未选择提示词模板"],
    ["UNKNOWN", "当前不可操作"],
    [null, "当前不可操作"],
  ])("将禁用原因 %s 转换为用户可读文案", (reason, expected) => {
    const key = getProcessingReasonKey(reason);
    expect(i18n.global.t(`datasetManagement.detail.${key}`)).toBe(expected);
  });

  it("两个禁用按钮分别提示各自的原因", async () => {
    api.getDatasetDetailApi.mockResolvedValue({
      code: "0",
      data: {
        dataset: {
          id: 297,
          name: "数据集",
          dataType: "IMAGE_2D",
          actions: {
            runVector: { enabled: false, reason: "JOB_ACTIVE" },
            runMultimodal: { enabled: false, reason: "TEMPLATE_REQUIRED" },
          },
        },
        importRecord: null,
      },
    });
    const host = await mountDetail();
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-label="生成向量"]',
    );
    expect(button?.disabled).toBe(true);
    button?.parentElement?.dispatchEvent(
      new MouseEvent("mouseenter", { bubbles: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.body.textContent).toContain(
      "同类型任务尚未结束，不能重复启动",
    );
    button?.parentElement?.dispatchEvent(
      new MouseEvent("mouseleave", { bubbles: true }),
    );
    const multimodal = host.querySelector<HTMLButtonElement>(
      'button[aria-label="多模态标注"]',
    );
    expect(multimodal?.disabled).toBe(true);
    multimodal?.parentElement?.dispatchEvent(
      new MouseEvent("mouseenter", { bubbles: true }),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.body.textContent).toContain("尚未选择提示词模板");
  });

  it("2D 图像无任务记录时仍显示两个操作并遵循权限", async () => {
    api.getDatasetDetailApi.mockResolvedValue({
      code: "0",
      data: {
        dataset: {
          id: 297,
          name: "数据集",
          dataType: "IMAGE_2D",
          vectorGeneration: null,
          multimodalLabeling: null,
          actions: {
            runVector: { enabled: true, reason: null },
            runMultimodal: { enabled: false, reason: "PROCESSING_UNAVAILABLE" },
          },
        },
        importRecord: null,
      },
    });
    const host = await mountDetail();
    expect(host.querySelector(".dd-processing")).not.toBeNull();
    expect(
      host.querySelector<HTMLButtonElement>('button[aria-label="生成向量"]')
        ?.disabled,
    ).toBe(false);
    expect(
      host.querySelector<HTMLButtonElement>('button[aria-label="多模态标注"]')
        ?.disabled,
    ).toBe(true);
  });

  it("非 2D 类型即使有任务记录也不显示数据处理区块", async () => {
    api.getDatasetDetailApi.mockResolvedValue({
      code: "0",
      data: {
        dataset: {
          id: 297,
          name: "数据集",
          dataType: "EMBODIED_VIDEO",
          vectorGeneration: {
            finished: true,
            generatedCount: 2,
            totalCount: 5,
          },
          multimodalLabeling: {
            latestJob: { successCount: 1, totalCount: 3 },
          },
        },
        importRecord: null,
      },
    });
    const host = await mountDetail();
    expect(host.querySelector(".dd-processing")).toBeNull();
    expect(host.querySelector('button[aria-label="生成向量"]')).toBeNull();
    expect(host.querySelector('button[aria-label="多模态标注"]')).toBeNull();
  });

  it("防止重复提交并在启动成功后刷新详情", async () => {
    api.getDatasetDetailApi
      .mockResolvedValueOnce(detailResponse(true))
      .mockResolvedValueOnce(detailResponse(false));
    let resolveStart: (value: unknown) => void = () => undefined;
    api.startDatasetVectorJobApi.mockReturnValue(
      new Promise((resolve) => {
        resolveStart = resolve;
      }),
    );
    const host = await mountDetail();
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-label="生成向量"]',
    );
    expect(button?.disabled).toBe(false);
    button?.click();
    button?.click();
    expect(api.startDatasetVectorJobApi).toHaveBeenCalledTimes(1);
    resolveStart({
      code: "0",
      data: { jobId: 7301, kind: "VECTOR", status: "QUEUED" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
    expect(api.getDatasetDetailApi).toHaveBeenCalledTimes(2);
    expect(button?.disabled).toBe(true);
  });

  it("并发启动失败后重新读取详情并禁用按钮", async () => {
    api.getDatasetDetailApi
      .mockResolvedValueOnce(detailResponse(true))
      .mockResolvedValueOnce(detailResponse(false));
    api.startDatasetVectorJobApi.mockResolvedValue({
      code: "JOB_ACTIVE",
      message: "任务已运行",
    });
    const host = await mountDetail();
    const button = host.querySelector<HTMLButtonElement>(
      'button[aria-label="生成向量"]',
    );
    button?.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
    expect(api.getDatasetDetailApi).toHaveBeenCalledTimes(2);
    expect(button?.disabled).toBe(true);
  });
});
