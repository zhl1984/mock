import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getProjectDesignRows,
  deleteProjectDesign,
  createProjectDesign,
} from "./project-design";
import type { ProjectDetailDisplay } from "@/views/project-management/types";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("项目 mock 保存", () => {
  it("新增后关闭会话重建模块仍恢复列表及详情", async () => {
    const original = getProjectDesignRows();
    const snapshot: Omit<
      ProjectDetailDisplay,
      "projectId" | "projectCode" | "projectStatus"
    > = {
      projectName: "新增",
      projectDesc: "保存描述",
      annotationTypeId: 1,
      deadline: "2027-01-31",
      startDate: "2027-01-01",
      dataCount: 120,
      batchSize: 20,
      iterationEnabled: false,
      ownerUserId: 1,
      sceneId: 1,
      datasetId: 1,
      dataType: "IMAGE",
      annotatorUserIds: [2],
      qualityUserIds: { first: [3] },
      projectType: "image-2d",
      datasetName: "样本",
      labelTemplate: { name: "模版", modelMatch: "yes" },
      qualityPlan: { name: "一级审核", levelCount: 1 },
      memberNames: { 2: "甲", 3: "乙" },
    };
    const result = createProjectDesign(snapshot);
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./project-design");
    expect(reloaded.getProjectDesignRows()).toHaveLength(original.length + 1);
    expect(
      reloaded.getCreatedProjectDesignDetail(result.projectCode),
    ).toMatchObject(snapshot);
  });
  it("删除全部项目后重开不恢复初始样例", () => {
    getProjectDesignRows().forEach((row) =>
      deleteProjectDesign(row.projectCode),
    );
    sessionStorage.clear();
    expect(getProjectDesignRows()).toEqual([]);
  });
  it("存储失败不修改已保存列表，损坏数据不回填样例", () => {
    const original = getProjectDesignRows();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    expect(() => deleteProjectDesign(original[0].projectCode)).toThrow(
      "storage unavailable",
    );
    expect(getProjectDesignRows()).toEqual(original);
    vi.restoreAllMocks();
    localStorage.setItem("project-design-v1", "{}");
    expect(() => getProjectDesignRows()).toThrow();
    expect(localStorage.getItem("project-design-v1")).toBe("{}");
  });
});
