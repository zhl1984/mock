import {
  useMockFileStorage,
  writeTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import axios, { AxiosError, type AxiosAdapter } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";

import http from "@/api/http";
import { getDatasetListApi, getDatasetSamplesApi } from "@/api/dataset";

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

describe("dataset list pagination", () => {
  it("keeps ready datasets when the platform returns a creator ID instead of a name", async () => {
    respondWith(200, {
      code: "0",
      data: {
        total: 2,
        list: [
          { dataset: { id: 1, status: "SUCCESS", createdBy: 29 } },
          { dataset: { id: 2, status: "SUCCESS", createdBy: "测试人" } },
        ],
      },
    });

    await expect(getDatasetListApi()).resolves.toMatchObject({
      data: {
        list: [
          { id: 1, createdBy: null },
          { id: 2, createdBy: "测试人" },
        ],
      },
    });
  });

  it("reads every server page even when a page has no ready datasets", async () => {
    const adapter = vi.fn<AxiosAdapter>(async (config) => {
      const pageNo = Number(config.params.pageNo);
      expect([1, 2, 3]).toContain(pageNo);
      return {
        status: 200,
        statusText: "",
        headers: {},
        config,
        data: {
          code: "0",
          data: {
            pageNo,
            pageSize: 1,
            total: 3,
            hasRunningImport: pageNo === 2,
            list: [
              {
                dataset: {
                  id: pageNo,
                  status: pageNo === 2 ? "FAILED" : "SUCCESS",
                },
                importRecord: { dataFormat: "IMAGE" },
              },
            ],
          },
        },
      };
    });
    http.defaults.adapter = adapter;

    await expect(getDatasetListApi(true)).resolves.toMatchObject({
      code: "0",
      data: {
        list: [
          { id: 1, dataFormat: "IMAGE" },
          { id: 3, dataFormat: "IMAGE" },
        ],
        hasRunningImport: true,
      },
    });
    expect(adapter).toHaveBeenCalledTimes(3);
  });
});

describe("dataset sample request failures", () => {
  it("keeps production samples unchanged when the DTO has no detail metadata", async () => {
    respondWith(200, {
      code: "0",
      data: {
        list: [
          {
            itemId: 132,
            name: "original.png",
            imagePath: "https://images.example.test/render/132",
          },
        ],
        total: 1,
        pageNo: 1,
        pageSize: 10,
      },
    });

    await expect(getDatasetSamplesApi({ datasetId: 101 })).resolves.toEqual({
      list: [
        {
          id: 132,
          name: "original.png",
          imagePath: "https://images.example.test/render/132",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 10,
    });
  });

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

describe("引用副本样本分页", () => {
  it("读取冻结的原URL且不请求不存在的服务端副本", async () => {
    const samples = [
      { id: 1, name: "a.png", imagePath: "https://images.test/a?original=1" },
      { id: 2, name: "b.png", imagePath: "https://images.test/b?original=1" },
    ];
    await writeTestMockRecord("dataset-catalog-v1", {
      schema: 1,
      identities: {},
      copies: [{ dataset: { id: 20261106123456 }, samples }],
    });
    http.defaults.adapter = async () => {
      throw new Error("副本不得请求生产样本接口");
    };
    await expect(
      getDatasetSamplesApi({ datasetId: 20261106123456, page: 2, pageSize: 1 }),
    ).resolves.toEqual({ list: [samples[1]], total: 2, page: 2, pageSize: 1 });
  });
});
