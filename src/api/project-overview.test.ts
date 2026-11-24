import axios, { type AxiosRequestConfig } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({ get: vi.fn() }));

// 隔离路由初始化，保留真实错误消息提取器。
vi.mock("@/router", () => ({ toLogin: vi.fn() }));
vi.mock("@/api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/http")>()),
  default: httpMock,
}));

import {
  getProjectOverviewApi,
  getProjectPerformanceApi,
} from "@/api/project-overview";

/** 构造 Axios fulfilled 响应，业务数据仍位于 code/data 包装内。 */
function success(data: unknown, code: string | number = "0") {
  return { status: 200, data: { code, message: "success", data } };
}

beforeEach(() => {
  httpMock.get.mockReset();
});

describe("项目总览接口", () => {
  it.each([null, undefined, 0, 12.345])(
    "效率和平均时长的空值归零，有效数值保留：%s",
    async (value) => {
      httpMock.get.mockResolvedValueOnce(success({})).mockResolvedValueOnce(
        success({
          points: [
            {
              date: "2026-11-18",
              annotationEfficiency: value,
              qualityEfficiency: value,
              annotationAverageSeconds: value,
              qualityAverageSeconds: value,
            },
            { date: "2026-11-19" },
          ],
        }),
      );
      const snapshot = await getProjectOverviewApi({ period: "7d" });
      const expected = [
        { date: "11-18", annotation: value ?? 0, quality: value ?? 0 },
        { date: "11-19", annotation: 0, quality: 0 },
      ];
      expect(snapshot.productionEfficiency).toEqual(expected);
      expect(snapshot.productionDuration).toEqual(expected);
    },
  );

  it("按窗口请求两张图接口，并把文档字段转成页面快照", async () => {
    httpMock.get
      .mockResolvedValueOnce(
        success({
          statusDistribution: [
            { code: "PENDING", count: 1, percentage: 33.3 },
            { code: "", count: 2, percentage: 10 },
          ],
          progressDistribution: {
            risk: 1,
            overdue: 0,
            dueSoon: 2,
            longUnfinished: 4,
          },
          progressPercentageDistribution: [
            {
              code: "PROGRESS_0",
              label: "0-25%",
              count: 14,
              percentage: "66.67%",
            },
            {
              code: "PROGRESS_2",
              label: "50-75%",
              count: 0,
              percentage: "0.00%",
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        success({
          points: [
            {
              date: "2026-10-26",
              annotation_submit_count: 100,
              annotationSubmitCount: 120,
              rework_submit_count: 20,
              annotation_in_progress_count: null,
              qualitySubmitCount: 100,
              quality_pass_count: 60,
              recheck_pass_count: 15,
              qualityRejectCount: 25,
              auto_pass_count: 3,
              annotationEfficiency: null,
              qualityEfficiency: 20,
              annotationAverageSeconds: 3,
              qualityAverageSeconds: null,
              annotation_active: 2,
              quality_active: 1,
            },
          ],
        }),
      );

    const snapshot = await getProjectOverviewApi({
      period: "7d",
      projectCodes: ["PJ001", "PJ002"],
    });

    expect(httpMock.get).toHaveBeenNthCalledWith(
      1,
      "/project-dashboard/projects",
      {
        params: { window: "WEEK", projectCodes: ["PJ001", "PJ002"] },
        paramsSerializer: { indexes: null },
        skipError: true,
        redirectOnNotFound: false,
      },
    );
    expect(httpMock.get).toHaveBeenNthCalledWith(
      2,
      "/project-dashboard/charts",
      {
        params: { window: "WEEK", projectCodes: ["PJ001", "PJ002"] },
        paramsSerializer: { indexes: null },
        skipError: true,
        redirectOnNotFound: false,
      },
    );
    const [, config] = httpMock.get.mock.calls[0] as [
      string,
      AxiosRequestConfig,
    ];
    const uri = axios.getUri({ ...config, url: "/project-dashboard/projects" });
    expect(
      new URL(uri, "https://dashboard.test").searchParams.getAll(
        "projectCodes",
      ),
    ).toEqual(["PJ001", "PJ002"]);
    expect(snapshot.statuses).toEqual([
      { key: "PENDING", count: 1, percentage: "33.30%" },
    ]);
    expect(snapshot.progress).toEqual([
      { key: "PROGRESS_0", label: "0-25%", count: 14, percentage: "66.67%" },
      { key: "PROGRESS_2", label: "50-75%", count: 0, percentage: "0.00%" },
    ]);
    expect(snapshot.annotationSamples[0]).toEqual({
      date: "10-26",
      submitted: 120,
      rework: 20,
      annotating: 0,
    });
    expect(snapshot.qualitySamples[0]).toMatchObject({
      submitted: 100,
      passed: 60,
      rechecked: 15,
      rejected: 25,
      autoPassed: 3,
    });
    expect(snapshot.productionEfficiency[0]).toEqual({
      date: "10-26",
      annotation: 0,
      quality: 20,
    });
    expect(snapshot.productionDuration[0]).toEqual({
      date: "10-26",
      annotation: 3,
      quality: 0,
    });
    expect(snapshot.staffActivity[0]).toEqual({
      date: "10-26",
      annotation: 2,
      quality: 1,
    });
  });

  it("当天和近 30 天分别使用 DAY、MONTH", async () => {
    httpMock.get.mockResolvedValue(success({ points: [] }));

    await getProjectOverviewApi({ period: "today" });
    await getProjectOverviewApi({ period: "30d" });

    expect(httpMock.get.mock.calls[0]?.[1]).toMatchObject({
      params: { window: "DAY" },
    });
    expect(httpMock.get.mock.calls[2]?.[1]).toMatchObject({
      params: { window: "MONTH" },
    });
  });

  it("业务码失败时不把空 data 当成成功快照", async () => {
    httpMock.get.mockResolvedValue({
      status: 200,
      data: { code: "1", message: "统计未完成", data: null },
    });

    await expect(getProjectOverviewApi({ period: "today" })).rejects.toThrow(
      "统计未完成",
    );
  });

  it("绩效请求使用页签、日期和分页，并跳过没有用户的行", async () => {
    httpMock.get.mockResolvedValueOnce(
      success({
        rows: [
          {
            userId: 1001,
            member: "张三",
            annotation_sample: 100,
            annotationSubmitCount: 120,
            created_object_count: 500,
            globalLabelCount: 160,
            samplePassRate: 90,
          },
          { member: "缺少ID" },
        ],
      }),
    );

    const rows = await getProjectPerformanceApi({
      tab: "annotation",
      startDate: "2026-10-01",
      endDate: "2026-10-07",
      pageNo: 1,
      pageSize: 200,
    });

    expect(httpMock.get).toHaveBeenCalledWith(
      "/project-dashboard/performance",
      {
        params: {
          tab: "ANNOTATION",
          startDate: "2026-10-01",
          endDate: "2026-10-07",
          pageNo: 1,
          pageSize: 200,
        },
        paramsSerializer: { indexes: null },
        skipError: true,
        redirectOnNotFound: false,
      },
    );
    expect(rows).toEqual([
      expect.objectContaining({
        memberId: "1001",
        memberName: "张三",
        sampleCount: 100,
        sampleTimes: 120,
        resultCount: 500,
        labelCount: 160,
        samplePassRate: 90,
        resultAccuracy: null,
      }),
    ]);
  });

  it("审核页签读取质检字段", async () => {
    httpMock.get.mockResolvedValueOnce(
      success({
        rows: [
          {
            userId: 1001,
            member: "张三",
            quality_sample: 80,
            qualitySubmitCount: 100,
            pass_sample: 75,
            qualityPassCount: 75,
            reject_sample: 20,
            qualityRejectCount: 25,
            qualityObjectCount: 400,
            globalLabelCount: 160,
            recheck_sample: 20,
            recheckCount: 20,
          },
        ],
      }),
    );

    const rows = await getProjectPerformanceApi({
      tab: "quality",
      startDate: "2026-10-01",
      endDate: "2026-10-07",
    });

    expect(httpMock.get.mock.calls[0]?.[1]).toMatchObject({
      params: { tab: "QUALITY", pageNo: 1, pageSize: 20 },
    });
    expect(rows[0]).toMatchObject({
      sampleCount: 80,
      sampleTimes: 100,
      passedSampleCount: 75,
      rejectedSampleCount: 20,
      resultCount: 400,
      labelCount: 160,
      reviewSampleCount: 20,
      reviewSampleTimes: 20,
    });
  });
});
