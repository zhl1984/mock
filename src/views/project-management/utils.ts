import type { ProjectDetail } from "@/api/project";
import type { ProjectFormDraft } from "./types";

/** 将后端项目详情拆分为四个步骤使用的前端表单模型。 */
export function fromProjectDetail(detail: ProjectDetail): ProjectFormDraft {
  return {
    basic: {
      projectName: detail.projectName ?? "",
      sceneType: undefined,
      projectDesc: detail.projectDesc ?? "",
      dateRange: detail.deadline ? [detail.deadline, detail.deadline] : [],
      projectTypeCategory: "image",
      projectType: undefined,
    },
    members: {
      memberUserIds: Array.from(
        new Set([
          ...(detail.annotatorUserIds ?? []),
          ...Object.values(detail.qualityUserIds ?? {}).flat(),
        ]),
      ),
      annotatorUserId: undefined,
      reviewerUserIds: [undefined],
    },
    qualityPlan: { qualityPlanId: undefined },
    dataSource: {
      datasetId: detail.datasetId ?? undefined,
      dataType: detail.dataType ?? "",
      batchSize: detail.batchSize ?? undefined,
    },
    iteration: {
      preAnnotationEnabled: false,
      iterationEnabled: detail.iterationEnabled ?? false,
      iterationConfig: {
        targetAccuracy: detail.iterationConfig?.targetAccuracy ?? undefined,
        maxRounds: detail.iterationConfig?.maxRounds ?? undefined,
      },
    },
  };
}
