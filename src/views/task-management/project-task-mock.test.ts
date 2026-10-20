import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  applyProjectTaskReviewDecision,
  getProjectTaskMockRows,
} from "./project-task-mock";

import { createProjectDesign } from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";

const projectCode = "PJ202609220001";

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("project task mock state", () => {
  it("默认数据覆盖标注和审核的全部任务状态", () => {
    const rows = getProjectTaskMockRows(projectCode);

    expect(rows.map((row) => `${row.type}:${row.status}`)).toEqual([
      "annotation:completed",
      "review:running",
      "annotation:running",
      "review:pending",
      "annotation:pending",
      "review:completed",
    ]);
  });

  it("审核开始前标注任务已完成且审核任务进行中", () => {
    const rows = getProjectTaskMockRows(projectCode);

    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });

  it("审核通过后审核任务完成并在关闭会话后保持状态", () => {
    applyProjectTaskReviewDecision(projectCode, "project-task-2", "pass");

    const rows = getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "completed",
    );
    expect(localStorage.getItem("project-task-mocks:PJ202609220001")).toContain(
      '"status":"completed"',
    );
  });

  it("关闭会话及重建模块后保留任务变更，并与其他项目隔离", async () => {
    applyProjectTaskReviewDecision(projectCode, "project-task-2", "pass");
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./project-task-mock");
    expect(
      reloaded
        .getProjectTaskMockRows(projectCode)
        .find((row) => row.id === "project-task-2")?.status,
    ).toBe("completed");
    expect(
      reloaded
        .getProjectTaskMockRows("other")
        .find((row) => row.id === "project-task-2")?.status,
    ).toBe("running");
  });

  it("迁移旧会话任务且保留有效空列表", () => {
    sessionStorage.setItem(
      `project-task-mocks:${projectCode}`,
      JSON.stringify([]),
    );
    expect(getProjectTaskMockRows(projectCode)).toEqual([]);
    sessionStorage.clear();
    expect(getProjectTaskMockRows(projectCode)).toEqual([]);
  });

  it("损坏的数据和保存失败不会覆盖已保存任务", () => {
    const key = `project-task-mocks:${projectCode}`;
    localStorage.setItem(key, JSON.stringify([{ id: "invalid" }]));
    expect(() => getProjectTaskMockRows(projectCode)).toThrow();
    expect(localStorage.getItem(key)).toBe('[{"id":"invalid"}]');
    localStorage.clear();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    expect(() =>
      applyProjectTaskReviewDecision(projectCode, "project-task-2", "pass"),
    ).toThrow("storage unavailable");
    expect(
      getProjectTaskMockRows(projectCode).find(
        (row) => row.id === "project-task-2",
      )?.status,
    ).toBe("running");
  });

  it("审核驳回后审核任务保持进行中且对应标注任务恢复进行中", () => {
    applyProjectTaskReviewDecision(projectCode, "project-task-2", "reject");

    const rows = getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "running",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });

  it("标注任务重新提交后变为已完成且审核任务保持进行中", async () => {
    applyProjectTaskReviewDecision(projectCode, "project-task-2", "reject");
    const { submitProjectAnnotationTask } = await import("./project-task-mock");

    submitProjectAnnotationTask(projectCode, "project-task-1");

    const rows = getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });
});

describe("测试具身智能任务命名", () => {
  const expectedNames = [
    "机器人抓取动作标注任务",
    "机器人抓取动作审核任务",
    "机器人运动轨迹标注任务",
    "机器人运动轨迹审核任务",
    "机器人交互意图标注任务",
    "机器人交互意图审核任务",
  ];

  /** 通过真实新建 API 建立具身项目，避免把本地递增编号当业务类型。 */
  function createEmbodiedProject(): string {
    return createProjectDesign({
      ...getLocalProjectDetail("PJ202609230001")!,
      projectName: "测试具身智能",
      sceneName: "具身智能",
    }).projectCode;
  }

  it("按项目名称选择具身任务，其他项目仍使用原任务名称", () => {
    const embodiedCode = createEmbodiedProject();
    expect(
      getProjectTaskMockRows(embodiedCode).map((row) => row.taskName),
    ).toEqual(expectedNames);
    const other = createProjectDesign({
      ...getLocalProjectDetail("PJ202609230001")!,
      projectName: "另一个项目",
    });
    expect(getProjectTaskMockRows(other.projectCode)[0]?.taskName).toBe(
      "医学影像标注任务",
    );
    expect(getProjectTaskMockRows(projectCode)[0]?.taskName).toBe(
      "医学影像标注任务",
    );
  });

  it("按 ID 迁移旧名称，保留顺序、负责人、进度及未知任务", () => {
    const embodiedCode = createEmbodiedProject();
    const legacy = getProjectTaskMockRows(projectCode)
      .reverse()
      .map((row) => ({
        ...row,
        assigneeName: "林玥",
        processedSamples: 10,
        rework: true,
      }));
    legacy.push({
      ...legacy[0]!,
      id: "custom-task",
      taskName: "自定义补充任务",
    });
    const key = `project-task-mocks:${embodiedCode}`;
    localStorage.setItem(key, JSON.stringify(legacy));
    const migrated = getProjectTaskMockRows(embodiedCode);
    expect(migrated.slice(0, 6).map((row) => row.taskName)).toEqual(
      [...expectedNames].reverse(),
    );
    expect(migrated.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      legacy.map(({ taskName: _taskName, ...row }) => row),
    );
    expect(migrated[6]?.taskName).toBe("自定义补充任务");
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual(migrated);
    sessionStorage.clear();
    expect(getProjectTaskMockRows(embodiedCode)).toEqual(migrated);
  });

  it("具身项目保留已清空的任务集合", () => {
    const embodiedCode = createEmbodiedProject();
    localStorage.setItem(`project-task-mocks:${embodiedCode}`, "[]");
    expect(getProjectTaskMockRows(embodiedCode)).toEqual([]);
  });

  it("名称迁移写入失败时报错且保留旧任务快照", () => {
    const embodiedCode = createEmbodiedProject();
    const key = `project-task-mocks:${embodiedCode}`;
    const original = JSON.stringify(getProjectTaskMockRows(projectCode));
    localStorage.setItem(key, original);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Full", "QuotaExceededError");
    });
    expect(() => getProjectTaskMockRows(embodiedCode)).toThrow();
    expect(localStorage.getItem(key)).toBe(original);
  });
});
