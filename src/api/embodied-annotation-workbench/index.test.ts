import {
  useMockFileStorage,
  readTestMockRecord,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectDesign } from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import {
  getEmbodiedTask,
  loadEmbodiedEpisode,
  saveEmbodiedEpisode,
  submitEmbodiedEpisode,
} from "./index";
import { validateEpisode } from "./validation";
let context = {
  projectId: "",
  taskId: "project-task-3",
  itemId: "project-sample-1",
};
beforeEach(async () => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  const project = await createProjectDesign({
    ...(await getLocalProjectDetail("PJ202609230001"))!,
    projectName: "测试具身智能",
    sceneName: "具身智能",
    labelTemplate: { name: "测试模板", modelMatch: "no" },
  });
  // 模板读取是迁移后的加载前置条件，使用独立测试文件而非用户样例。
  await writeTestMockRecord("label-template-mocks", [
    { id: "test", name: "测试模板" },
  ]);
  await writeTestMockRecord("label-template-editor:test", {
    name: "测试模板",
    labels: [
      {
        id: "product",
        displayName: "商品",
        exportName: "product",
        color: "#1677ff",
        tool: "rectangle",
        attributes: [],
        keypointAttributes: [],
        constraintMode: "range",
        constraints: {
          length: ["", ""],
          width: ["", ""],
          area: ["", ""],
          points: ["", ""],
        },
      },
    ],
    globalLabels: [],
    modelMatchingEnabled: false,
    modelLabelMatches: [],
  });
  context = {
    ...context,
    projectId: project.projectCode,
    itemId: "project-sample-1",
  };
});
describe("具身智能工作台 mock", () => {
  it("只绑定明确的具身项目标注任务，审核与其他项目不接入", async () => {
    expect(
      (await getEmbodiedTask(context.projectId, "project-task-3"))?.taskName,
    ).toBe("机器人运动轨迹标注任务");
    expect(
      await getEmbodiedTask(context.projectId, "project-task-2"),
    ).toBeNull();
    expect(
      await getEmbodiedTask("PJ202609230001", "project-task-3"),
    ).toBeNull();
  });
  it("保存编辑后重读恢复，其他样本和任务不受影响", async () => {
    const snapshot = await loadEmbodiedEpisode(context);
    snapshot.episode.actions[0]!.description = "机器人抓取校验";
    await saveEmbodiedEpisode(context, snapshot);
    sessionStorage.clear();
    expect(
      (await loadEmbodiedEpisode(context)).episode.actions[0]?.description,
    ).toBe("机器人抓取校验");
    expect(
      (await loadEmbodiedEpisode({ ...context, itemId: "project-sample-2" }))
        .episode.actions[0]?.description,
    ).not.toBe("机器人抓取校验");
    expect(
      (await loadEmbodiedEpisode({ ...context, taskId: "project-task-5" }))
        .episode.actions[0]?.description,
    ).not.toBe("机器人抓取校验");
  });
  it("删除全部动作后恢复空集合，阻止空结果提交", async () => {
    const snapshot = await loadEmbodiedEpisode(context);
    snapshot.episode.actions = [];
    await saveEmbodiedEpisode(context, snapshot);
    expect((await loadEmbodiedEpisode(context)).episode.actions).toEqual([]);
    await expect(submitEmbodiedEpisode(context, snapshot)).rejects.toThrow();
  });
  it("写入失败抛错，原快照保持不变", async () => {
    const snapshot = await loadEmbodiedEpisode(context);
    const saved = await saveEmbodiedEpisode(context, snapshot);
    snapshot.episode.actions[0]!.label = "未保存";
    failMockFileWrites();
    await expect(saveEmbodiedEpisode(context, snapshot)).rejects.toThrow();
    expect((await loadEmbodiedEpisode(context)).episode.actions[0]?.label).toBe(
      saved.episode.actions[0]?.label,
    );
  });
  it("损坏嵌套数据不回填种子，保留原数据供排查", async () => {
    await saveEmbodiedEpisode(context, await loadEmbodiedEpisode(context));
    const key = `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`;
    const raw = (await readTestMockRecord(key)) as {
      episode: { targets: { keyframes: null }[] };
    };
    raw.episode.targets[0].keyframes = null;
    await writeTestMockRecord(key, raw);
    await expect(loadEmbodiedEpisode(context)).rejects.toThrow();
    expect(await readTestMockRecord(key)).toMatchObject({
      episode: { targets: [{ keyframes: null }] },
    });
  });
  it("质量阻断时不提交，通过后持久化锁定状态且拒绝再次编辑", async () => {
    const snapshot = await loadEmbodiedEpisode(context);
    await expect(submitEmbodiedEpisode(context, snapshot)).rejects.toThrow();
    snapshot.episode.actions.forEach((action) => {
      action.description ||= "机器人完成对应动作";
      action.result = "成功";
      action.issues.forEach((issue) => {
        issue.resolved = true;
      });
    });
    const submitted = await submitEmbodiedEpisode(context, snapshot);
    expect(submitted.episode.qualityState).toBe("质检中");
    expect((await loadEmbodiedEpisode(context)).episode.qualityState).toBe(
      "质检中",
    );
    submitted.episode.actions[0]!.label = "越权修改";
    await expect(saveEmbodiedEpisode(context, submitted)).rejects.toThrow();
  });
  it("起止时间超界、重叠及缺失目标产生阻断，排序不误判", async () => {
    const { episode } = await loadEmbodiedEpisode(context);
    episode.actions.forEach((action) => {
      action.issues = [];
    });
    episode.actions[0]!.startMs = -1;
    episode.actions[1]!.startMs = 500;
    episode.actions[2]!.targetIds = ["missing"];
    const issues = validateEpisode(episode);
    expect(
      issues.some(
        (issue) => issue.id.endsWith("-bounds") && issue.level === "error",
      ),
    ).toBe(true);
    expect(
      issues.some(
        (issue) => issue.id.endsWith("-overlap") && issue.level === "error",
      ),
    ).toBe(true);
    expect(
      issues.some(
        (issue) =>
          issue.id.includes("missing-keyframe") && issue.level === "error",
      ),
    ).toBe(true);
  });
  it("拒绝不存在的样本及非具身项目，避免生成无所属的快照", async () => {
    await expect(
      loadEmbodiedEpisode({ ...context, itemId: "project-sample-999" }),
    ).rejects.toThrow();
    await expect(
      loadEmbodiedEpisode({ ...context, projectId: "missing" }),
    ).rejects.toThrow();
  });
});
