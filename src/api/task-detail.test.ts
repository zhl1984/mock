import axios, { type AxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TaskDetailSampleFilter } from "@/api/task";

const httpMock = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/router", () => ({ toLogin: vi.fn() }));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: httpMock,
}));

import { getTaskDetailApi } from "@/api/task";

beforeEach(() => {
  httpMock.get.mockReset();
  httpMock.get.mockResolvedValue({
    data: {
      code: "0",
      data: {
        taskId: 1,
        taskName: "Task",
        taskType: "ANNOTATION",
        status: "IN_PROGRESS",
        projectCode: "P1",
        assigneeName: null,
        batchNo: null,
        sampleTotal: 0,
        startAt: null,
        endAt: null,
        sample: { pageNo: 1, pageSize: 10, total: 0, list: [] },
      },
    },
  });
});

describe("任务详情样本状态筛选", () => {
  it.each<[TaskDetailSampleFilter, string[]]>([
    ["SUBMITTED", ["SUBMITTED"]],
    ["['UNSUBMITTED', 'REWORKING']", ["UNSUBMITTED", "REWORKING"]],
    ["['UNREVIEWED', 'REWORK_REVIEW']", ["UNREVIEWED", "REWORK_REVIEW"]],
  ])("将状态 %s 写入请求参数", async (status, expected) => {
    await getTaskDetailApi("1", { pageNo: 1, pageSize: 10, status });

    const [url, config] = httpMock.get.mock.calls[0] as [
      string,
      AxiosRequestConfig,
    ];
    const uri = axios.getUri({ ...config, url });
    const params = new URL(uri, "https://example.test").searchParams;
    expect(params.getAll("status")).toEqual(expected);
    expect(params.has("status[]")).toBe(false);
  });
});
