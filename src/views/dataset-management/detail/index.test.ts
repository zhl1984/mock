import { createApp, nextTick } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import DatasetDetailView from "./index.vue";

const api = vi.hoisted(() => ({
  getDatasetDetailApi: vi.fn(),
  getDatasetSamplesApi: vi.fn(),
  startDatasetVectorJobApi: vi.fn(),
  startDatasetMultimodalJobApi: vi.fn(),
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

describe("数据处理任务启动", () => {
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
    expect(
      host.querySelector<HTMLButtonElement>('button[aria-label="生成向量"]')
        ?.disabled,
    ).toBe(false);
    expect(
      host.querySelector<HTMLButtonElement>('button[aria-label="多模态标注"]')
        ?.disabled,
    ).toBe(true);
  });

  it("其他类型无任务记录时不显示处理操作", async () => {
    api.getDatasetDetailApi.mockResolvedValue({
      code: "0",
      data: {
        dataset: {
          id: 297,
          name: "数据集",
          dataType: "DICOM",
          vectorGeneration: null,
          multimodalLabeling: null,
        },
        importRecord: null,
      },
    });
    const host = await mountDetail();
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
