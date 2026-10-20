import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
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
  localStorage.clear();
  vi.restoreAllMocks();
});
describe("项目详情局部修改设计 Mock", () => {
  it("按项目保存并在重新读取详情时回显，不覆盖只读配置或其他项目", async () => {
    const original = (await getLocalProjectDetail("PJ202609230001"))!;
    await saveProjectDetailDesignChanges(original.projectCode, {
      ...changes,
      projectName: "不能覆盖",
    } as ProjectDetailChanges);
    expect(await getLocalProjectDetail(original.projectCode)).toMatchObject({
      ...changes,
      projectName: original.projectName,
      projectType: original.projectType,
    });
    expect(await getProjectDetailDesignChanges("PJ202609230002")).toBeNull();
    const loaded = (await getProjectDetailDesignChanges(original.projectCode))!;
    loaded.annotatorUserIds.push(9999);
    expect(
      (await getProjectDetailDesignChanges(original.projectCode))
        ?.annotatorUserIds,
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
    expect(localStorage.length).toBe(0);
    failMockFileWrites();
    await expect(
      saveProjectDetailDesignChanges("project", changes),
    ).rejects.toThrow("file storage unavailable");
  });
  it("保存值在关闭会话后保留并优先于旧会话值", async () => {
    await saveProjectDetailDesignChanges("project", changes);
    sessionStorage.setItem(
      "hkydesign-project-detail:project",
      JSON.stringify({ ...changes, projectDesc: "旧会话" }),
    );
    expect((await getProjectDetailDesignChanges("project"))?.projectDesc).toBe(
      "修改描述",
    );
    sessionStorage.clear();
    expect(await getProjectDetailDesignChanges("project")).toEqual(changes);
  });
  it("仅在本地无记录时迁移旧会话值", async () => {
    sessionStorage.setItem(
      "hkydesign-project-detail:project",
      JSON.stringify(changes),
    );
    expect(await getProjectDetailDesignChanges("project")).toEqual(changes);
    sessionStorage.clear();
    expect(await getProjectDetailDesignChanges("project")).toEqual(changes);
  });
  it("损坏记录或迁移失败向页面抛错，禁止用样例覆盖", async () => {
    const key = "hkydesign-project-detail:PJ202609230001";
    await writeTestMockRecord(key, {});
    await expect(getLocalProjectDetail("PJ202609230001")).rejects.toThrow();
    expect(await readTestMockRecord(key)).toEqual({});
    await writeTestMockRecord(key, changes);
    sessionStorage.setItem(key, JSON.stringify(changes));
    failMockFileWrites();
    await expect(getLocalProjectDetail("PJ202609230001")).rejects.toThrow();
    expect(sessionStorage.getItem(key)).toBe(JSON.stringify(changes));
  });
});
