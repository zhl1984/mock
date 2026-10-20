import {
  useMockFileStorage,
  failMockFileWrites,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectDesign } from "@/api/project-design";
import { getLocalProjectDetail } from "@/views/project-management/project-detail-mock";
import { useEpisodeDraft } from "./useEpisodeDraft";
beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});
/** 创建真实项目与样本上下文，测试使用实际存储 API。 */
async function setup() {
  const project = await createProjectDesign({
    ...(await getLocalProjectDetail("PJ202609230001"))!,
    projectName: "测试具身智能",
    sceneName: "具身智能",
  });
  const context = {
    projectId: project.projectCode,
    taskId: "project-task-3",
    itemId: "project-sample-1",
  };
  const draft = useEpisodeDraft();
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
