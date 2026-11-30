import { describe, expect, it } from "vitest";
import type { WorkflowGraph } from "@/api/ops-workflows";
import fixture from "../../../../../mock/data/ops-workflows-v1.json";
import { validateDrivingGraph, startRun, advanceRun } from "./driving-run";

// Creating workflows prepends list rows, so the fixture must use its stable identity.
const seed = fixture.find(({ id }) => id === "WF-1001")!.graph;
const graph: WorkflowGraph = {
  links: seed.links,
  nodes: seed.nodes.map((node) => ({
    ...node,
    params: Object.fromEntries(
      Object.entries(node.params).filter(([, value]) => value !== undefined),
    ),
  })),
};

describe("自动驾驶演练", () => {
  it("拒绝断开的返工链和无效配置", () => {
    expect(validateDrivingGraph(graph)).toBeUndefined();
    expect(
      validateDrivingGraph({
        ...graph,
        links: graph.links.filter((link) => link.output !== "REWORK"),
      }),
    ).toBeDefined();
    expect(
      validateDrivingGraph({
        ...graph,
        nodes: graph.nodes.map((n) => ({
          ...n,
          params: { ...n.params, count: 0 },
        })),
      }),
    ).toBeDefined();
  });

  it("固定运行快照，仅重试失败样本和复检返工样本，且只发布一次", () => {
    const batch: WorkflowGraph = {
      ...graph,
      nodes: graph.nodes.map((node) =>
        node.type === "DrivingSource"
          ? { ...node, params: { ...node.params, count: 100 } }
          : node,
      ),
    };
    let run = startRun(batch, "MOCK-01");
    run = advanceRun(run);
    expect(run.stage).toBe("retry");
    expect(run.failures).toHaveLength(3);
    expect(run.draftCount).toBe(97);
    run = advanceRun(run);
    expect(run.draftCount).toBe(100);
    run = advanceRun(run);
    expect(run.passed).toBe(95);
    expect(run.issues).toHaveLength(5);
    expect(run.stage).toBe("rework");
    expect(run.release).toBeUndefined();
    run = advanceRun(run);
    expect(run.checked).toBe(5);
    expect(run.passed).toBe(100);
    expect(run.stage).toBe("ready");
    run = advanceRun(run);
    expect(run.release?.count).toBe(100);
    expect(advanceRun(run)).toBe(run);
  });
});
