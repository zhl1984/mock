import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getProjectDetailDesignChanges,
  saveProjectDetailDesignChanges,
} from "./project-detail-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import type { ProjectDetailChanges } from "@/views/project-management/types";

const changes: ProjectDetailChanges = {
  startDate: "2026-10-01",
  deadline: "2026-11-01",
  projectDesc: "修改描述",
  annotatorUserIds: [1001, 1002],
  qualityUserIds: { first: [1003, 1004] },
  memberNames: { 1001: "甲", 1002: "乙", 1003: "丙", 1004: "丁" },
};
afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("项目详情局部修改设计 Mock", () => {
  it("按项目保存并在重新读取详情时回显，不覆盖只读配置或其他项目", async () => {
    const original = getLocalProjectDetail("PJ202609230001")!;
    await saveProjectDetailDesignChanges(original.projectCode, {
      ...changes,
      projectName: "不能覆盖",
    } as ProjectDetailChanges);
    expect(getLocalProjectDetail(original.projectCode)).toMatchObject({
      ...changes,
      projectName: original.projectName,
      projectType: original.projectType,
    });
    expect(getProjectDetailDesignChanges("PJ202609230002")).toBeNull();
    const loaded = getProjectDetailDesignChanges(original.projectCode)!;
    loaded.annotatorUserIds.push(9999);
    expect(
      getProjectDetailDesignChanges(original.projectCode)?.annotatorUserIds,
    ).toEqual([1001, 1002]);
  });
  it("拒绝无效、倒序日期和空成员，保存失败不吞掉存储错误", async () => {
    for (const invalid of [
      { ...changes, startDate: "2026-02-30" },
      { ...changes, startDate: "2026-12-01" },
      { ...changes, annotatorUserIds: [], qualityUserIds: {} },
    ])
      await expect(
        saveProjectDetailDesignChanges("project", invalid),
      ).rejects.toBeDefined();
    expect(sessionStorage.length).toBe(0);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    await expect(
      saveProjectDetailDesignChanges("project", changes),
    ).rejects.toThrow("storage unavailable");
  });
  it("损坏的存储不影响原项目快照", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    sessionStorage.setItem("hkydesign-project-detail:PJ202609230001", "{}");
    expect(getLocalProjectDetail("PJ202609230001")?.projectDesc).toBe(
      "医学影像目标检测任务",
    );
    expect(warn).toHaveBeenCalled();
  });
});
