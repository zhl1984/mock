import {
  useMockFileStorage,
  readTestMockRecord,
} from "@/test/mock-file-storage";
useMockFileStorage();
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCreatedProjectDesignDetail,
  getProjectDesignRows,
} from "@/api/project-design";
import { EMBODIED_OPEN_PROJECT_CODE } from "@/api/project-design-seed";
import { getProjectTaskMockRows } from "@/views/task-management/project-task-mock";
import {
  getEmbodiedTask,
  loadEmbodiedEpisode,
  saveEmbodiedEpisode,
  submitEmbodiedEpisode,
} from "./index";
import {
  loadEmbodiedTemplate,
  OPEN_EFFECTOR_LABEL_ID,
  OPEN_OBJECT_LABEL_ID,
} from "./template";
import { validateEpisode } from "./validation";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("PJLOCAL9012 开放词表多视角具身项目闭环", () => {
  it("项目列表、任务流转与开放工作台入口完整联通，不破坏 9008 SOP 项目", async () => {
    const rows = await getProjectDesignRows();
    const openProject = rows.find(
      (item) => item.projectCode === EMBODIED_OPEN_PROJECT_CODE,
    );
    expect(openProject?.projectName).toBe("具身智能多视角开放标注");

    const detail = await getCreatedProjectDesignDetail(
      EMBODIED_OPEN_PROJECT_CODE,
    );
    expect(detail?.embodiedMode).toBe("open-vocabulary");
    expect(detail?.labelTemplate).toBeUndefined();

    const taskRows = await getProjectTaskMockRows(EMBODIED_OPEN_PROJECT_CODE);
    expect(taskRows[0]?.taskName).toBe("多视角开放动作分段标注任务");
    expect(taskRows[1]?.taskName).toBe("多视角开放动作分段审核任务");

    const openTask = await getEmbodiedTask(
      EMBODIED_OPEN_PROJECT_CODE,
      "project-task-1",
    );
    expect(openTask?.embodiedMode).toBe("open-vocabulary");
    expect(openTask?.sampleIds).toEqual([
      "project-sample-1",
      "project-sample-2",
      "project-sample-3",
    ]);

    const sopTask = await getEmbodiedTask("PJLOCAL9008", "project-task-1");
    expect(sopTask?.embodiedMode).toBe("sop");
  });

  it("无需闭合标签模板即可加载工作台标配手/物 2D 框工具", async () => {
    const template = await loadEmbodiedTemplate({
      projectId: EMBODIED_OPEN_PROJECT_CODE,
      taskId: "project-task-1",
      itemId: "project-sample-1",
    });
    expect(template.embodiedMode).toBe("open-vocabulary");
    expect(template.labels.map((item) => item.id)).toEqual([
      OPEN_EFFECTOR_LABEL_ID,
      OPEN_OBJECT_LABEL_ID,
    ]);
  });

  it("默认样本携带真实 ALOHA 3视角视频与40点夹爪曲线，并校验开放词表与失败原因规则", async () => {
    const mvSnapshot = await loadEmbodiedEpisode({
      projectId: EMBODIED_OPEN_PROJECT_CODE,
      taskId: "project-task-1",
      itemId: "project-sample-1",
    });
    expect(mvSnapshot.episode.embodiedMode).toBe("open-vocabulary");
    expect(mvSnapshot.episode.cameras?.map((c) => c.url)).toEqual([
      "media/embodied-annotation/aloha-multiview/cam_high.mp4",
      "media/embodied-annotation/aloha-multiview/cam_left_wrist.mp4",
      "media/embodied-annotation/aloha-multiview/cam_right_wrist.mp4",
    ]);
    expect(mvSnapshot.episode.gripperSeries?.length).toBeGreaterThan(30);

    // 失败动作若缺失失败原因应给出错误；无效静止段则跳过语义必填校验。
    const invalidDraft = structuredClone(mvSnapshot.episode);
    const failedAction = invalidDraft.actions[0]!;
    failedAction.qualityStatus = "failed";
    failedAction.failReason = "";
    const skipAction = invalidDraft.actions[1]!;
    skipAction.qualityStatus = "skip";
    skipAction.status = "已跳过";
    skipAction.verb = "";
    skipAction.narration = "";
    const issues = validateEpisode(invalidDraft);
    expect(
      issues.some(
        (item) =>
          item.actionId === failedAction.id && item.field === "failReason",
      ),
    ).toBe(true);
    expect(
      issues.some(
        (item) => item.actionId === skipAction.id && item.level === "error",
      ),
    ).toBe(false);

    // 样本 3 为单视角 Ego4D，仍共享开放词表模式与工作台标配对象框。
    const egoSnapshot = await loadEmbodiedEpisode({
      projectId: EMBODIED_OPEN_PROJECT_CODE,
      taskId: "project-task-1",
      itemId: "project-sample-3",
    });
    expect(egoSnapshot.episode.embodiedMode).toBe("open-vocabulary");
    expect(egoSnapshot.episode.cameras?.length).toBe(1);

    // 修复失败原因并将所有片段确认后可保存并提交锁定。
    mvSnapshot.episode.actions = mvSnapshot.episode.actions.map((item) => ({
      ...item,
      status: item.qualityStatus === "skip" ? "已跳过" : "已完成",
    }));
    const saved = await saveEmbodiedEpisode(
      {
        projectId: EMBODIED_OPEN_PROJECT_CODE,
        taskId: "project-task-1",
        itemId: "project-sample-1",
      },
      mvSnapshot,
    );
    expect(saved.savedAt).not.toBeNull();

    const submitted = await submitEmbodiedEpisode(
      {
        projectId: EMBODIED_OPEN_PROJECT_CODE,
        taskId: "project-task-1",
        itemId: "project-sample-1",
      },
      saved,
    );
    expect(submitted.episode.qualityState).toBe("质检中");
    const persisted = await readTestMockRecord(
      `embodied-annotation:${EMBODIED_OPEN_PROJECT_CODE}:project-task-1:project-sample-1:open-aloha-cups`,
    );
    expect(persisted).toBeTruthy();
  });
});
