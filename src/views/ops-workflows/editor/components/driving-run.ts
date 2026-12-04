import type { WorkflowGraph } from "@/api/ops-workflows";

// This demo uses a single production chain and one explicit per-sample return path.
export const drivingTypes = [
  "DrivingSource",
  "DrivingPair",
  "DrivingAI",
  "DrivingHuman",
  "DrivingQC",
  "DrivingRoute",
  "DrivingRelease",
] as const;
const ports = [
  "SAMPLES",
  "PAIRED",
  "DRAFTS",
  "SUBMITTED",
  "QC_RESULT",
  "APPROVED",
  "REWORK",
];
export type DrivingType = (typeof drivingTypes)[number];
export type RunStage =
  | "pair"
  | "pairBlocked"
  | "retry"
  | "human"
  | "rework"
  | "ready"
  | "released";
type Config = Record<string, string | number>;
export type DrivingRun = {
  id: string;
  stage: RunStage;
  graph: WorkflowGraph;
  total: number;
  paired: number;
  draftCount: number;
  passed: number;
  checked: number;
  failures: string[];
  issues: string[];
  recheck: string[];
  release?: {
    version: string;
    count: number;
    project: string;
    dataset: string;
    inputVersion: string;
    templateVersion: string;
    target: string;
    formats: string;
  };
};

/** Retrieve the node configuration from the current graph or the frozen run. */
export function drivingParams(graph: WorkflowGraph, type: DrivingType): Config {
  return graph.nodes.find((node) => node.type === type)?.params ?? {};
}

/** Check the graph independently of node positions and user-generated node IDs. */
export function validateDrivingGraph(graph: WorkflowGraph) {
  const nodes = drivingTypes.map((type) =>
    graph.nodes.find((node) => node.type === type),
  );
  if (
    nodes.some((n) => !n) ||
    drivingTypes.some(
      (type) => graph.nodes.filter((node) => node.type === type).length !== 1,
    )
  )
    return "nodes";
  const pairs = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [5, 3],
  ];
  if (
    !pairs.every(([from, to], index) =>
      graph.links.some(
        (link) =>
          link.to === nodes[to]?.id &&
          link.input === ports[index] &&
          (index === 0 ||
            (link.from === nodes[from]?.id && link.output === ports[index])),
      ),
    )
  )
    return "links";
  const configs = nodes.map((node) => node!.params);
  const [source, pair, ai, human, qc, route, release] = configs;
  const required = [
    ["project", "dataset", "inputVersion"],
    ["sensors", "calibration", "missingPolicy"],
    ["model", "classes"],
    ["team", "labelTemplate"],
    ["rules", "attributes", "consistency"],
    ["gate", "reworkTeam"],
    ["target", "formats", "templateVersion", "owner"],
  ];
  if (
    !required.every((keys, index) =>
      keys.every(
        (key) =>
          typeof configs[index][key] === "string" &&
          String(configs[index][key]).trim(),
      ),
    )
  )
    return "fields";
  const count = Number(source.count);
  if (
    ![
      [source.count, 1, 10000],
      [pair.tolerance, 0, 1000],
      [pair.pairFailures, 0, count],
      [ai.aiFailures, 0, count],
      [ai.retryLimit, 1, 10],
      [ai.timeout, 1, 1440],
      [human.batchSize, 1, 10000],
      [human.sla, 1, 168],
      [qc.qcFailures, 0, count],
    ].every(
      ([value, min, max]) =>
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= Number(min) &&
        value <= Number(max),
    )
  )
    return "fields";
  if (
    typeof ai.confidence !== "number" ||
    !(ai.confidence >= 0 && ai.confidence <= 1) ||
    pair.missingPolicy !== "pause" ||
    route.gate !== "allPassed" ||
    !["required", "optional"].includes(String(pair.calibration)) ||
    !["required", "optional"].includes(String(qc.consistency)) ||
    !String(release.formats)
      .split(",")
      .every((format) =>
        ["KITTI", "nuScenes", "JSONL", "Waymo"].includes(format.trim()),
      )
  )
    return "fields";
}

/** Copy the editable graph so later changes do not alter an in-flight run. */
export function startRun(graph: WorkflowGraph, id: string): DrivingRun {
  return {
    id,
    stage: "pair",
    total: Number(drivingParams(graph, "DrivingSource").count),
    graph: {
      nodes: graph.nodes.map((node) => ({
        ...node,
        params: { ...node.params },
      })),
      links: graph.links.map((link) => ({ ...link })),
    },
    paired: 0,
    draftCount: 0,
    passed: 0,
    checked: 0,
    failures: [],
    issues: [],
    recheck: [],
  };
}

/** Stable sample IDs allow retries and rechecks to show exactly what they touch. */
function sampleIds(count: number, start = 1) {
  return Array.from(
    { length: count },
    (_, i) => `S-${String(i + start).padStart(4, "0")}`,
  );
}

/** Advance only the pending Mock action; publication is idempotent for this run. */
export function advanceRun(run: DrivingRun): DrivingRun {
  const { graph, total } = run;
  switch (run.stage) {
    case "pair": {
      const failures = sampleIds(
        Number(drivingParams(graph, "DrivingPair").pairFailures),
      );
      if (failures.length)
        return {
          ...run,
          stage: "pairBlocked",
          failures,
          paired: total - failures.length,
        };
      return advanceRun({ ...run, stage: "pairBlocked" });
    }
    case "pairBlocked": {
      // The retry assumes missing inputs have been corrected in this demonstration.
      const failures = sampleIds(
        Number(drivingParams(graph, "DrivingAI").aiFailures),
      );
      return {
        ...run,
        paired: total,
        draftCount: total - failures.length,
        failures,
        stage: failures.length ? "retry" : "human",
      };
    }
    case "retry":
      return {
        ...run,
        stage: "human",
        draftCount: run.draftCount + run.failures.length,
        failures: [],
      };
    case "human": {
      const issues = sampleIds(
        Number(drivingParams(graph, "DrivingQC").qcFailures),
      );
      return {
        ...run,
        stage: issues.length ? "rework" : "ready",
        passed: total - issues.length,
        checked: total,
        issues,
      };
    }
    case "rework":
      return {
        ...run,
        stage: "ready",
        checked: run.issues.length,
        passed: run.passed + run.issues.length,
        recheck: run.issues,
        issues: [],
      };
    case "ready": {
      const source = drivingParams(graph, "DrivingSource");
      const output = drivingParams(graph, "DrivingRelease");
      return {
        ...run,
        stage: "released",
        release: {
          version: `${run.id}-V1`,
          count: run.passed,
          project: String(source.project),
          dataset: String(source.dataset),
          inputVersion: String(source.inputVersion),
          templateVersion: String(output.templateVersion),
          target: String(output.target),
          formats: String(output.formats),
        },
      };
    }
    case "released":
      return run;
  }
}
