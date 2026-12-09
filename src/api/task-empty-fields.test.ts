import { beforeEach, describe, expect, it, vi } from "vitest";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/router", () => ({ toLogin: vi.fn() }));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: { get },
}));

import {
  getParticipatingProjectsApi,
  getTaskDetailApi,
  getTaskListApi,
  getTaskReviewRecordsApi,
  getTaskStatisticsApi,
} from "@/api/task";

beforeEach(() => get.mockReset());

describe("任务接口空字段兼容", () => {
  it("统计对象和无效计数归零，同时保留有效计数", async () => {
    get.mockResolvedValue({
      data: {
        code: "0",
        data: {
          sampleStatistics: null,
          dataStatistics: { totalCount: 8, completedCount: "" },
          dailyProduction: null,
        },
      },
    });
    expect(await getTaskStatisticsApi("P1")).toEqual({
      sampleStatistics: {
        pendingCount: 0,
        inProgressCount: 0,
        completedCount: 0,
      },
      dataStatistics: {
        totalCount: 8,
        completedCount: 0,
        pendingCount: 0,
        annotatingCount: 0,
        reviewingCount: 0,
        unfinishedCount: 0,
      },
      dailyProduction: [],
    });
  });

  it.each([null, "", undefined])("列表字段为 %s 时返回空列表", async (list) => {
    get.mockResolvedValue({ data: { code: "0", data: { list, total: 0 } } });
    const query = { pageNo: 1, pageSize: 10 };
    expect(
      (await getTaskListApi({ ...query, projectCode: "P1" })).list,
    ).toEqual([]);
    expect((await getParticipatingProjectsApi(query)).list).toEqual([]);
    expect((await getTaskReviewRecordsApi("1", query)).list).toEqual([]);
    get.mockResolvedValue({
      data: { code: "0", data: { taskId: 1, sample: { list } } },
    });
    expect((await getTaskDetailApi("1", query)).samples).toEqual([]);
  });

  it("审核记录业务失败时提示后端错误", async () => {
    get.mockResolvedValue({
      data: { code: "400", message: "查询失败", data: null },
    });
    await expect(
      getTaskReviewRecordsApi("1", { pageNo: 1, pageSize: 10 }),
    ).rejects.toThrow("查询失败");
  });
});
