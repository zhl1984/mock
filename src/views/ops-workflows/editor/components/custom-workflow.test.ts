import { describe, expect, it } from "vitest";
import type { WorkflowGraph, WorkflowNode } from "@/api/ops-workflows";
import {
  catalog,
  connect,
  isCompatibleLink,
  socket,
  nodePorts,
} from "./canvas-model";
import { scanDirectory } from "./directory-source";
import { copyWorkflowNode } from "@/api/ops-workflows";
import { validateCanvas } from "./validate-canvas";

const nodes: WorkflowNode[] = [
  {
    id: "a",
    type: "DrivingSource",
    x: 0,
    y: 0,
    params: { dataset: "nuScenes", inputVersion: "v1.0-mini", count: 20 },
  },
  {
    id: "b",
    type: "CustomProcessing",
    x: 300,
    y: 0,
    params: {},
    custom: {
      name: "转换",
      category: "data",
      method: "pending",
      target: "",
      parameters: "{}",
      mapping: "",
      inputs: [
        {
          id: "in-1",
          name: "样本",
          kind: "SAMPLES",
          required: true,
          multiple: true,
        },
      ],
      outputs: [{ id: "out-1", name: "图像", kind: "MAIN_IMAGE" }],
    },
  },
  { id: "c", type: "DatasetVector", x: 600, y: 0, params: {} },
];
const link = { from: "a", output: "SAMPLES", to: "b", input: "in-1" };
const output = { from: "b", output: "out-1", to: "c", input: "MAIN_IMAGE" };

describe("自定义处理节点", () => {
  it("复制节点后端口配置独立", () => {
    const copy = copyWorkflowNode(nodes[1]);
    copy.custom!.inputs[0].name = "副本";
    expect(nodes[1].custom!.inputs[0].name).toBe("样本");
  });

  it("按相对路径统计并生成独立目录端口，取消选择后保留已有连线供校验", () => {
    const result = scanDirectory(
      [
        "demo/samples/CAM_FRONT/a.jpg",
        "demo/samples/LIDAR_TOP/a.bin",
        "demo/info.txt",
      ].map((webkitRelativePath) => ({ webkitRelativePath })),
    );
    expect(result.root).toBe("demo");
    expect(result.rows).toContainEqual({ path: "samples", count: 2 });
    const directory = {
      id: "dir",
      type: "LocalDirectory",
      x: 0,
      y: 0,
      params: {
        root: result.root,
        directories: JSON.stringify(result.rows),
        routes: JSON.stringify(["samples/CAM_FRONT", "samples/LIDAR_TOP"]),
      },
    };
    expect(nodePorts(directory).outputs.map((port) => port.id)).toEqual([
      "samples/CAM_FRONT",
      "samples/LIDAR_TOP",
    ]);
    const next = copyWorkflowNode(nodes[1]);
    next.custom!.inputs[0].kind = "FILES";
    const route = {
      from: "dir",
      output: "samples/CAM_FRONT",
      to: next.id,
      input: "in-1",
    };
    const graph = { nodes: [directory, next], links: [route] };
    expect(isCompatibleLink(graph, route)).toBe(true);
    directory.params.routes = "[]";
    expect(validateCanvas(graph)).toBe("ports");
  });
  it("通过端口 ID 连线，名称变化不影响连线，类型变化会标记无效", () => {
    const graph: WorkflowGraph = { nodes, links: [link] };
    const connected = connect(graph, output)!;
    expect(connected.links).toEqual([link, output]);
    expect(validateCanvas(connected)).toBeUndefined();
    const changed = structuredClone(connected);
    changed.nodes[1].custom!.inputs[0].name = "重命名";
    expect(isCompatibleLink(changed, link)).toBe(true);
    changed.nodes[1].custom!.inputs[0].kind = "IMAGE_LABELS";
    expect(isCompatibleLink(changed, link)).toBe(false);
    expect(validateCanvas(changed)).toBe("ports");
    expect(changed.links).toEqual([link, output]);
    expect(socket(nodes[1], "out-1", true)).toBeDefined();
  });

  it("允许独立预处理流程，并检查自定义必填输入", () => {
    expect(validateCanvas({ nodes: nodes.slice(0, 2), links: [] })).toBe(
      "input",
    );
    expect(
      validateCanvas({ nodes: nodes.slice(0, 2), links: [link] }),
    ).toBeUndefined();
    expect(catalog).not.toHaveProperty("KSampler");
  });
});
