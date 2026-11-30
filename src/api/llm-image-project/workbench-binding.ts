import type { LlmImageConfig } from "./types";

/** Only routes that consume the same task, sample and result contract are eligible. */
export const projectImageDesigners = [
  "llm-image-annotation-workbench",
] as const;
export const projectReviewModes = ["review-edit", "review-only"] as const;
export type ProjectImageDesigner = (typeof projectImageDesigners)[number];
export type ProjectReviewMode = (typeof projectReviewModes)[number];
export interface ProjectWorkbenchBindings {
  rework: ProjectImageDesigner;
  review: { designer: ProjectImageDesigner; mode: ProjectReviewMode };
}

/** Keep the same designer and review permissions for historical snapshots. */
export function resolveImageWorkbench(
  config: LlmImageConfig,
  isReview: boolean,
) {
  const workflow = config.workflow;
  const legacyDesigner = workflow?.designer ?? projectImageDesigners[0];
  if (isReview)
    return (
      workflow?.workbenches?.review ?? {
        designer: legacyDesigner,
        mode: "review-edit" as const,
      }
    );
  return {
    designer: workflow?.workbenches?.rework ?? legacyDesigner,
    mode: "rework" as const,
  };
}
