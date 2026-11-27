import {
  useMockFileStorage,
  writeTestMockRecord,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
import templateFixture from "@/mock/fixtures/label-template-editor-0001-45eb698d.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectDesign } from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import { useEpisodeDraft } from "./useEpisodeDraft";
import { createAnnotatedTestEpisode } from "@/test/embodied-episode";
import {
  getObjectRecordFrames,
  removeObjectRecord,
} from "@/api/embodied-annotation-workbench/object-records";
beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});
/** 创建真实项目与样本上下文，测试使用实际存储 API。 */
async function setup() {
  const project = await createProjectDesign({
    ...(await getLocalProjectDetail("PJ202609230001"))!,
    projectName: "测试具身智能",
    sceneName: "具身智能",
    labelTemplate: { name: "机动车标签模板", modelMatch: "no" },
  });
  await writeTestMockRecord("label-template-mocks", [
    { id: "0001", name: "机动车标签模板" },
  ]);
  await writeTestMockRecord("label-template-editor:0001", templateFixture);
  const context = {
    projectId: project.projectCode,
    taskId: "project-task-3",
    itemId: "project-sample-1",
  };
  const draft = useEpisodeDraft();
  await writeTestMockRecord(
    `embodied-annotation:${context.projectId}:${context.taskId}:${context.itemId}`,
    await createAnnotatedTestEpisode(context),
  );
  await draft.load(context);
  return { draft, context };
}
describe("具身智能草稿编辑", () => {
  it("修改、撤销、重做、保存恢复；新编辑清除重做栈", async () => {
    const { draft, context } = await setup();
    draft.updateAction("action-02", { description: "机械臂操作" });
    expect(draft.dirty.value).toBe(true);
    draft.undo();
    expect(draft.snapshot.value?.episode.actions[1]?.description).not.toBe(
      "机械臂操作",
    );
    draft.redo();
    expect(draft.snapshot.value?.episode.actions[1]?.description).toBe(
      "机械臂操作",
    );
    expect(await draft.save()).toBe(true);
    expect(draft.dirty.value).toBe(false);
    const reopened = useEpisodeDraft();
    await reopened.load(context);
    expect(reopened.snapshot.value?.episode.actions[1]?.description).toBe(
      "机械臂操作",
    );
    draft.undo();
    draft.updateAction("action-02", { description: "新修改" });
    expect(draft.canRedo.value).toBe(false);
  });
  it("文件写入期间的新修改保留为未保存草稿，拒绝重复保存", async () => {
    const { draft } = await setup();
    draft.updateAction("action-02", { description: "已提交保存的版本" });
    const saving = draft.save();
    expect(await draft.save()).toBe(false);
    draft.updateAction("action-02", { description: "请求期间继续编辑" });
    expect(await draft.save()).toBe(false);
    expect(await saving).toBe(true);
    expect(draft.snapshot.value?.episode.actions[1]?.description).toBe(
      "请求期间继续编辑",
    );
    expect(draft.dirty.value).toBe(true);
  });
  it("修改起止边界时限制在有效视频范围，删除全部动作仍能新增", async () => {
    const { draft } = await setup();
    draft.updateAction("action-01", { startMs: -1000, endMs: 99999 });
    expect(draft.snapshot.value?.episode.actions[0]?.startMs).toBe(0);
    expect(draft.snapshot.value?.episode.actions[0]?.endMs).toBe(8986);
    const ids = draft.snapshot.value!.episode.actions.map(
      (action) => action.id,
    );
    ids.forEach(draft.removeAction);
    expect(draft.snapshot.value?.episode.actions).toEqual([]);
    draft.addAction(0);
    expect(draft.snapshot.value?.episode.actions).toHaveLength(1);
  });
  it("保存失败保留当前修改和原保存时间，不允许切换覆盖草稿", async () => {
    const { draft, context } = await setup();
    await draft.save();
    const savedAt = draft.snapshot.value?.savedAt;
    draft.updateAction("action-02", { description: "仍需保存的修改" });
    failMockFileWrites();
    expect(await draft.save()).toBe(false);
    expect(draft.dirty.value).toBe(true);
    expect(draft.snapshot.value?.savedAt).toBe(savedAt);
    expect(await draft.load({ ...context, itemId: "project-sample-2" })).toBe(
      false,
    );
    expect(draft.snapshot.value?.episode.actions[1]?.description).toBe(
      "仍需保存的修改",
    );
  });
  it("阻断提交不改状态，通过后锁定，撤销与编辑均不能改变提交结果", async () => {
    const { draft } = await setup();
    expect(await draft.submit()).toBe(false);
    expect(draft.locked.value).toBe(false);
    draft.change((episode) =>
      episode.actions.forEach((action) => {
        action.description ||= "机器人动作";
        action.result = "成功";
        action.issues.forEach((issue) => {
          issue.resolved = true;
        });
      }),
    );
    draft.change((episode) =>
      episode.targets.forEach((target) => {
        target.attributes = {
          ...target.attributes,
          "package-condition": "intact",
        };
      }),
    );
    expect(await draft.submit()).toBe(true);
    expect(draft.locked.value).toBe(true);
    draft.undo();
    draft.updateAction("action-01", { description: "不能修改" });
    expect(draft.snapshot.value?.episode.actions[0]?.description).not.toBe(
      "不能修改",
    );
    expect(draft.canUndo.value).toBe(false);
  });
});

describe("新版工作台草稿边界", () => {
  it("共享绘框按单条记录删除后可撤销重做、暂存重读且不影响其他片段", async () => {
    const { draft, context } = await setup();
    draft.change((episode) => {
      episode.actions[0]!.endMs = 2100;
    });
    const original = structuredClone(draft.snapshot.value!.episode);
    const targetId = original.targets[0]!.id;
    draft.change((episode) => {
      removeObjectRecord(episode, "action-01", targetId, 36);
    });
    const removed = draft.snapshot.value!.episode;
    expect(
      getObjectRecordFrames(removed.actions[0]!, removed.targets[0]!).map(
        (frame) => frame.frame,
      ),
    ).toEqual([57]);
    expect(
      getObjectRecordFrames(removed.actions[1]!, removed.targets[0]!).map(
        (frame) => frame.frame,
      ),
    ).toEqual([36, 57]);
    draft.undo();
    expect(draft.snapshot.value!.episode).toEqual(original);
    draft.redo();
    expect(await draft.save()).toBe(true);
    const reopened = useEpisodeDraft();
    expect(await reopened.load(context)).toBe(true);
    expect(
      reopened.snapshot.value!.episode.actions[0]!.targetFrameExclusions,
    ).toEqual({ [targetId]: [36] });
    expect(reopened.snapshot.value!.episode.targets[0]!.keyframes).toEqual(
      original.targets[0]!.keyframes,
    );
  });
  it.each(["新增", "拆分", "复制"])(
    "普通 HTTP 缺少原生 UUID 时仍可%s片段并撤销重做",
    async (operation) => {
      const { draft } = await setup();
      const getRandomValues = crypto.getRandomValues.bind(crypto);
      vi.stubGlobal("crypto", { getRandomValues });
      const initial = structuredClone(draft.snapshot.value!.episode.actions);
      const id =
        operation === "新增"
          ? draft.addAfterAction("action-04")
          : operation === "拆分"
            ? draft.splitAction("action-02", 2000)
            : draft.duplicateAction("action-02");
      const actions = draft.snapshot.value!.episode.actions;
      expect(actions).toHaveLength(initial.length + 1);
      expect(new Set(actions.map((action) => action.id)).size).toBe(
        actions.length,
      );
      const created = actions.find((action) => action.id === id)!;
      expect(created.status).toBe("编辑中");
      if (operation === "新增") expect(created.startMs).toBe(5461);
      if (operation === "拆分") expect(created.startMs).toBe(2000);
      if (operation === "复制") {
        const original = initial.find((action) => action.id === "action-02")!;
        expect(created.events).toHaveLength(original.events.length);
        for (const event of created.events)
          expect(original.events.some((item) => item.id === event.id)).toBe(
            false,
          );
      }
      draft.undo();
      expect(draft.snapshot.value!.episode.actions).toEqual(initial);
      draft.redo();
      expect(draft.snapshot.value!.episode.actions).toEqual(actions);
    },
  );

  it("同一字段连续输入合并撤销，恢复暂存也可撤销", async () => {
    const { draft } = await setup();
    const original = draft.snapshot.value!.episode.actions[1]!.description;
    draft.updateAction(
      "action-02",
      { description: "第" },
      "action-02:description",
    );
    draft.updateAction(
      "action-02",
      { description: "第一次编辑" },
      "action-02:description",
    );
    draft.undo();
    expect(draft.snapshot.value!.episode.actions[1]!.description).toBe(
      original,
    );
    expect(draft.canUndo.value).toBe(false);
    draft.redo();
    await draft.save();
    draft.updateAction("action-02", { description: "未保存" });
    draft.restoreSaved();
    expect(draft.snapshot.value!.episode.actions[1]!.description).toBe(
      "第一次编辑",
    );
    draft.undo();
    expect(draft.snapshot.value!.episode.actions[1]!.description).toBe(
      "未保存",
    );
  });
  it("后续片段从结束后1ms创建且不移动紧随片段，视频末尾提示无法创建", async () => {
    const { draft } = await setup();
    const nextStart = draft.snapshot.value!.episode.actions[4]!.startMs;
    const id = draft.addAfterAction("action-04");
    const created = draft.snapshot.value!.episode.actions.find(
      (action) => action.id === id,
    )!;
    expect(created.startMs).toBe(5461);
    expect(draft.snapshot.value!.episode.actions[4]!.startMs).toBe(nextStart);
    expect(draft.addAfterAction("action-06")).toBeUndefined();
  });
  it("按实际帧拆分并支持撤销，允许人工填写冲突边界", async () => {
    const { draft } = await setup();
    const id = draft.splitAction("action-02", 2000);
    expect(
      draft.snapshot.value!.episode.actions.find((action) => action.id === id)
        ?.startMs,
    ).toBe(2000);
    expect(
      draft.snapshot.value!.episode.actions.find(
        (action) => action.id === "action-02",
      )?.endMs,
    ).toBe(2000);
    draft.undo();
    expect(draft.snapshot.value!.episode.actions).toHaveLength(6);
    draft.updateAction("action-02", { startMs: 3000, endMs: 2000 });
    expect(draft.snapshot.value!.episode.actions[1]!.startMs).toBe(3000);
    expect(draft.issues.value.some((issue) => issue.level === "error")).toBe(
      true,
    );
  });
});
