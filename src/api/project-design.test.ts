import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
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
  it("首次无文件记录包含可进入工作台的具身智能源码样例", async () => {
    const project = (await getProjectDesignRows()).find(
      (row) => row.projectName === "测试具身智能",
    );
    expect(project?.projectCode).toBe("PJLOCAL9008");
    const api = await import("./project-design");
    expect(
      await api.getCreatedProjectDesignDetail("PJLOCAL9008"),
    ).toMatchObject({
      projectName: "测试具身智能",
      sceneName: "具身智能",
      dataType: "IMAGE",
    });
  });
  it("新增后关闭会话重建模块仍恢复列表及详情", async () => {
    const original = await getProjectDesignRows();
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
    const result = await createProjectDesign(snapshot);
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./project-design");
    expect(await reloaded.getProjectDesignRows()).toHaveLength(
      original.length + 1,
    );
    expect(
      await reloaded.getCreatedProjectDesignDetail(result.projectCode),
    ).toMatchObject(snapshot);
  });
  it("删除全部项目后重开不恢复初始样例", async () => {
    for (const row of await getProjectDesignRows())
      await deleteProjectDesign(row.projectCode);
    sessionStorage.clear();
    expect(await getProjectDesignRows()).toEqual([]);
  });
  it("存储失败不修改已保存列表，损坏数据不回填样例", async () => {
    const original = await getProjectDesignRows();
    failMockFileWrites();
    await expect(deleteProjectDesign(original[0].projectCode)).rejects.toThrow(
      "file storage unavailable",
    );
    expect(await getProjectDesignRows()).toEqual(original);
    vi.restoreAllMocks();
    await writeTestMockRecord("project-design-v1", {});
    await expect(getProjectDesignRows()).rejects.toThrow();
    expect(await readTestMockRecord("project-design-v1")).toEqual({});
  });
});
