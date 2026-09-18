import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/api/http", () => ({ default: httpMock }));

import { getQualityTaskSampleStatisticsApi } from "./quality-task";

beforeEach(() => vi.clearAllMocks());

describe("quality task sample statistics", () => {
  it("aggregates sample counts from every task page", async () => {
    const response = (pageNo: number, list: unknown[]) => ({
      data: {
        code: "0",
        data: {
          summary: { total: 3, qualityChecking: 1, reworking: 1, completed: 1 },
          pageNo,
          pageSize: 100,
          total: 3,
          list,
        },
      },
    });
    httpMock.get
      .mockResolvedValueOnce(
        response(1, [
          {
            qualityTaskId: 1,
            annotationTaskId: 11,
            taskName: "质检 1",
            status: "QUALITY_CHECKING",
            inspectorId: 1,
            sampleCount: 10,
          },
          {
            qualityTaskId: 2,
            annotationTaskId: 12,
            taskName: "质检 2",
            status: "REWORKING",
            inspectorId: 1,
            sampleCount: 20,
          },
        ]),
      )
      .mockResolvedValueOnce(
        response(2, [
          {
            qualityTaskId: 3,
            annotationTaskId: 13,
            taskName: "质检 3",
            status: "COMPLETED",
            inspectorId: 1,
            sampleCount: 5,
          },
        ]),
      );

    await expect(getQualityTaskSampleStatisticsApi()).resolves.toEqual({
      total: 35,
      byStatus: { qualityChecking: 10, reworking: 20, completed: 5 },
    });
  });
});
