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
  getEmbodiedSampleSubmitted,
  loadEmbodiedEpisode,
  saveEmbodiedEpisode,
  submitEmbodiedEpisode,
} from "./index";
import { validateEpisode } from "./validation";
import { embodiedEpisodeMock } from "./seed";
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
  beforeEach(async () => {
    // 已标场景显式写入测试快照，不依赖用户工作台的空白初始数据。
    await writeTestMockRecord(
      `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`,
      { episode: structuredClone(embodiedEpisodeMock), savedAt: null },
    );
  });
  it("任务素材列表为空时不补回默认样本，损坏参数明确报错", async () => {
    const key = `embodied-task-media:${context.projectId}:${context.taskId}`;
    await writeTestMockRecord(key, []);
    expect(
      (await getEmbodiedTask(context.projectId, context.taskId))?.sampleIds,
    ).toEqual([]);
    await expect(loadEmbodiedEpisode(context)).rejects.toThrow();
    await writeTestMockRecord(key, [
      {
        itemId: context.itemId,
        mediaId: "invalid-video",
        url: "/media/bad.mp4",
        durationMs: 1000,
        fps: 0,
        width: 1920,
        height: 1080,
      },
    ]);
    await expect(
      getEmbodiedTask(context.projectId, context.taskId),
    ).rejects.toThrow();
  });

  it("加载并清除旧补充字段，保存也不重新写入且保留其他数据", async () => {
    const snapshot = await loadEmbodiedEpisode(context);
    const action = snapshot.episode.actions[0]!;
    const legacy = {
      ...snapshot,
      savedAt: "2026-10-28T01:00:00.000Z",
      episode: {
        ...snapshot.episode,
        actions: [
          {
            ...action,
            visibility: "清晰",
            confidence: 96,
            inference: "旧推断",
          },
          ...snapshot.episode.actions.slice(1),
        ],
      },
    };
    const key = `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`;
    await writeTestMockRecord(key, legacy);
    const loaded = await loadEmbodiedEpisode(context);
    expect(loaded.savedAt).toBe(legacy.savedAt);
    expect(loaded.episode.actions[0]).toEqual(action);
    const stored = (await readTestMockRecord(key)) as typeof loaded;
    for (const field of ["visibility", "confidence", "inference"]) {
      expect(
        Object.prototype.hasOwnProperty.call(loaded.episode.actions[0]!, field),
      ).toBe(false);
      expect(
        Object.prototype.hasOwnProperty.call(stored.episode.actions[0]!, field),
      ).toBe(false);
    }
    expect(stored.episode.targets).toEqual(legacy.episode.targets);
    const saved = await saveEmbodiedEpisode(context, legacy);
    for (const field of ["visibility", "confidence", "inference"])
      expect(
        Object.prototype.hasOwnProperty.call(saved.episode.actions[0]!, field),
      ).toBe(false);
    expect((await readTestMockRecord(key)) as typeof loaded).toEqual(saved);
  });

  it("未标注的新样本从零开始，任务换素材使用自己的参数及独立结果", async () => {
    const blank = await loadEmbodiedEpisode({
      ...context,
      itemId: "project-sample-2",
    });
    expect(blank.episode.actions).toEqual([]);
    expect(blank.episode.targets).toEqual([]);
    const original = await loadEmbodiedEpisode(context);
    original.episode.taskNote = "原视频答案";
    await saveEmbodiedEpisode(context, original);
    const mediaKey = `embodied-task-media:${context.projectId}:${context.taskId}`;
    await writeTestMockRecord(mediaKey, [
      {
        itemId: "project-sample-1",
        mediaId: "different-video",
        url: "/media/robot-demo.mp4",
        durationMs: 12000,
        fps: 24,
        width: 1280,
        height: 720,
      },
    ]);
    const changed = await loadEmbodiedEpisode(context);
    expect(changed.episode).toMatchObject({
      durationMs: 12000,
      fps: 24,
      resolution: "1280×720",
      video: { mediaId: "different-video", url: "/media/robot-demo.mp4" },
      actions: [],
      targets: [],
    });
    changed.episode.taskNote = "新视频标注";
    await saveEmbodiedEpisode(context, changed);
    expect((await loadEmbodiedEpisode(context)).episode.taskNote).toBe(
      "新视频标注",
    );
    const oldKey = `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`;
    expect(
      ((await readTestMockRecord(oldKey)) as typeof original).episode.taskNote,
    ).toBe("原视频答案");
    await expect(saveEmbodiedEpisode(context, original)).rejects.toThrow();
  });
  it("具身审核任务复用对应标注任务，其他项目不接入", async () => {
    expect(
      (await getEmbodiedTask(context.projectId, "project-task-3"))?.taskName,
    ).toBe("机器人运动轨迹标注任务");
    expect(
      await getEmbodiedTask(context.projectId, "project-task-4"),
    ).toMatchObject({ mode: "review", annotationTaskId: "project-task-3" });
    const review = { ...context, taskId: "project-task-4" };
    expect((await loadEmbodiedEpisode(review)).episode).toEqual(
      (await loadEmbodiedEpisode(context)).episode,
    );
    await expect(
      saveEmbodiedEpisode(review, await loadEmbodiedEpisode(review)),
    ).rejects.toThrow();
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
    expect(await getEmbodiedSampleSubmitted(context)).toBe(false);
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
    expect(await getEmbodiedSampleSubmitted(context)).toBe(true);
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

describe("空白工作台初始化与操作保存", () => {
  it("所有样本首次无标注，首样本保留视频和模板配置", async () => {
    const { loadEmbodiedTemplate } = await import("./template");
    for (const itemId of ["project-sample-1", "project-sample-2"]) {
      const snapshot = await loadEmbodiedEpisode({ ...context, itemId });
      expect(snapshot.episode).toMatchObject({
        actions: [],
        targets: [],
        taskDescription: "",
        taskNote: "",
        globalAttributes: {},
        qualityState: "未提交",
      });
      expect(snapshot.savedAt).toBeNull();
      expect(snapshot.episode.video?.url).toContain(
        "ego-retail-item-grasping.mp4",
      );
      expect(snapshot.episode.durationMs).toBe(8986);
    }
    expect((await loadEmbodiedTemplate(context)).labels[0]?.id).toBe("product");
  });

  it("空白首样本新操作暂存后刷新读取完整答案，再次保存不重置", async () => {
    const blank = await loadEmbodiedEpisode(context);
    expect(blank.episode.actions).toHaveLength(0);
    const action = structuredClone(embodiedEpisodeMock.actions[0]!);
    action.targetIds = [];
    action.events = [];
    action.issues = [];
    action.description = "本次人工新建片段";
    blank.episode.actions = [action];
    blank.episode.taskNote = "用户填写的操作数据";
    const saved = await saveEmbodiedEpisode(context, blank);
    expect(saved.savedAt).not.toBeNull();
    expect((await loadEmbodiedEpisode(context)).episode).toEqual(saved.episode);
    const next = await loadEmbodiedEpisode(context);
    next.episode.actions[0]!.description = "继续编辑后的片段";
    await saveEmbodiedEpisode(context, next);
    expect(
      (await loadEmbodiedEpisode(context)).episode.actions[0]?.description,
    ).toBe("继续编辑后的片段");
  });
});
