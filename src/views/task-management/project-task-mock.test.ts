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
  getProjectTaskMockDetailName,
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
  it("具身保留业务名称，新建普通项目按项目名命名，历史项目保持不变", async () => {
    const embodiedCode = await createEmbodiedProject();
    expect(
      (await getProjectTaskMockRows(embodiedCode)).map((row) => row.taskName),
    ).toEqual(expectedNames);
    const other = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "另一个项目",
    });
    expect((await getProjectTaskMockRows(other.projectCode))[0]?.taskName).toBe(
      "另一个项目·第1批标注任务",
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

describe("新建项目任务名称关联", () => {
  it("任务名称来自项目名，六条任务状态和数量保持，详情使用对应行名称", async () => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "测试VLA",
    });
    const original = await getProjectTaskMockRows(projectCode);
    const rows = await getProjectTaskMockRows(project.projectCode);
    expect(rows.map((row) => row.taskName)).toEqual([
      "测试VLA·第1批标注任务",
      "测试VLA·第1批审核任务",
      "测试VLA·第2批标注任务",
      "测试VLA·第2批审核任务",
      "测试VLA·第3批标注任务",
      "测试VLA·第3批审核任务",
    ]);
    expect(rows.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      original.map(({ taskName: _taskName, ...row }) => row),
    );
    for (const row of rows) {
      expect(
        await getProjectTaskMockDetailName(
          project.projectCode,
          row.id,
          row.type,
        ),
      ).toBe(row.taskName);
    }
    expect(
      await readTestMockRecord(`project-task-mocks:${project.projectCode}`),
    ).toEqual(rows);
  });

  it("旧默认名称仅按原任务ID迁移，保留自定义名称、顺序及进度", async () => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "新零售",
    });
    const rows = (await getProjectTaskMockRows(projectCode)).reverse();
    rows[0]!.taskName = "人工指定审核任务";
    rows[1]!.processedSamples = 7;
    const key = `project-task-mocks:${project.projectCode}`;
    await writeTestMockRecord(key, rows);
    const renamed = await getProjectTaskMockRows(project.projectCode);
    expect(renamed[0]?.taskName).toBe("人工指定审核任务");
    expect(renamed[1]?.taskName).toBe("新零售·第3批标注任务");
    expect(renamed.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      rows.map(({ taskName: _taskName, ...row }) => row),
    );
    expect(
      await getProjectTaskMockDetailName(
        project.projectCode,
        rows[0]!.id,
        "review",
      ),
    ).toBe("人工指定审核任务");
    expect(await readTestMockRecord(key)).toEqual(renamed);
  });

  it("非新建项目的详情也与列表同名，未知任务或类型不匹配报错", async () => {
    const rows = await getProjectTaskMockRows(projectCode);
    for (const row of rows)
      expect(
        await getProjectTaskMockDetailName(projectCode, row.id, row.type),
      ).toBe(row.taskName);
    await expect(
      getProjectTaskMockDetailName(projectCode, "missing", "annotation"),
    ).rejects.toThrow();
    await expect(
      getProjectTaskMockDetailName(projectCode, "project-task-1", "review"),
    ).rejects.toThrow();
  });

  it("普通项目空集合不重建，迁移保存失败时保留原记录", async () => {
    const project = await createProjectDesign({
      ...(await getLocalProjectDetail("PJ202609230001"))!,
      projectName: "隔离项目",
    });
    const key = `project-task-mocks:${project.projectCode}`;
    await writeTestMockRecord(key, []);
    expect(await getProjectTaskMockRows(project.projectCode)).toEqual([]);
    const original = await getProjectTaskMockRows(projectCode);
    await writeTestMockRecord(key, original);
    failMockFileWrites();
    await expect(getProjectTaskMockRows(project.projectCode)).rejects.toThrow();
    expect(await readTestMockRecord(key)).toEqual(original);
  });
});

describe("内置非医疗项目任务名称关联", () => {
  it.each([
    ["PJ202609230002", "城市点云项目"],
    ["PJ202609230003", "客服文本项目"],
    ["PJ202609230004", "大模型评测项目"],
    ["PJ202609230005", "视频分析项目"],
    ["PJ202609230006", "图片采集项目"],
    ["PJ202609230007", "智能问答项目"],
  ])("%s 无新建详情时仍按列表项目名命名并关联全部详情", async (code, name) => {
    const original = await getProjectTaskMockRows(projectCode);
    const rows = await getProjectTaskMockRows(code);
    expect(rows.map((row) => row.taskName)).toEqual([
      `${name}·第1批标注任务`,
      `${name}·第1批审核任务`,
      `${name}·第2批标注任务`,
      `${name}·第2批审核任务`,
      `${name}·第3批标注任务`,
      `${name}·第3批审核任务`,
    ]);
    expect(rows.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      original.map(({ taskName: _taskName, ...row }) => row),
    );
    for (const row of rows) {
      expect(await getProjectTaskMockDetailName(code, row.id, row.type)).toBe(
        row.taskName,
      );
    }
    expect(await readTestMockRecord(`project-task-mocks:${code}`)).toEqual(
      rows,
    );
  });

  it("迁移已保存医疗默认名，保留自定义名、未知任务、顺序和进度", async () => {
    const code = "PJ202609230002";
    const key = `project-task-mocks:${code}`;
    const original = (await getProjectTaskMockRows(projectCode)).reverse();
    original[0]!.taskName = "人工指定点云审核任务";
    original[1]!.processedSamples = 7;
    original[1]!.assigneeName = "林玥";
    original.push({ ...original[0]!, id: "custom-task", taskName: "补充任务" });
    await writeTestMockRecord(key, original);
    const renamed = await getProjectTaskMockRows(code);
    expect(renamed.map((row) => row.taskName)).toEqual([
      "人工指定点云审核任务",
      "城市点云项目·第3批标注任务",
      "城市点云项目·第2批审核任务",
      "城市点云项目·第2批标注任务",
      "城市点云项目·第1批审核任务",
      "城市点云项目·第1批标注任务",
      "补充任务",
    ]);
    expect(renamed.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      original.map(({ taskName: _taskName, ...row }) => row),
    );
    expect(await readTestMockRecord(key)).toEqual(renamed);
    expect(await getProjectTaskMockRows(code)).toEqual(renamed);
  });

  it("医疗样例仍保留原名，内置项目空列表不重建且保存失败不覆盖旧值", async () => {
    expect((await getProjectTaskMockRows("PJ202609230001"))[0]?.taskName).toBe(
      "医学影像标注任务",
    );
    const code = "PJ202609230003";
    const key = `project-task-mocks:${code}`;
    await writeTestMockRecord(key, []);
    expect(await getProjectTaskMockRows(code)).toEqual([]);
    const original = await getProjectTaskMockRows(projectCode);
    await writeTestMockRecord(key, original);
    failMockFileWrites();
    await expect(getProjectTaskMockRows(code)).rejects.toThrow();
    expect(await readTestMockRecord(key)).toEqual(original);
  });
});

describe("任务管理独立项目列表名称关联", () => {
  it.each([
    ["PJ202609220002", "城市点云项目"],
    ["PJ202609220003", "客服文本项目"],
    ["PJ202609220004", "大模型评测项目"],
    ["PJ202609220005", "语音采集项目"],
    ["PJ202609220006", "图片采集项目"],
    ["PJ202609220007", "智能问答项目"],
  ])("%s 独立编号按任务管理项目名称生成任务并关联详情", async (code, name) => {
    const original = await getProjectTaskMockRows(projectCode);
    const rows = await getProjectTaskMockRows(code);
    expect(rows.map((row) => row.taskName)).toEqual([
      `${name}·第1批标注任务`,
      `${name}·第1批审核任务`,
      `${name}·第2批标注任务`,
      `${name}·第2批审核任务`,
      `${name}·第3批标注任务`,
      `${name}·第3批审核任务`,
    ]);
    expect(rows.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      original.map(({ taskName: _taskName, ...row }) => row),
    );
    for (const row of rows) {
      expect(await getProjectTaskMockDetailName(code, row.id, row.type)).toBe(
        row.taskName,
      );
    }
    expect(await readTestMockRecord(`project-task-mocks:${code}`)).toEqual(
      rows,
    );
  });
  it("旧医疗默认名迁移后保留自定义名称和全部进度", async () => {
    const key = "project-task-mocks:PJ202609220003";
    const original = await getProjectTaskMockRows(projectCode);
    original[0]!.taskName = "客服专项标注任务";
    original[1]!.processedSamples = 5;
    await writeTestMockRecord(key, original);
    const rows = await getProjectTaskMockRows("PJ202609220003");
    expect(rows[0]?.taskName).toBe("客服专项标注任务");
    expect(rows[1]?.taskName).toBe("客服文本项目·第1批审核任务");
    expect(rows.map(({ taskName: _taskName, ...row }) => row)).toEqual(
      original.map(({ taskName: _taskName, ...row }) => row),
    );
    expect(await readTestMockRecord(key)).toEqual(rows);
  });
});
