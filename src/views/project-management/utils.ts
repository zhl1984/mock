import { PROJECT_TYPE_CATEGORIES } from "./project-type-options";
import type { ProjectDetailDisplay, ProjectFormDraft } from "./types";

/** 审核节点固定按业务层级排列，不能依赖对象属性顺序。 */
export const PROJECT_REVIEWER_KEYS = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
] as const;

/** 同时保留方案的空审核节点和已分配成员的最深层级。 */
export function getProjectReviewerCount(detail: ProjectDetailDisplay): number {
  const levels = detail.qualityUserIds ?? {};
  return Math.max(
    1,
    detail.qualityPlan?.levelCount ?? 0,
    ...PROJECT_REVIEWER_KEYS.map((key, index) =>
      key in levels ? index + 1 : 0,
    ),
  );
}

/** 将详情快照还原为新建页的六区块表单；不使用默认日期或配置填补缺失值。 */
export function fromProjectDetail(
  detail: ProjectDetailDisplay,
): ProjectFormDraft {
  const category =
    PROJECT_TYPE_CATEGORIES.find((item) =>
      item.options.some((option) => option.value === detail.projectType),
    ) ??
    PROJECT_TYPE_CATEGORIES.find(
      (item) =>
        item.value === detail.dataType?.toLowerCase().replaceAll("_", "-"),
    );
  return {
    basic: {
      projectName: detail.projectName ?? "",
      sceneType: detail.sceneName,
      projectDesc: detail.projectDesc ?? "",
      dateRange:
        detail.startDate || detail.deadline
          ? [detail.startDate ?? null, detail.deadline || null]
          : [],
      projectTypeCategory: category?.value ?? "image",
      projectType: detail.projectType,
    },
    members: {
      memberUserIds: Array.from(
        new Set([
          ...(detail.annotatorUserIds ?? []),
          ...Object.values(detail.qualityUserIds ?? {}).flat(),
        ]),
      ),
      annotatorUserId: detail.annotatorUserIds?.[0],
      reviewerUserIds: Array.from(
        { length: getProjectReviewerCount(detail) },
        (_, index) =>
          detail.qualityUserIds?.[PROJECT_REVIEWER_KEYS[index]]?.[0],
      ),
    },
    qualityPlan: { qualityPlanId: undefined },
    labelTemplate: {
      labelTemplateId: detail.labelTemplate?.id ?? detail.labelTemplate?.name,
    },
    dataSource: {
      datasetId: detail.datasetId ?? undefined,
      dataType: detail.dataType ?? "",
      batchSize: detail.batchSize ?? undefined,
    },
    iteration: {
      preAnnotationEnabled: detail.preAnnotationEnabled ?? false,
      iterationEnabled: detail.iterationEnabled ?? false,
      iterationConfig: {
        targetAccuracy: detail.iterationConfig?.targetAccuracy ?? undefined,
        maxRounds: detail.iterationConfig?.maxRounds ?? undefined,
      },
    },
  };
}
