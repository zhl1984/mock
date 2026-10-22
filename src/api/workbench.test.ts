import { describe, expect, it } from "vitest";

import {
  getWorkbenchAnnouncementsApi,
  getWorkbenchOverviewApi,
  getWorkbenchProjectsApi,
  getWorkbenchTasksApi,
} from "./workbench";

describe("workbench backend mock", () => {
  it("returns overview counts in backend fields", async () => {
    await expect(getWorkbenchOverviewApi()).resolves.toEqual({
      projectCount: 6,
      taskCount: 22,
      annotationCount: 486,
      qualityCount: 124,
      todayAnnotationCount: 48,
      todayQualityCount: 20,
    });
  });

  it("filters tasks by type and pages without dropping null-capable fields", async () => {
    const quality = await getWorkbenchTasksApi({
      taskType: "QUALITY",
    });
    expect(quality.total).toBe(1);
    expect(quality.list[0]?.taskType).toBe("QUALITY");
    expect(quality.list[0]?.endAt).toBe("2026-10-20T00:00:00.000");

    const first = await getWorkbenchTasksApi({ pageSize: 1 });
    expect(first.list).toHaveLength(1);
    expect(first.total).toBe(4);
    expect(first.list[0]?.taskId).toBe(1002);
  });

  it("keeps project counts independent of task type and ignores a blank keyword", async () => {
    const page = await getWorkbenchProjectsApi({
      keyword: "  ",
      taskType: "QUALITY",
    });
    expect(page.total).toBe(4);
    expect(page.list.every((item) => item.taskType === "QUALITY")).toBe(true);
    expect(page.counts).toEqual({ all: 8, annotation: 4, quality: 4 });

    const searched = await getWorkbenchProjectsApi({ keyword: "点云" });
    expect(searched.list.map((item) => item.projectCode)).toEqual([
      "PJ202609260018",
    ]);
    expect(searched.counts).toEqual({ all: 1, annotation: 0, quality: 1 });
  });

  it("returns the first announcement page from the fixed mock order", async () => {
    const page = await getWorkbenchAnnouncementsApi({ pageSize: 1 });
    expect(page.total).toBe(5);
    expect(page.list).toEqual([
      {
        id: "notice-spec-updated",
        pinned: true,
        content: "医学影像项目标注规范已更新，请开始任务前及时查看",
        publishedAt: "2026-09-22",
      },
    ]);
  });

  it("rejects an illegal page instead of falling back to the first page", async () => {
    await expect(getWorkbenchTasksApi({ pageNo: 0 })).rejects.toThrow(
      "工作台分页参数无效",
    );
  });
});
