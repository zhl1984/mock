import type { WorkflowGraph, WorkflowNode } from "@/api/ops-workflows";
import {
  projectImageDesigners,
  projectReviewModes,
} from "@/api/llm-image-project/workbench-binding";
import type { PromptTemplate } from "@/api/prompt-templates";
import type { NodeSpec } from "./canvas-model";

export const platformNodes = {
  WorkflowProject: {
    category: "trigger",
    inputs: {},
    outputs: ["WORKFLOW_START"],
    defaults: { trialCount: "10" },
  },
  WorkflowManual: {
    category: "trigger",
    inputs: {},
    outputs: ["WORKFLOW_START"],
    defaults: {},
  },
  WorkflowImport: {
    category: "trigger",
    inputs: {},
    outputs: ["WORKFLOW_START"],
    defaults: {},
  },
  WorkflowSearch: {
    category: "trigger",
    inputs: {},
    outputs: ["SEARCH_CONTEXT"],
    defaults: {},
  },
  WorkflowDataset: {
    category: "data",
    inputs: { WORKFLOW_START: "WORKFLOW_START" },
    outputs: ["SAMPLES"],
    defaults: { datasetType: "", format: "", sceneId: "" },
  },
  WorkflowCandidates: {
    category: "data",
    inputs: { SEARCH_CONTEXT: "SEARCH_CONTEXT" },
    outputs: ["RERANK_CANDIDATES"],
    defaults: { candidatePolicy: "page", recall: "50" },
  },
  WorkflowPrompt: {
    category: "data",
    inputs: {},
    outputs: ["PROMPT"],
    defaults: { templateId: "" },
  },
  WorkflowCaptions: {
    category: "data",
    inputs: { RERANK_CANDIDATES: "RERANK_CANDIDATES" },
    outputs: ["CAPTIONS"],
    defaults: {},
  },
  WorkflowMultimodal: {
    category: "ai",
    inputs: { SAMPLES: "SAMPLES", PROMPT: "PROMPT" },
    outputs: ["WORKFLOW_RESULT"],
    defaults: { modelId: "" },
  },
  WorkflowRerank: {
    category: "ai",
    inputs: { RERANK_CANDIDATES: "RERANK_CANDIDATES", CAPTIONS: "CAPTIONS" },
    outputs: ["WORKFLOW_RESULT"],
    defaults: { modelId: "", inputType: "image", relevance: 0.5 },
  },
  WorkflowOutput: {
    category: "output",
    inputs: {
      WORKFLOW_RESULT: "WORKFLOW_RESULT",
      WORKBENCH_DRAFT: "WORKBENCH_DRAFT",
      APPROVED: "APPROVED",
    },
    outputs: [],
    defaults: { destination: "preview" },
  },
  WorkflowMapResult: {
    category: "data",
    inputs: { WORKFLOW_RESULT: "WORKFLOW_RESULT" },
    outputs: ["WORKBENCH_DRAFT"],
    defaults: {
      objectsPath: "objects",
      labelPath: "label",
      geometryPath: "bbox",
      attributesPath: "",
      tagsPath: "",
      captionPath: "",
      geometry: "rectangle",
      coordinateFormat: "xyxy",
      coordinateSpace: "pixels",
      labelTemplateId: "",
      templateMappings: "{}",
    },
  },
  WorkflowWorkbench: {
    category: "human",
    inputs: { WORKBENCH_DRAFT: "WORKBENCH_DRAFT" },
    outputs: ["SUBMITTED"],
    defaults: {
      designer: projectImageDesigners[0],
      labelTemplateId: "",
    },
  },
  WorkflowQuality: {
    category: "quality",
    inputs: { SUBMITTED: "SUBMITTED" },
    outputs: ["APPROVED"],
    defaults: {
      qualityPlanId: "",
      reviewDesigner: projectImageDesigners[0],
      reviewMode: projectReviewModes[0],
    },
  },
} satisfies Record<string, NodeSpec & { category: string }>;

/** Narrow arbitrary saved node types to supported public capabilities. */
export function isPlatformNode(
  type: string,
): type is keyof typeof platformNodes {
  return Object.prototype.hasOwnProperty.call(platformNodes, type);
}

/** Read the producer linked to a specific input. Nearby unconnected cards never supply data. */
export function upstream(
  graph: WorkflowGraph,
  node: WorkflowNode,
  input: string,
) {
  const link = graph.links.find(
    (record) => record.to === node.id && record.input === input,
  );
  return graph.nodes.find((record) => record.id === link?.from);
}

/** Carry the directly connected template to its model and its output consumer. */
export function connectedTemplate(
  graph: WorkflowGraph,
  node: WorkflowNode,
  templates: readonly PromptTemplate[],
) {
  const model =
    node.type === "WorkflowOutput"
      ? (upstream(graph, node, "WORKFLOW_RESULT") ??
        upstream(
          graph,
          upstream(graph, node, "WORKBENCH_DRAFT") ?? node,
          "WORKFLOW_RESULT",
        ))
      : node.type === "WorkflowMapResult"
        ? upstream(graph, node, "WORKFLOW_RESULT")
        : node;
  if (!model || model.type === "WorkflowRerank") return undefined;
  const prompt =
    model.type === "WorkflowPrompt" ? model : upstream(graph, model, "PROMPT");
  if (prompt?.type !== "WorkflowPrompt") return undefined;
  return templates.find(({ id }) => id === prompt.params.templateId);
}
