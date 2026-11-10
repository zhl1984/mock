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
  it("医学影像项目在道路2D项目正上方，类型为图像且详情配置独立", async () => {
    const rows = await getProjectDesignRows();
    const index = rows.findIndex((row) => row.projectCode === "PJ202610210001");
    expect(index).toBeGreaterThanOrEqual(0);
    expect(rows[index]).toMatchObject({
      projectName: "医学影像项目",
      annotationTypeId: 1,
      dataCount: 380,
    });
    expect(rows[index + 1]?.projectCode).toBe("PJ202609230001");
    const { getLocalProjectDetail } = await import(
      "@/views/project-management/project-detail-mock"
    );
    expect(await getLocalProjectDetail("PJ202610210001")).toMatchObject({
      projectName: "医学影像项目",
      projectType: "ct-medical-image",
      dataType: "IMAGE",
    });
    const created = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202610210001"))!,
      projectName: "新项目",
    });
    expect(created.projectId).toBeGreaterThan(9009);
  });
  it("道路2D项目迁移旧展示文案且不改其他配置或用户自定义内容", async () => {
    const rows = await getProjectDesignRows();
    const index = rows.findIndex((row) => row.projectCode === "PJ202609230001");
    const legacy = {
      ...rows[index]!,
      projectName: "医学影像项目",
      projectDesc: "医学影像目标检测任务",
    };
    rows[index] = legacy;
    await writeTestMockRecord("project-design-v1", {
      rows,
      createdDetails: [],
      nextId: 9009,
    });
    const renamed = await getProjectDesignRows();
    expect(renamed[index]).toEqual({
      ...legacy,
      projectName: "道路2D项目",
      projectDesc: "城市道路2D图片标注",
    });
    expect(
      renamed.filter((row) => row.projectCode !== legacy.projectCode),
    ).toEqual(rows.filter((row) => row.projectCode !== legacy.projectCode));
    rows[index] = {
      ...legacy,
      projectName: "自定义名称",
      projectDesc: "自定义描述",
    };
    await writeTestMockRecord("project-design-v1", {
      rows,
      createdDetails: [],
      nextId: 9009,
    });
    expect((await getProjectDesignRows())[index]).toEqual(rows[index]);
  });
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
  it("旧项目从历史名称唯一迁移ID，重命名后仍保持绑定", async () => {
    const { embodiedProjectDesignSeed } = await import("./project-design-seed");
    const { getCreatedProjectDesignDetail } = await import("./project-design");
    const project = await createProjectDesign({
      ...embodiedProjectDesignSeed,
      labelTemplate: { name: "机动车标签模板", modelMatch: "yes" },
    });
    await writeTestMockRecord("label-template-mocks", [
      { id: "0001", name: "机动车标签模板" },
    ]);
    await writeTestMockRecord("label-template-editor:0001", {
      name: "具身智能标签模板",
    });
    expect(
      (await getCreatedProjectDesignDetail(project.projectCode))?.labelTemplate,
    ).toMatchObject({ id: "0001" });
    const saved = (await readTestMockRecord("project-design-v1")) as {
      createdDetails: ProjectDetailDisplay[];
    };
    expect(
      saved.createdDetails.find(
        (item) => item.projectCode === project.projectCode,
      )?.labelTemplate,
    ).toMatchObject({ id: "0001" });
    await writeTestMockRecord("label-template-mocks", [
      { id: "0001", name: "再次重命名" },
    ]);
    expect(
      (await getCreatedProjectDesignDetail(project.projectCode))?.labelTemplate,
    ).toMatchObject({ id: "0001" });
  });

  it("旧名称重名时不猜测ID；当前名称唯一匹配时迁移一次", async () => {
    const { embodiedProjectDesignSeed } = await import("./project-design-seed");
    const { getCreatedProjectDesignDetail } = await import("./project-design");
    const project = await createProjectDesign({
      ...embodiedProjectDesignSeed,
      labelTemplate: { name: "相同名称", modelMatch: "yes" },
    });
    await writeTestMockRecord("label-template-mocks", [
      { id: "0001", name: "相同名称" },
      { id: "0002", name: "相同名称" },
    ]);
    expect(
      (await getCreatedProjectDesignDetail(project.projectCode))?.labelTemplate
        ?.id,
    ).toBeUndefined();
    await writeTestMockRecord("label-template-mocks", [
      { id: "0001", name: "旧名称" },
    ]);
    await writeTestMockRecord("label-template-editor:0001", {
      name: "相同名称",
    });
    expect(
      (await getCreatedProjectDesignDetail(project.projectCode))?.labelTemplate
        ?.id,
    ).toBe("0001");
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
      labelTemplate: { name: "模板", modelMatch: "yes" },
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
