import { beforeEach, describe, expect, it, vi } from "vitest";

const httpMock = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock("@/api/http", () => ({
  default: httpMock,
  getHttpResponseMessage: (response: unknown) => {
    if (typeof response !== "object" || response === null) return undefined;
    const body = (response as { data?: { message?: unknown } }).data;
    return typeof body?.message === "string" && body.message
      ? body.message
      : undefined;
  },
}));

import { i18n } from "@/locales";
import {
  collectWorkbenchPages,
  getWorkbenchAnnouncementsApi,
  getWorkbenchOverviewApi,
  getWorkbenchProjectsApi,
  getWorkbenchTasksApi,
} from "./workbench";

const success = <T>(data: T) => ({
  data: { code: "0", message: "success", data },
});

const task = {
  taskId: 1002,
  taskType: "QUALITY",
  taskName: "医学影像审核任务 · 第 02 批",
  status: "IN_PROGRESS",
  assigneeId: 2001,
  sampleTotal: 90,
  processedCount: 36,
  startAt: "2026-09-23T00:00:00.000",
  endAt: "2026-10-20T00:00:00.000",
  projectCode: "PJ202609230002",
  projectName: "医学影像项目",
};

const project = {
  projectCode: "PJ202609260018",
  projectName: "道路点云审核项目",
  projectDesc: null,
  projectTypeCategory: "POINT_CLOUD",
  projectStatus: "RUNNING",
  taskType: "QUALITY",
  deadline: "2026-10-19",
  taskCount: 2,
  sampleCount: 36,
  progressPercent: 41,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("workbench HTTP API", () => {
  it("requests overview and keeps every count from the backend", async () => {
    httpMock.get.mockResolvedValueOnce(
      success({
        projectCount: 6,
        taskCount: 22,
        annotationCount: 486,
        qualityCount: 124,
        todayAnnotationCount: 48,
        todayQualityCount: 20,
      }),
    );

    await expect(getWorkbenchOverviewApi()).resolves.toEqual({
      projectCount: 6,
      taskCount: 22,
      annotationCount: 486,
      qualityCount: 124,
      todayAnnotationCount: 48,
      todayQualityCount: 20,
    });
    expect(httpMock.get).toHaveBeenCalledWith(
      "/production/workbench/overview",
      {
        params: {},
        redirectOnNotFound: false,
      },
    );
  });

  it("rejects an overview that omits a count instead of showing zero", async () => {
    httpMock.get.mockResolvedValueOnce(
      success({
        projectCount: 6,
        taskCount: 22,
        annotationCount: 486,
        qualityCount: 124,
        todayAnnotationCount: 48,
      }),
    );

    await expect(getWorkbenchOverviewApi()).rejects.toThrow(
      i18n.global.t("workbench.feedback.loadFailed"),
    );
  });

  it("sends task filters and preserves nullable schedule fields", async () => {
    httpMock.get.mockResolvedValueOnce(
      success({
        pageNo: 1,
        pageSize: 10,
        total: 1,
        list: [{ ...task, startAt: null, endAt: null }],
      }),
    );

    const page = await getWorkbenchTasksApi({ taskType: "QUALITY" });

    expect(httpMock.get).toHaveBeenCalledWith("/production/workbench/tasks", {
      params: { pageNo: 1, pageSize: 10, taskType: "QUALITY" },
      redirectOnNotFound: false,
    });
    expect(page.list[0]).toMatchObject({
      taskId: 1002,
      taskType: "QUALITY",
      projectCode: "PJ202609230002",
      startAt: null,
      endAt: null,
    });
  });

  it("rejects a task without a project code instead of building a broken detail path", async () => {
    const { projectCode: _projectCode, ...taskWithoutProject } = task;
    httpMock.get.mockResolvedValueOnce(
      success({
        pageNo: 1,
        pageSize: 10,
        total: 1,
        list: [taskWithoutProject],
      }),
    );

    await expect(getWorkbenchTasksApi()).rejects.toThrow(
      i18n.global.t("workbench.feedback.loadFailed"),
    );
  });

  it("omits a blank project keyword and returns backend counts", async () => {
    httpMock.get.mockResolvedValueOnce(
      success({
        pageNo: 1,
        pageSize: 10,
        total: 1,
        list: [project],
        counts: { all: 8, annotation: 4, quality: 4 },
      }),
    );

    const page = await getWorkbenchProjectsApi({
      keyword: "  ",
      taskType: "QUALITY",
    });

    expect(httpMock.get).toHaveBeenCalledWith(
      "/production/workbench/projects",
      {
        params: { pageNo: 1, pageSize: 10, taskType: "QUALITY" },
        redirectOnNotFound: false,
      },
    );
    expect(page.total).toBe(1);
    expect(page.counts).toEqual({ all: 8, annotation: 4, quality: 4 });
    expect(page.list[0]?.projectCode).toBe("PJ202609260018");
  });

  it("uses the business message when the backend code is not success", async () => {
    httpMock.get.mockResolvedValueOnce({
      data: { code: "4001", message: "工作台暂不可用", data: null },
    });

    await expect(getWorkbenchProjectsApi({ keyword: "点云" })).rejects.toThrow(
      "工作台暂不可用",
    );
    expect(httpMock.get).toHaveBeenCalledWith(
      "/production/workbench/projects",
      {
        params: { pageNo: 1, pageSize: 10, keyword: "点云" },
        redirectOnNotFound: false,
      },
    );
  });

  it("rejects an illegal page instead of falling back to the first page", async () => {
    await expect(getWorkbenchTasksApi({ pageNo: 0 })).rejects.toThrow(
      "工作台分页参数无效",
    );
    expect(httpMock.get).not.toHaveBeenCalled();
  });

  it("follows later pages until the reported total is covered", async () => {
    const loadPage = vi.fn(async (pageNo: number) => ({
      pageNo,
      pageSize: 1,
      total: 2,
      list: pageNo === 1 ? ["first"] : ["second"],
    }));

    await expect(collectWorkbenchPages(loadPage)).resolves.toEqual([
      "first",
      "second",
    ]);
    expect(loadPage).toHaveBeenNthCalledWith(1, 1, 100);
    expect(loadPage).toHaveBeenNthCalledWith(2, 2, 1);
  });

  it("stops when a later page is empty", async () => {
    const loadPage = vi.fn(async (pageNo: number) => ({
      pageNo,
      pageSize: 1,
      total: 3,
      list: pageNo === 1 ? ["only"] : [],
    }));

    await expect(collectWorkbenchPages(loadPage)).resolves.toEqual(["only"]);
    expect(loadPage).toHaveBeenCalledTimes(2);
  });
});

describe("workbench announcements", () => {
  it("returns the first announcement page from the fixed mock order", async () => {
    const page = await getWorkbenchAnnouncementsApi({ pageSize: 1 });
    expect(httpMock.get).not.toHaveBeenCalled();
    expect(page.total).toBe(3);
    expect(page.list).toEqual([
      {
        id: "notice-spec-updated",
        tag: "pinned",
        content: "医学影像项目标注规范已更新，请开始任务前及时查看",
        publishedAt: "2026-09-24",
      },
    ]);
  });
});
