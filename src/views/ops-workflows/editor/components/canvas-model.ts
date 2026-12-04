import { readDirectories, readRoutes } from "./directory-source";
import { platformNodes } from "./platform-workflow";
import type {
  WorkflowGraph,
  WorkflowLink,
  WorkflowNode,
  WorkflowPort,
} from "@/api/ops-workflows";

export interface Point {
  x: number;
  y: number;
}
export const cardWidth = 250;
export const maxCardWidth = 900;

/** Use the same width for cards, viewport fitting and wire anchors. */
export function nodeWidth(node: Pick<WorkflowNode, "width">) {
  return Math.min(maxCardWidth, Math.max(cardWidth, node.width ?? cardWidth));
}
export const headerHeight = 38;
export const portHeight = 24;
export const colors = {
  SAMPLES: "#7ab6ef",
  PAIRED: "#7ab6ef",
  DRAFTS: "#bb9fe5",
  SUBMITTED: "#eab778",
  QC_RESULT: "#79c0ca",
  APPROVED: "#78cb9d",
  REWORK: "#f6a575",
  MAIN_IMAGE: "#85b4cf",
  VECTOR_RESULT: "#93c7bb",
  IMAGE_LABELS: "#d99bbc",
  FILES: "#96b9e2",
  ISSUES: "#eb827d",
  JSON: "#b7a6da",
  PROMPT: "#d8b77e",
  CAPTIONS: "#d99bbc",
  WORKFLOW_START: "#dbad74",
  SEARCH_CONTEXT: "#7ab6ef",
  RERANK_CANDIDATES: "#7ab6ef",
  WORKFLOW_RESULT: "#b7a6da",
  WORKBENCH_DRAFT: "#bb9fe5",
};
export type Kind = keyof typeof colors;
export interface NodeSpec {
  inputs: Record<string, Kind>;
  outputs: Kind[];
  defaults: Record<string, string | number>;
}

/** Production nodes expose typed business artifacts rather than model internals. */
export const drivingCatalog: Record<string, NodeSpec> = {
  DrivingSource: {
    inputs: {},
    outputs: ["SAMPLES"],
    defaults: {
      project: "",
      dataset: "",
      inputVersion: "",
      scenes: "",
      count: 20,
    },
  },
  DrivingPair: {
    inputs: { SAMPLES: "SAMPLES" },
    outputs: ["PAIRED"],
    defaults: {
      sensors: "LiDAR, Camera",
      tolerance: 20,
      calibration: "required",
      missingPolicy: "pause",
      pairFailures: 0,
    },
  },
  DrivingAI: {
    inputs: { PAIRED: "PAIRED" },
    outputs: ["DRAFTS"],
    defaults: {
      model: "",
      classes: "",
      confidence: 0.72,
      retryLimit: 3,
      timeout: 30,
      aiFailures: 3,
    },
  },
  DrivingHuman: {
    inputs: { DRAFTS: "DRAFTS", REWORK: "REWORK", IMAGE_DRAFTS: "DRAFTS" },
    outputs: ["SUBMITTED"],
    defaults: { team: "", labelTemplate: "", batchSize: 50, sla: 8 },
  },
  DrivingQC: {
    inputs: { SUBMITTED: "SUBMITTED" },
    outputs: ["QC_RESULT"],
    defaults: {
      rules: "",
      attributes: "",
      consistency: "required",
      qcFailures: 5,
    },
  },
  DrivingRoute: {
    inputs: { QC_RESULT: "QC_RESULT" },
    outputs: ["APPROVED", "REWORK"],
    defaults: { gate: "allPassed", reworkTeam: "原修正任务" },
  },
  DrivingRelease: {
    inputs: { APPROVED: "APPROVED" },
    outputs: [],
    defaults: {
      target: "",
      formats: "KITTI, nuScenes",
      templateVersion: "v1.0",
      owner: "",
    },
  },
  DatasetFilter: {
    inputs: { SAMPLES: "SAMPLES" },
    outputs: ["SAMPLES"],
    defaults: {
      sampleScope: "all",
      invalidPolicy: "report",
      deduplicate: "checksum",
    },
  },
  DatasetMainImage: {
    inputs: { SAMPLES: "SAMPLES", PAIRED: "PAIRED" },
    outputs: ["MAIN_IMAGE"],
    defaults: { camera: "CAM_FRONT", invalidPolicy: "report" },
  },
  DatasetVector: {
    inputs: { MAIN_IMAGE: "MAIN_IMAGE" },
    outputs: ["VECTOR_RESULT"],
    defaults: {
      vectorModel: "configuredSearch",
      batchSize: 16,
      retryLimit: 2,
      reprocess: "failedOnly",
    },
  },
  DatasetMultimodal: {
    inputs: { MAIN_IMAGE: "MAIN_IMAGE" },
    outputs: ["IMAGE_LABELS"],
    defaults: {
      multimodalModel: "configuredVision",
      promptTemplate: "",
      resultSchema: "structuredJson",
      batchSize: 4,
      retryLimit: 2,
      reprocess: "failedOnly",
    },
  },
  DatasetWriteback: {
    inputs: { VECTOR_RESULT: "VECTOR_RESULT", IMAGE_LABELS: "IMAGE_LABELS" },
    outputs: [],
    defaults: {
      writeTarget: "sourceVersion",
      conflictPolicy: "skipSameVersion",
      invalidPolicy: "report",
    },
  },
  CustomProcessing: { inputs: {}, outputs: [], defaults: {} },
  LocalDirectory: { inputs: {}, outputs: [], defaults: {} },
  RerankValidationSource: {
    inputs: {},
    outputs: ["SAMPLES"],
    defaults: {},
  },
  RerankValidationModel: {
    inputs: { SAMPLES: "SAMPLES" },
    outputs: ["JSON"],
    defaults: { rerankValidationModel: "Qwen3-VL-Reranker-2B" },
  },
  RerankValidationPrompt: {
    inputs: {},
    outputs: ["PROMPT"],
    defaults: {},
  },
  RerankValidationCaption: {
    inputs: { SAMPLES: "SAMPLES", PROMPT: "PROMPT" },
    outputs: ["CAPTIONS"],
    defaults: {},
  },
  RerankValidationOutput: {
    inputs: { JSON: "JSON" },
    outputs: [],
    defaults: {},
  },
};
export const catalog: Record<string, NodeSpec> = {
  ...drivingCatalog,
  ...platformNodes,
};

// Unknown node types from saved graphs retain their parameters and position.
export function specFor(type: string): NodeSpec {
  return Object.prototype.hasOwnProperty.call(catalog, type)
    ? catalog[type]
    : { inputs: {}, outputs: [], defaults: {} };
}

// Widget defaults fill absent fields without rewriting the imported graph.
export function fields(node: WorkflowNode) {
  return { ...specFor(node.type).defaults, ...node.params };
}

// Height mirrors the fixed port rows and variable text widget in the node card.
export function cardHeight(node: WorkflowNode) {
  const spec = nodePorts(node);
  return (
    headerHeight +
    portHeight * Math.max(spec.inputs.length, spec.outputs.length) +
    (isDrivingNode(node.type) ? 72 : 0) +
    Object.keys(fields(node)).reduce(
      (height, key) => height + (key === "text" ? 88 : 30),
      0,
    ) +
    10
  );
}

/** Only the production workflow uses business port labels and fields. */
export function isDrivingNode(type: string) {
  return Object.prototype.hasOwnProperty.call(catalog, type);
}

/** Return port IDs independently of their display names, including directory paths. */
export function nodePorts(node: WorkflowNode): {
  inputs: WorkflowPort[];
  outputs: WorkflowPort[];
} {
  if (node.type === "CustomProcessing" && node.custom) {
    return { inputs: node.custom.inputs, outputs: node.custom.outputs };
  }
  if (node.type === "LocalDirectory") {
    const rows = readDirectories(node.params.directories);
    const routes = readRoutes(node.params.routes);
    return {
      inputs: [],
      outputs: rows
        .filter((row) => routes.includes(row.path))
        .map(({ path }) => ({
          id: path,
          name: path === "." ? "" : path,
          kind: "FILES",
        })),
    };
  }
  const spec = specFor(node.type);
  return {
    inputs: Object.entries(spec.inputs).map(([id, kind]) => ({
      id,
      name: "",
      kind,
      ...(id === "CAPTIONS" &&
        node.type === "WorkflowRerank" && {
          required: node.params.inputType === "text",
        }),
    })),
    outputs: spec.outputs.map((kind) => ({ id: kind, name: "", kind })),
  };
}

/** Read a link against live port declarations so changing type can invalidate existing wires. */
export function isCompatibleLink(graph: WorkflowGraph, link: WorkflowLink) {
  const source = graph.nodes.find((node) => node.id === link.from);
  const target = graph.nodes.find((node) => node.id === link.to);
  if (!source || !target || source === target) return false;
  // Geometry and label mapping requires a model response, not a list of rerank scores.
  if (source.type === "WorkflowRerank" && target.type === "WorkflowMapResult")
    return false;
  const output = nodePorts(source).outputs.find(
    (port) => port.id === link.output,
  );
  const input = nodePorts(target).inputs.find((port) => port.id === link.input);
  return !!input && !!output && input.kind === output.kind;
}

/** Output cards consume a single result, while other cards keep distinct inputs. */
export function connect(
  graph: WorkflowGraph,
  link: WorkflowLink,
): WorkflowGraph | undefined {
  if (!isCompatibleLink(graph, link)) return;
  const singleResult = graph.nodes.some(
    ({ id, type }) => id === link.to && type === "WorkflowOutput",
  );
  return {
    ...graph,
    links: [
      ...graph.links.filter(
        (old) =>
          old.to !== link.to || (!singleResult && old.input !== link.input),
      ),
      link,
    ],
  };
}

/** Retain a visible endpoint on the node if its connected port was removed. */
export function socket(
  node: WorkflowNode,
  key: string,
  output: boolean,
  fallback = false,
): Point | undefined {
  const ports = nodePorts(node);
  const index = (output ? ports.outputs : ports.inputs).findIndex(
    (port) => port.id === key,
  );
  if (index < 0 && !fallback) return;
  return {
    x: node.x + (output ? nodeWidth(node) - 9 : 9),
    y: node.y + headerHeight + (Math.max(0, index) + 0.5) * portHeight,
  };
}

/** Drop only retired built-ins; other old or unknown nodes remain visible as drafts. */
export function removeLegacyNodes(graph: WorkflowGraph): WorkflowGraph {
  const retired = new Set([
    "CheckpointLoaderSimple",
    "CLIPTextEncode",
    "EmptyLatentImage",
    "KSampler",
    "VAEDecode",
    "SaveImage",
    "CLIPLoader",
    "VAELoader",
    "UNETLoader",
    "ModelSamplingAuraFlow",
    "EmptySD3LatentImage",
  ]);
  const removed = new Set(
    graph.nodes.filter((node) => retired.has(node.type)).map((node) => node.id),
  );
  return removed.size
    ? {
        nodes: graph.nodes.filter((node) => !removed.has(node.id)),
        links: graph.links.filter(
          (link) => !removed.has(link.from) && !removed.has(link.to),
        ),
      }
    : graph;
}

// Control points stay horizontal at the sockets even when a wire runs backwards.
export function wire(start: Point, end: Point) {
  const bend = Math.max(48, Math.abs(end.x - start.x) * 0.48);
  return `M ${start.x} ${start.y} C ${start.x + bend} ${start.y}, ${end.x - bend} ${end.y}, ${end.x} ${end.y}`;
}
