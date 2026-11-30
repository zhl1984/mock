import type { WorkflowGraph } from "@/api/ops-workflows";
import type { createWorkflowPreviewSource } from "./resources";

/** Mount the shared canvas and expose its draft to the host's save action. */
export function mountNodeCanvas(
  root: Document | ShadowRoot,
  source: ReturnType<typeof createWorkflowPreviewSource>,
  options?: { graph?: WorkflowGraph; initialExample?: string },
): { getGraph: () => WorkflowGraph; dispose: () => void };
