import axios, { AxiosError, type AxiosAdapter } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import http from "@/api/http";
import {
  getDatasetListApi,
  getDatasetDetailApi,
  getDatasetSamplesApi,
  getDatasetUploadedPartsApi,
  startDatasetVectorJobApi,
  startDatasetMultimodalJobApi,
  updateDatasetScenesApi,
} from "@/api/dataset";

vi.mock("@/router", () => ({ toLogin: vi.fn() }));

const originalAdapter = http.defaults.adapter;

/** 模拟传输层按 validateStatus 分流响应，保留真实 HTTP 拦截器以验证不会整页跳转。 */
function respondWith(status: number, data: unknown): void {
  const adapter: AxiosAdapter = async (config) => {
    const response = { status, data, statusText: "", headers: {}, config };
    if (!config.validateStatus || config.validateStatus(status)) {
      return response;
    }
    // 与 Axios 传输层一致，未被接管的错误进入全局 rejected 拦截器。
    throw new AxiosError(
      "Request failed",
      "ERR_BAD_REQUEST",
      config,
      undefined,
      response,
    );
  };
  http.defaults.adapter = adapter;
}

afterEach(() => {
  http.defaults.adapter = originalAdapter;
  vi.unstubAllGlobals();
});

describe("dataset detail response", () => {
  it.each<{ ids: number[] }>([{ ids: [12, 18] }, { ids: [] }])(
    "场景关联完整提交 $ids",
    async ({ ids }) => {
      let body: unknown;
      http.defaults.adapter = async (config) => {
        body = JSON.parse(String(config.data));
        expect(config.url).toBe("/dataset/datasets/297/scenes");
        expect(config.method).toBe("put");
        return {
          status: 200,
          statusText: "",
          headers: {},
          config,
          data: { code: "0", data: { scenes: [] } },
        };
      };
      await updateDatasetScenesApi(297, ids);
      expect(body).toEqual({ sceneIds: ids });
    },
  );
  it("保留处理状态、动作及关联场景", async () => {
    respondWith(200, {
      code: "0",
      data: {
        dataset: {
          id: 297,
          scenes: [{ id: 12, sceneName: "自动驾驶", available: true }],
          vectorGeneration: {
            finished: false,
            generatedCount: 5,
            totalCount: 10,
          },
          multimodalLabeling: { promptTemplateId: 12, latestJob: null },
          actions: { runVector: { enabled: false, reason: "处理中" } },
        },
        importRecord: null,
      },
    });
    const result = await getDatasetDetailApi(297);
    expect(result.data?.dataset).toMatchObject({
      id: 297,
      scenes: [{ id: 12 }],
      vectorGeneration: { finished: false },
      multimodalLabeling: { promptTemplateId: 12 },
      actions: { runVector: { enabled: false, reason: "处理中" } },
    });
  });
});

describe("dataset processing job requests", () => {
  it.each([
    ["VECTOR", "/dataset/datasets/297/vector-jobs", startDatasetVectorJobApi],
    [
      "MULTIMODAL",
      "/dataset/datasets/297/multimodal-jobs",
      startDatasetMultimodalJobApi,
    ],
  ] as const)("启动 %s 时不发送请求体", async (kind, path, start) => {
    const requests: Array<{
      url?: string;
      method?: string;
      data?: unknown;
      redirectOnNotFound?: boolean;
    }> = [];
    http.defaults.adapter = async (config) => {
      requests.push(config);
      return {
        status: 200,
        statusText: "",
        headers: {},
        config,
        data: { code: "0", data: { jobId: 7301, kind, status: "QUEUED" } },
      };
    };
    const result = await start(297);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      url: path,
      method: "post",
      redirectOnNotFound: false,
    });
    expect(requests[0]?.data).toBeUndefined();
    expect(result.data).toEqual({ jobId: 7301, kind, status: "QUEUED" });
  });
});

describe("dataset sample request failures", () => {
  it("keeps HTTP 404 local and allows a successful retry", async () => {
    const assign = vi.fn();
    vi.stubGlobal("window", {
      performance: window.performance,
      location: { pathname: "/dataset-management/101", assign },
    });
    respondWith(404, { message: "样本接口不存在" });

    await expect(getDatasetSamplesApi({ datasetId: 101 })).rejects.toThrow(
      "样本接口不存在",
    );
    expect(assign).not.toHaveBeenCalled();

    respondWith(200, {
      code: "0",
      data: { list: [{ itemId: 132 }], total: 1, pageNo: 1, pageSize: 30 },
    });
    await expect(getDatasetSamplesApi({ datasetId: 101 })).resolves.toEqual({
      list: [{ id: 132, name: null, imagePath: null, thumbnailPath: null }],
      total: 1,
      page: 1,
      pageSize: 30,
    });
    // 接管规则只属于样本请求，不能改变其他接口的全局状态判断。
    expect(http.defaults.validateStatus).toBe(axios.defaults.validateStatus);
  });

  it("rejects HTTP 404 even with a success business code", async () => {
    respondWith(404, { code: "0", data: { list: [] } });
    await expect(getDatasetSamplesApi({ datasetId: 101 })).rejects.toThrow(
      "暂时无法获取数据集样本，请稍后重试。",
    );
  });
});

describe("dataset multipart contract", () => {
  it("preserves thumbnail and original image paths separately", async () => {
    respondWith(200, {
      code: "0",
      data: {
        list: [
          {
            itemId: 132,
            imagePath: "/original.jpg",
            thumbnailPath: "/thumb.jpg",
          },
        ],
        total: 1,
        pageNo: 1,
        pageSize: 10,
      },
    });
    const result = await getDatasetSamplesApi({ datasetId: 101 });
    expect(result.list[0]).toEqual({
      id: 132,
      name: null,
      imagePath: "/original.jpg",
      thumbnailPath: "/thumb.jpg",
    });
  });

  it("keeps non-success datasets and their upload summary", async () => {
    respondWith(200, {
      code: "0",
      data: {
        list: [
          {
            dataset: {
              id: 8,
              name: "等待上传",
              dataType: "DICOM",
              status: null,
              itemCount: 0,
              projectReferenceCount: 0,
              description: null,
              isDeleted: false,
              createdAt: null,
              updatedAt: null,
            },
            importRecord: {
              id: 18,
              datasetId: 8,
              dataFormat: "DICOM",
              sourceFileName: "dicom.zip",
              status: "WAITING_UPLOAD",
              phase: null,
              processedItemCount: 0,
              committedItemCount: 0,
              failedItemCount: 0,
              warningCount: 0,
              errorMessage: null,
              startedAt: null,
              finishedAt: null,
              createdAt: null,
              updatedAt: null,
              uploadMode: "MULTIPART",
              uploadStatus: "UPLOADING",
              uploadExpiresAt: null,
              canResume: true,
              canStart: false,
            },
          },
        ],
        hasRunningImport: true,
        hasPendingVectorProcessing: true,
      },
    });

    const result = await getDatasetListApi();
    expect(result.data?.list).toHaveLength(1);
    expect(result.data?.hasPendingVectorProcessing).toBe(true);
    expect(result.data?.list[0]).toMatchObject({
      id: 8,
      status: null,
      importRecord: { uploadStatus: "UPLOADING" },
    });
  });

  it("paginates uploaded parts until the backend reports completion", async () => {
    let requestCount = 0;
    const adapter: AxiosAdapter = async (config) => {
      requestCount += 1;
      const firstPage = requestCount === 1;
      return {
        status: 200,
        statusText: "",
        headers: {},
        config,
        data: {
          code: "0",
          data: {
            list: [
              {
                partNumber: firstPage ? 1 : 2,
                sizeBytes: 10,
                etag: firstPage ? "one" : "two",
              },
            ],
            hasMore: firstPage,
            nextPartNumberMarker: firstPage ? 1 : null,
          },
        },
      };
    };
    http.defaults.adapter = adapter;

    await expect(getDatasetUploadedPartsApi(18)).resolves.toEqual([
      { partNumber: 1, sizeBytes: 10, etag: "one" },
      { partNumber: 2, sizeBytes: 10, etag: "two" },
    ]);
    expect(requestCount).toBe(2);
  });
});

describe("dataset list type filter", () => {
  it("sends project type data types as repeated query keys without indexes", async () => {
    let requestUri = "";
    const adapter: AxiosAdapter = async (config) => {
      // 自定义适配器不经过内置 URL 构建器，用同一套序列化规则还原真实请求地址。
      requestUri = axios.getUri({
        url: config.url,
        params: config.params,
        paramsSerializer: config.paramsSerializer,
      });
      return {
        status: 200,
        statusText: "",
        headers: {},
        config,
        data: { code: "0", data: { list: [], hasRunningImport: false } },
      };
    };
    http.defaults.adapter = adapter;

    await getDatasetListApi({ dataType: ["IMAGE_2D", "POINT_CLOUD"] });
    // 新建项目按所选项目类型过滤数据集：数组必须以重复键发送，不能带索引下标或退化为单值。
    const params = new URL(requestUri, "https://dataset.test").searchParams;
    expect(params.getAll("dataType")).toEqual(["IMAGE_2D", "POINT_CLOUD"]);
    expect(params.has("dataType[]")).toBe(false);
    // 既有分页参数保持不变，不传 dataType 时其他调用方行为不受影响。
    expect(params.get("pageNo")).toBe("1");
    expect(params.get("pageSize")).toBe("10000");
  });
});
