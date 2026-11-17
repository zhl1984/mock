import {
  useMockFileStorage,
  failMockFileWrites,
  writeTestMockRecord,
  readTestMockRecord,
} from "@/test/mock-file-storage";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createScenarioDesignApi,
  deleteScenarioDesignApi,
} from "@/api/scenario-design";
import {
  getWorkbenchApi,
  getScenarioWorkflowApi,
  createResourceApi,
  assignTaskApi,
  setAssignmentStrategyApi,
  executeResourceApi,
  useTemplateApi,
} from "./index";

useMockFileStorage();

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.resetModules();
});

describe("场景工作台 mock", () => {
  it("旧文件的质检、返工和专家复核统一读为审核，保留标注及其他字段", async () => {
    const original = await getWorkbenchApi(1);
    const types = ["标注", "质检", "返工", "专家复核", "审核"];
    const stored = {
      ...original,
      tasks: original.tasks.map((task, index) => ({
        ...task,
        type: types[index]!,
      })),
    };
    await writeTestMockRecord("scenario-workbench-v1:1", stored);
    const loaded = await getWorkbenchApi(1);
    expect(loaded.tasks.map((task) => task.type)).toEqual([
      "标注",
      "审核",
      "审核",
      "审核",
      "审核",
    ]);
    for (const [index, task] of loaded.tasks.entries())
      expect(task).toEqual({
        ...stored.tasks[index],
        type: index ? "审核" : "标注",
      });
    // 读取兼容不覆盖源文件，也不触及原状态、人员和样本数。
    expect(await readTestMockRecord("scenario-workbench-v1:1")).toEqual(stored);
  });

  it("重新加载后恢复四类新建资源并保持场景隔离", async () => {
    await createResourceApi(1, "assets", {
      name: "持久数据",
      modality: ["Camera"],
      source: "本地来源",
    });
    await createResourceApi(1, "projects", {
      name: "持久项目",
      solution: "4D Tracking",
      owner: "赵敏",
    });
    await createResourceApi(1, "models", {
      name: "持久模型",
      task: "目标检测",
      framework: "PyTorch",
      version: "v1",
    });
    await createResourceApi(1, "evaluations", {
      name: "持久评测",
      model: "持久模型",
      dataset: "持久数据",
      metric: "mAP",
    });
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./index");
    const data = await reloaded.getWorkbenchApi(1);
    expect(data.assets[0]?.name).toBe("持久数据");
    expect(data.projects[0]?.name).toBe("持久项目");
    expect(data.models[0]?.name).toBe("持久模型");
    expect(data.evaluations[0]?.name).toBe("持久评测");
    expect((await reloaded.getWorkbenchApi(2)).assets).toEqual([]);
  });

  it("重新加载后恢复任务分配、策略、部署、运行和模板草稿", async () => {
    await assignTaskApi(1, "t1", "持久团队");
    await setAssignmentStrategyApi(1, "持久策略团队");
    await executeResourceApi(1, "models", "m1");
    await executeResourceApi(1, "workflows", "wf-occupancy");
    await useTemplateApi(1, "solution-3d-detection");
    sessionStorage.clear();
    vi.resetModules();
    const reloaded = await import("./index");
    const data = await reloaded.getWorkbenchApi(1);
    expect(data.tasks[0]?.assignee).toBe("持久团队");
    expect(data.assignmentTeam).toBe("持久策略团队");
    expect(data.models[0]?.deployment).toBe("灰度验证");
    expect(
      data.workflows.find((row) => row.key === "wf-occupancy")?.status,
    ).toBe("running");
    expect(data.workflows[0]?.version).toBe("v0.1");
  });

  it("存储写入失败会拒绝操作且不污染已保存资源", async () => {
    const before = await getWorkbenchApi(1);
    failMockFileWrites();
    await expect(
      createResourceApi(1, "projects", {
        name: "不能保存",
        solution: "4D Tracking",
        owner: "赵敏",
      }),
    ).rejects.toThrow();
    expect(await getWorkbenchApi(1)).toEqual(before);
  });

  it("自动驾驶包含参考六类资源，其他场景为空且不存在的场景失败", async () => {
    const data = await getWorkbenchApi(1);
    expect(data.assets).toHaveLength(4);
    expect(data.projects).toHaveLength(4);
    expect(data.tasks).toHaveLength(5);
    expect(data.models[0]?.name).toBe("PointPillars-WH-City");
    const created = await createScenarioDesignApi({
      name: "空场景",
      description: "",
    });
    expect((await getWorkbenchApi(created.id)).assets).toEqual([]);
    await deleteScenarioDesignApi(created.id);
    await expect(getWorkbenchApi(created.id)).rejects.toThrow();
  });
  it("流程编辑仅允许存在且属于当前场景的流程", async () => {
    expect((await getScenarioWorkflowApi(1, "wf-3d-detection")).name).toBe(
      "3D Detection Production",
    );
    await expect(
      getScenarioWorkflowApi(2, "wf-3d-detection"),
    ).rejects.toThrow();
    await expect(
      getScenarioWorkflowApi(999, "wf-3d-detection"),
    ).rejects.toThrow();
    await expect(getScenarioWorkflowApi(1, "missing")).rejects.toThrow();
  });

  it("查询返回快照，新增项目校验必填并只修改所属场景", async () => {
    const before = await getWorkbenchApi(1);
    before.projects[0]!.name = "污染";
    expect((await getWorkbenchApi(1)).projects[0]?.name).not.toBe("污染");
    await expect(
      createResourceApi(1, "projects", { name: " " }),
    ).rejects.toThrow();
    await createResourceApi(1, "projects", {
      name: " 雨夜验证 ",
      solution: "4D Tracking",
      owner: "赵敏",
    });
    expect((await getWorkbenchApi(1)).projects[0]).toMatchObject({
      name: "雨夜验证",
      progress: 0,
      status: "pending",
    });
    expect((await getWorkbenchApi(2)).projects).toHaveLength(0);
  });
  it("部署、运行与模板使用改变目标资源，分配不覆盖其他任务", async () => {
    await executeResourceApi(1, "models", "m1");
    expect((await getWorkbenchApi(1)).models[0]).toMatchObject({
      deployment: "灰度验证",
      status: "validating",
    });
    await executeResourceApi(1, "workflows", "wf-occupancy");
    expect(
      (await getWorkbenchApi(1)).workflows.find(
        (row) => row.key === "wf-occupancy",
      )?.status,
    ).toBe("running");
    await assignTaskApi(1, "t1", "困难样本组");
    const data = await getWorkbenchApi(1);
    expect(data.tasks[0]?.assignee).toBe("困难样本组");
    expect(data.tasks[1]?.assignee).toBe("高级质检组");
    await setAssignmentStrategyApi(1, "点云一组");
    expect((await getWorkbenchApi(1)).assignmentTeam).toBe("点云一组");
    await useTemplateApi(1, "solution-3d-detection");
    expect((await getWorkbenchApi(1)).workflows[0]).toMatchObject({
      name: "多传感器 3D 目标检测",
      version: "v0.1",
      usageCount: 0,
    });
    await expect(executeResourceApi(1, "models", "missing")).rejects.toThrow();
  });
});
