import type { CreateProjectParams, ProjectDetail } from "@/api/project";
import type { ProjectFormDraft } from "./types";
import { i18n } from "@/locales";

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

/** 将已校验的业务草稿汇总为现有创建字段，拒绝缺失值而非断言类型。 */
export function toCreateProjectParams(
  draft: ProjectFormDraft,
): CreateProjectParams {
  const { basic, scene, members, dataSource } = draft;
  const { ownerUserId } = basic;
  const { annotationTypeId, sceneId } = scene;
  const { datasetId, batchSize, iterationEnabled, iterationConfig } =
    dataSource;
  // 显式收窄必填字段，同时保护绕过组件校验的调用方。
  if (
    !basic.projectName.trim() ||
    !basic.deadline ||
    ownerUserId === undefined ||
    annotationTypeId === undefined ||
    sceneId === undefined ||
    datasetId === undefined ||
    batchSize === undefined ||
    !Number.isInteger(batchSize) ||
    batchSize < 1 ||
    !dataSource.dataType ||
    !members.annotatorUserIds.length ||
    Object.values(members.qualityUserIds).some((ids) => !ids.length)
  ) {
    throw new Error(i18n.global.t("projectManagement.create.invalidForm"));
  }
  // 关闭时保留既有配置；启用后拒绝越界准确度及非正整数轮数。
  if (
    iterationEnabled &&
    (!Number.isInteger(iterationConfig.targetAccuracy) ||
      iterationConfig.targetAccuracy === undefined ||
      iterationConfig.targetAccuracy < 1 ||
      iterationConfig.targetAccuracy > 99 ||
      !Number.isInteger(iterationConfig.maxRounds) ||
      iterationConfig.maxRounds === undefined ||
      iterationConfig.maxRounds < 1)
  ) {
    throw new Error(i18n.global.t("projectManagement.create.invalidForm"));
  }
  return {
    projectName: basic.projectName,
    projectDesc: basic.projectDesc,
    deadline: basic.deadline,
    ownerUserId,
    annotationTypeId,
    sceneId,
    datasetId,
    batchSize,
    dataType: dataSource.dataType,
    annotatorUserIds: [...members.annotatorUserIds],
    qualityUserIds: Object.fromEntries(
      Object.entries(members.qualityUserIds).map(([key, ids]) => [
        key,
        [...ids],
      ]),
    ),
    iterationEnabled,
    iterationConfig: { ...iterationConfig },
  };
}
