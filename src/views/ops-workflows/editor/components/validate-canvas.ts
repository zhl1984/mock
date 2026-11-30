import type { WorkflowGraph } from "@/api/ops-workflows";
import {
  fields,
  isCompatibleLink,
  isDrivingNode,
  nodePorts,
} from "./canvas-model";

/** Validate only the nodes the author chose. Saving an incomplete draft is separate. */
export function validateCanvas(graph: WorkflowGraph) {
  const { nodes, links } = graph;
  if (!nodes.length || nodes.some((node) => !isDrivingNode(node.type)))
    return "nodes";
  const inbound = new Map<string, Set<string>>();
  for (const link of links) {
    const inputs = inbound.get(link.to) ?? new Set<string>();
    if (!isCompatibleLink(graph, link) || inputs.has(link.input))
      return "ports";
    inputs.add(link.input);
    inbound.set(link.to, inputs);
  }
  const anyInput = ["DrivingHuman", "DatasetMainImage", "DatasetWriteback"];
  for (const node of nodes) {
    const { inputs, outputs } = nodePorts(node);
    const connected = inbound.get(node.id) ?? new Set<string>();
    if (node.type === "CustomProcessing") {
      const c = node.custom;
      if (
        !c?.name.trim() ||
        !outputs.length ||
        [...inputs, ...outputs].some((port) => !port.name.trim()) ||
        (c.method !== "pending" && !c.target.trim())
      )
        return "fields";
      try {
        const params: unknown = JSON.parse(c.parameters || "{}");
        if (!params || typeof params !== "object" || Array.isArray(params))
          return "fields";
      } catch {
        return "fields";
      }
      if (inputs.some((port) => port.required && !connected.has(port.id)))
        return "input";
    } else {
      if (
        node.type === "LocalDirectory" &&
        (!outputs.length ||
          outputs.some(
            (port) =>
              !links.some(
                (link) => link.from === node.id && link.output === port.id,
              ),
          ))
      )
        return "input";
      const expected =
        node.type === "DrivingHuman"
          ? inputs.filter((port) => port.id !== "REWORK")
          : inputs;
      if (
        expected.length &&
        (anyInput.includes(node.type)
          ? !expected.some((port) => connected.has(port.id))
          : expected.some((port) => !connected.has(port.id)))
      )
        return "input";
      const params = fields(node);
      const optional = ["project", "scenes"];
      if (
        Object.entries(params).some(
          ([key, value]) =>
            !optional.includes(key) &&
            (typeof value === "string"
              ? !value.trim()
              : !Number.isFinite(value) ||
                value < 0 ||
                (["count", "batchSize", "timeout", "sla"].includes(key) &&
                  value < 1) ||
                (key === "confidence" && value > 1)),
        )
      )
        return "fields";
    }
  }
  const forward = new Map<string, string[]>();
  const types = new Map(nodes.map((node) => [node.id, node.type]));
  for (const link of links) {
    // The labeled rework edge is the only business loop allowed.
    if (
      link.output === "REWORK" &&
      link.input === "REWORK" &&
      types.get(link.from) === "DrivingRoute" &&
      types.get(link.to) === "DrivingHuman"
    )
      continue;
    forward.set(link.from, [...(forward.get(link.from) ?? []), link.to]);
  }
  const active = new Set<string>();
  const done = new Set<string>();
  function cyclic(id: string): boolean {
    if (active.has(id)) return true;
    if (done.has(id)) return false;
    active.add(id);
    if ((forward.get(id) ?? []).some(cyclic)) return true;
    active.delete(id);
    done.add(id);
    return false;
  }
  if (nodes.some((node) => cyclic(node.id))) return "cycle";
}
