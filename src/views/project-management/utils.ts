import type { ProjectDetail } from "@/api/project";
import type { ProjectFormDraft } from "./types";

/** 每次进入新建创建独立草稿，不缓存成员或复用上次填写的数组。 */
export function createEmptyProjectDraft(): ProjectFormDraft {
  return {
    basic: {
      projectName: "",
      projectDesc: "",
      ownerUserId: undefined,
      deadline: "",
    },
    scene: { annotationTypeId: undefined, sceneId: undefined },
    members: { annotatorUserIds: [], qualityUserIds: {} },
    dataSource: {
      datasetId: undefined,
      dataType: "",
      batchSize: undefined,
      iterationEnabled: false,
      iterationConfig: { targetAccuracy: undefined, maxRounds: undefined },
    },
  };
}

/** 将后端项目详情拆分为四个步骤使用的前端表单模型。 */
export function fromProjectDetail(detail: ProjectDetail): ProjectFormDraft {
  return {
    basic: {
      projectName: detail.projectName ?? "",
      projectDesc: detail.projectDesc ?? "",
      ownerUserId: detail.ownerUserId ?? undefined,
      deadline: detail.deadline ?? "",
    },
    scene: {
      annotationTypeId: detail.annotationTypeId ?? undefined,
      sceneId: detail.sceneId ?? undefined,
    },
    members: {
      annotatorUserIds: detail.annotatorUserIds ?? [],
      qualityUserIds: detail.qualityUserIds ?? {},
    },
    dataSource: {
      datasetId: detail.datasetId ?? undefined,
      dataType: detail.dataType ?? "",
      batchSize: detail.batchSize ?? undefined,
      iterationEnabled: detail.iterationEnabled ?? false,
      iterationConfig: {
        targetAccuracy: detail.iterationConfig?.targetAccuracy ?? undefined,
        maxRounds: detail.iterationConfig?.maxRounds ?? undefined,
      },
    },
  };
}
