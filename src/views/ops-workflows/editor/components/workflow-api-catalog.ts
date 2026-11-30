import type { WorkflowCustom } from "@/api/ops-workflows";
import catalog from "./workflow-api-catalog.json";

// Only expose steps that can consume upstream data or hand results to another node.
// Keep the full reference for reopening existing drafts with retired selections.
const availableIds = new Set([
  "POST /api/dataset-imports",
  "POST /api/dataset-imports/{importId}/start",
  "GET /api/dataset-imports/{importId}",
  "GET /api/dataset-imports/{importId}/issues",
  "POST /api/dataset-imports/{importId}/retry",
  "GET /api/datasets/{datasetId}",
  "GET /api/datasets/{datasetId}/items",
  "GET /api/dataset-items/{itemId}/frames",
  "GET /api/dataset-items/{itemId}/resources",
  "GET /api/dataset-item-frames/{frameId}/resources",
  "GET /api/dataset-resource-representations/{representationId}/access-url",
  "POST /api/datasets/{datasetId}/copy",
  "POST /api/annotation-items/{itemId}/frames/resources/query",
  "POST /api/open/projects",
  "GET /api/open/projects/{projectCode}/tasks",
  "GET /api/open/projects/{projectCode}/tasks/{taskId}/annotation-results",
  "POST /api/projects",
  "GET /api/projects/{projectCode}",
  "GET /api/task",
  "GET /api/task/{taskId}",
  "POST /api/task/{taskId}/assign",
  "POST /api/annotation-tasks/{taskId}/items/{itemId}/annotation-results/query",
  "GET /api/task/{taskId}/review-records",
  "POST /api/api/exports",
  "GET /api/api/exports/{taskCode}",
  "GET /api/api/exports/{taskCode}/download",
]);
const availableApis = catalog.filter((api) =>
  availableIds.has(workflowApiId(api)),
);

/** Search the documented name, module and HTTP signature. */
export function findWorkflowApis(query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  return availableApis.filter((api) => {
    const text = [api.name, api.module, api.method, api.path]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
}

export type WorkflowApi = (typeof catalog)[number];

/** Retain the source module for search while grouping APIs by their business action. */
export function workflowApiCategory(api: WorkflowApi) {
  return api.category === "custom" ? "data" : api.category;
}

/** Use the exact HTTP signature as a persistent catalog reference. */
export function workflowApiId(api: WorkflowApi) {
  return `${api.method} ${api.path}`;
}

/** Resolve metadata for nodes loaded from a saved workflow. */
export function getWorkflowApi(id: string | number | undefined) {
  return catalog.find((api) => workflowApiId(api) === id);
}

/** Start an editable design node with generic request and response ports. */
export function workflowApiConfig(
  api: WorkflowApi,
  requestLabel: string,
  resultLabel: string,
): WorkflowCustom {
  const ids = Array.from(api.path.matchAll(/\{(\w+)\}/g), (match) => match[1]);
  return {
    name: api.name,
    category: api.category,
    method: "pending",
    target: workflowApiId(api),
    parameters: JSON.stringify(
      Object.fromEntries(ids.map((id) => [id, ""])),
      null,
      2,
    ),
    mapping: "",
    inputs: [
      { id: "request", name: requestLabel, kind: "JSON", required: false },
    ],
    outputs: [{ id: "result", name: resultLabel, kind: "JSON" }],
  };
}
