import axios, { AxiosError, type AxiosAdapter } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import http from "@/api/http";
import {
  getDatasetListApi,
  getDatasetSamplesApi,
  getDatasetUploadedPartsApi,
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
      list: [{ id: 132, name: null, imagePath: null }],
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
      },
    });

    const result = await getDatasetListApi();
    expect(result.data?.list).toHaveLength(1);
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
