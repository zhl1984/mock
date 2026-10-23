import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyProjectTaskReviewDecision,
  getProjectTaskMockRows,
  getProjectTaskMockDetailName,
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
  it("道路2D列表和详情名称一致，迁移保留顺序、进度、自定义任务及空集合", async () => {
    const code = "PJ202609230001";
    const key = `project-task-mocks:${code}`;
    const expected = [
      "城市道路2D标注任务",
      "城市道路2D审核任务",
      "道路路口2D标注任务",
      "道路路口2D审核任务",
      "道路行人2D标注任务",
      "道路行人2D审核任务",
    ];
    const legacy = (await getProjectTaskMockRows(projectCode)).map((row) => ({
      ...row,
      assigneeName: "林玥",
      processedSamples: 10,
    }));
    legacy.push({ ...legacy[0]!, id: "custom", taskName: "自定义任务" });
    await writeTestMockRecord(key, legacy);
    const rows = await getProjectTaskMockRows(code);
    expect(rows.map((row) => row.taskName)).toEqual([
      ...expected,
      "自定义任务",
    ]);
    expect(rows.map(({ taskName: _name, ...row }) => row)).toEqual(
      legacy.map(({ taskName: _name, ...row }) => row),
    );
    for (const row of rows)
      expect(await getProjectTaskMockDetailName(code, row.id, row.type)).toBe(
        row.taskName,
      );
    expect(await readTestMockRecord(key)).toEqual(rows);
    await writeTestMockRecord(key, []);
    expect(await getProjectTaskMockRows(code)).toEqual([]);
  });
  it("默认数据覆盖标注和审核的全部任务状态", async () => {
    const rows = await getProjectTaskMockRows(projectCode);
    expect(rows.map((row) => `${row.type}:${row.status}`)).toEqual([
      "annotation:completed",
      "review:running",
      "annotation:running",
      "review:pending",
      "annotation:pending",
      "review:completed",
    ]);
  });
  it("审核开始前标注任务已完成且审核任务进行中", async () => {
    const rows = await getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });
  it("审核通过后审核任务完成并在关闭会话后保持状态", async () => {
    await applyProjectTaskReviewDecision(projectCode, "project-task-2", "pass");
    const rows = await getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "completed",
    );
    expect(
      await readTestMockRecord("project-task-mocks:PJ202609220001"),
    ).toEqual(rows);
  });
  it("关闭会话及重建模块后保留任务变更，并与其他项目隔离", async () => {
    await applyProjectTaskReviewDecision(projectCode, "project-task-2", "pass");
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./project-task-mock");
    expect(
      (await reloaded.getProjectTaskMockRows(projectCode)).find(
        (row) => row.id === "project-task-2",
      )?.status,
    ).toBe("completed");
    expect(
      (await reloaded.getProjectTaskMockRows("other")).find(
        (row) => row.id === "project-task-2",
      )?.status,
    ).toBe("running");
  });
  it("迁移旧会话任务且保留有效空列表", async () => {
    sessionStorage.setItem(
      `project-task-mocks:${projectCode}`,
      JSON.stringify([]),
    );
    expect(await getProjectTaskMockRows(projectCode)).toEqual([]);
    sessionStorage.clear();
    expect(await getProjectTaskMockRows(projectCode)).toEqual([]);
  });
  it("损坏的数据和保存失败不会覆盖已保存任务", async () => {
    const key = `project-task-mocks:${projectCode}`;
    await writeTestMockRecord(key, [{ id: "invalid" }]);
    await expect(getProjectTaskMockRows(projectCode)).rejects.toThrow();
    expect(await readTestMockRecord(key)).toEqual([{ id: "invalid" }]);
    await writeTestMockRecord(key, []);
    failMockFileWrites();
    await expect(
      applyProjectTaskReviewDecision(projectCode, "project-task-2", "pass"),
    ).rejects.toThrow("file storage unavailable");
    expect(await getProjectTaskMockRows(projectCode)).toEqual([]);
  });
  it("审核驳回后审核任务保持进行中且对应标注任务恢复进行中", async () => {
    await applyProjectTaskReviewDecision(
      projectCode,
      "project-task-2",
      "reject",
    );
    const rows = await getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "running",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });
  it("标注任务重新提交后变为已完成且审核任务保持进行中", async () => {
    await applyProjectTaskReviewDecision(
      projectCode,
      "project-task-2",
      "reject",
    );
    const { submitProjectAnnotationTask } = await import("./project-task-mock");
    await submitProjectAnnotationTask(projectCode, "project-task-1");
    const rows = await getProjectTaskMockRows(projectCode);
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
  async function createEmbodiedProject(): Promise<string> {
    return (
      await createProjectDesign({
        ...(await getLocalProjectDetail("PJ202609230001"))!,
        projectName: "测试具身智能",
        sceneName: "具身智能",
      })
    ).projectCode;
  }
  it("按项目名称选择具身任务，其他项目仍使用原任务名称", async () => {
    const embodiedCode = await createEmbodiedProject();
    expect(
      (await getProjectTaskMockRows(embodiedCode)).map((row) => row.taskName),
    ).toEqual(expectedNames);
    const other = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "另一个项目",
    });
    expect((await getProjectTaskMockRows(other.projectCode))[0]?.taskName).toBe(
      "医学影像标注任务",
    );
    expect((await getProjectTaskMockRows(projectCode))[0]?.taskName).toBe(
      "医学影像标注任务",
    );
  });
  it("按 ID 迁移旧名称，保留顺序、负责人、进度及未知任务", async () => {
    const embodiedCode = await createEmbodiedProject();
    const legacy = (await getProjectTaskMockRows(projectCode))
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
    const migrated = await getProjectTaskMockRows(embodiedCode);
    expect(migrated.slice(0, 6).map((row) => row.taskName)).toEqual(
      [...expectedNames].reverse(),
    );
    expect(migrated.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      legacy.map(({ taskName: _taskName, ...row }) => row),
    );
    expect(migrated[6]?.taskName).toBe("自定义补充任务");
    expect(await readTestMockRecord(key)).toEqual(migrated);
    sessionStorage.clear();
    expect(await getProjectTaskMockRows(embodiedCode)).toEqual(migrated);
  });
  it("具身项目保留已清空的任务集合", async () => {
    const embodiedCode = await createEmbodiedProject();
    localStorage.setItem(`project-task-mocks:${embodiedCode}`, "[]");
    expect(await getProjectTaskMockRows(embodiedCode)).toEqual([]);
  });
  it("名称迁移写入失败时报错且保留旧任务快照", async () => {
    const embodiedCode = await createEmbodiedProject();
    const key = `project-task-mocks:${embodiedCode}`;
    const original = JSON.stringify(await getProjectTaskMockRows(projectCode));
    localStorage.setItem(key, original);
    failMockFileWrites();
    await expect(getProjectTaskMockRows(embodiedCode)).rejects.toThrow();
    expect(localStorage.getItem(key)).toBe(original);
  });
});
