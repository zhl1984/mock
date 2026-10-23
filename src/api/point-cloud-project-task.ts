import { i18n } from "@/locales";
import type { AnnotationTaskDetail } from "@/views/annotation-task/types";
import type { ProjectTaskRow } from "@/views/task-management/project-task-mock";

export const POINT_CLOUD_PROJECT_CODE = "PJ202609230002";
// 固定点云任务顺序：每个业务批次的标注任务后跟对应审核任务。
const taskKeys = [
  "roadAnnotation",
  "roadReview",
  "intersectionAnnotation",
  "intersectionReview",
  "pedestrianAnnotation",
  "pedestrianReview",
] as const;

/** 提供城市点云项目专属批次；样本数量对应详情分页，不与医学影像共享 ID。 */
export function getPointCloudProjectTaskRows(): ProjectTaskRow[] {
  // 数量用于任务/样本交互演示，不作为去重后的项目数据总量相加。
  const totals = [120, 120, 160, 160, 100, 100];
  const processed = [120, 60, 80, 0, 0, 100];
  return taskKeys.map((key, index) => {
    // 同时覆盖已完成、进行中、待开始，便于验收领取及重新指派。
    const status =
      index === 0 || index === 5
        ? "completed"
        : index === 3 || index === 4
          ? "pending"
          : "running";
    const total = totals[index]!;
    return {
      id: `point-cloud-task-${index + 1}`,
      taskName: i18n.global.t(`taskManagement.projectTasks.pointCloud.${key}`),
      type: index % 2 === 0 ? "annotation" : "review",
      status,
      sampleTotal: total,
      unclaimedSamples: status === "pending" ? total : 0,
      claimedSamples: status === "pending" ? 0 : total,
      processedSamples: processed[index]!,
      assigneeName: status === "pending" ? undefined : "林玥",
    };
  });
}

/** 已知旧样例迁移为点云身份；保留原进度、指派及自定义任务，不补造已删除行。 */
export function migratePointCloudProjectTaskRows(
  rows: ProjectTaskRow[],
): ProjectTaskRow[] {
  const defaults = getPointCloudProjectTaskRows();
  return rows.map((row) => {
    const index = taskKeys.findIndex(
      (_, position) => row.id === `project-task-${position + 1}`,
    );
    const replacement = defaults[index];
    // 非旧默认编号属于点云新记录或用户自定义任务，应原样保留。
    return replacement
      ? { ...row, id: replacement.id, taskName: replacement.taskName }
      : { ...row };
  });
}

/** 从当前任务记录生成点云详情，批次、处理进度及样本 ID 均以该任务为边界。 */
export function createPointCloudTaskDetail(
  row: ProjectTaskRow,
): AnnotationTaskDetail {
  const taskIndex = getPointCloudProjectTaskRows().findIndex(
    (task) => task.id === row.id,
  );
  // 真实接口状态不含待开始，页面另外保留列表状态用于详情状态文案。
  return {
    id: row.id,
    projectCode: POINT_CLOUD_PROJECT_CODE,
    designerCode: "3D_DY",
    displayName: row.taskName,
    taskType: "NORMAL",
    batchNo: taskIndex < 0 ? 1 : Math.floor(taskIndex / 2) + 1,
    status:
      row.status === "completed"
        ? "completed"
        : row.type === "review"
          ? "qualityChecking"
          : "annotating",
    annotatorId: 1001,
    assigneeName:
      row.assigneeName || i18n.global.t("annotationTask.unassigned"),
    sampleCount: row.sampleTotal,
    startedAt: "2026-09-23",
    deadlineAt: "2026-10-12",
    // 每个任务拥有独立样本标识，样本分页与跳转不复用其他任务的 ID。
    samples: Array.from({ length: row.sampleTotal }, (_, index) => ({
      id: `${row.id}-sample-${index + 1}`,
      code: `#${index + 1}`,
      name: i18n.global.t("taskManagement.projectTasks.pointCloud.sample", {
        index: String(index + 1).padStart(3, "0"),
      }),
      status:
        index < row.processedSamples
          ? ("completed" as const)
          : ("annotating" as const),
      issueLevel: "none" as const,
      issueCount: 0,
    })),
    // 尚无点云校验记录，不生成医学影像问题或审核历史。
    validationRecords: [],
  };
}
