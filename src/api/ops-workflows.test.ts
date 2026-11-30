import { describe, expect, it } from "vitest";
import { reactive } from "vue";
import { useMockFileStorage } from "@/test/mock-file-storage";
import {
  deleteWorkflow,
  getWorkflow,
  saveWorkflow,
  setWorkflowEnabled,
} from "./ops-workflows";
import type { WorkflowGraph } from "./ops-workflows";

useMockFileStorage();
describe("运维工作流", () => {
  it("保存并重新读取新编排画布的类型、节点及连线", async () => {
    const graph: WorkflowGraph = {
      editor: "node-config",
      nodes: [
        { id: "1", type: "manual", x: 28, y: 26, params: {} },
        {
          id: "2",
          type: "dataset",
          x: 325,
          y: 26,
          params: { 读取范围: "指定数据集" },
          bindings: {
            sources: {},
            literals: {},
            resources: {},
            datasets: ["920011"],
          },
        },
        {
          id: "3",
          type: "model",
          x: 622,
          y: 26,
          params: { model: "model-1" },
          bindings: {
            sources: { prompt: "resource", query: "literal" },
            literals: { query: "测试查询" },
            resources: { prompt: "000001" },
          },
        },
      ],
      links: [{ from: "1", output: "start", to: "2", input: "start" }],
    };
    const saved = await saveWorkflow({
      name: "新画布",
      description: "",
      creator: "创建人",
      graph,
    });
    expect((await getWorkflow(saved.id))?.graph).toEqual(graph);
  });
  it("编辑保存恢复节点与连线，并保留原创建信息和启用状态", async () => {
    const graph = reactive<WorkflowGraph>({
      nodes: [
        { id: "1", type: "VAEDecode", x: 5, y: 10, params: {} },
        {
          id: "2",
          type: "SaveImage",
          x: 320,
          y: 10,
          params: { filename_prefix: "demo" },
        },
      ],
      links: [{ from: "1", output: "IMAGE", to: "2", input: "images" }],
    });
    const draft = { name: "样图", description: "", creator: "创建人", graph };
    const record = await saveWorkflow(draft);
    expect(record.enabled).toBe(false);
    await setWorkflowEnabled(record.id, true);
    graph.nodes[1]!.x = 555;
    graph.nodes[1]!.width = 420;
    graph.nodes[1]!.height = 360;
    graph.nodes[1]!.params.filename_prefix = "result";
    await saveWorkflow({ ...draft, id: record.id, creator: "编辑人" });
    expect(await getWorkflow(record.id)).toEqual({
      ...record,
      graph,
      enabled: true,
    });
    await deleteWorkflow(record.id);
    expect(await getWorkflow(record.id)).toBeNull();
    await expect(saveWorkflow({ ...draft, id: record.id })).rejects.toThrow();
  });
});
