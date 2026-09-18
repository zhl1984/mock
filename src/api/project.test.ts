import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({
  delete: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock("@/api/http", () => ({ default: httpMock }));

import { getProjectSampleStatisticsApi } from "./project";

/** 生成符合项目列表接口包装格式的成功响应。 */
function projectListResponse(
  pageNo: number,
  total: number,
  list: Array<{ dataCount: number; projectStatus: string }>,
) {
  return {
    data: {
      code: "0",
      data: { pageNo, pageSize: 100, total, list },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("project sample statistics API", () => {
  it("aggregates every project page by status and sample count", async () => {
    httpMock.get
      .mockResolvedValueOnce(
        projectListResponse(1, 3, [
          { dataCount: 120, projectStatus: "RUNNING" },
          { dataCount: 45, projectStatus: "COMPLETED" },
        ]),
      )
      .mockResolvedValueOnce(
        projectListResponse(2, 3, [{ dataCount: 35, projectStatus: "FAILED" }]),
      );

    await expect(getProjectSampleStatisticsApi()).resolves.toEqual({
      total: 200,
      byStatus: {
        PROCESSING: 0,
        RUNNING: 120,
        COMPLETED: 45,
        FAILED: 35,
      },
    });
    expect(httpMock.get).toHaveBeenNthCalledWith(1, "/projects", {
      params: { pageNo: 1, pageSize: 100 },
    });
    expect(httpMock.get).toHaveBeenNthCalledWith(2, "/projects", {
      params: { pageNo: 2, pageSize: 100 },
    });
  });
});
