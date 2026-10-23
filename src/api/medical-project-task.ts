import { i18n } from "@/locales";
import { MEDICAL_PROJECT_CODE } from "@/api/project-design-seed";
import type { AnnotationTaskDetail } from "@/views/annotation-task/types";
import type { ProjectTaskRow } from "@/views/task-management/project-task-mock";

// 三个独立批次各包含标注和审核，项目总量只累计标注批次，避免重复计算。
const taskKeys = [
  "chestAnnotation",
  "chestReview",
  "lungAnnotation",
  "lungReview",
  "noduleAnnotation",
  "noduleReview",
] as const;

/**
 * 医疗原型统一预览用户提供的参考检查，直接进入最新标注工作台。
 * 原型样本尚未绑定真实影像；来源编号单独保留，避免发给真实标注接口。
 */
export function getMedicalWorkbenchQuery(
  sourceTaskId?: string,
  sourceItemId?: string,
) {
  return {
    projectId: MEDICAL_PROJECT_CODE,
    sourceTaskId,
    sourceItemId,
    taskId: "53",
    itemId: "134",
    StudyInstanceUIDs:
      "1.3.6.1.4.1.14519.5.2.1.6279.6001.178055839088630125000227320316",
  };
}

/** 提供医疗项目专属任务，使用独立编号，不复用道路项目保存的进度。 */
export function getMedicalProjectTaskRows(): ProjectTaskRow[] {
  // 同一批次的标注与审核复用样本数量，但任务身份及保存状态独立。
  const totals = [120, 120, 160, 160, 100, 100];
  const processed = [120, 60, 80, 0, 0, 100];
  return taskKeys.map((key, index) => {
    // 覆盖完成、运行和待领取状态，支持现有领取、指派和提交操作。
    const status =
      index === 0 || index === 5
        ? "completed"
        : index === 3 || index === 4
          ? "pending"
          : "running";
    const total = totals[index]!;
    return {
      id: `medical-task-${index + 1}`,
      taskName: i18n.global.t(`taskManagement.projectTasks.medical.${key}`),
      type: index % 2 === 0 ? "annotation" : "review",
      status,
      sampleTotal: total,
      processedSamples: processed[index]!,
      // 待开始的样本均可领取，其余已领取数量与该批次总量一致。
      unclaimedSamples: status === "pending" ? total : 0,
      claimedSamples: status === "pending" ? 0 : total,
      assigneeName: status === "pending" ? undefined : "林玥",
    };
  });
}

/** 根据医疗任务生成独立样本与详情；mock 编号不等同于真实 DICOM 检查 UID。 */
export function createMedicalTaskDetail(
  row: ProjectTaskRow,
): AnnotationTaskDetail {
  const index = taskKeys.findIndex(
    (_, position) => row.id === `medical-task-${position + 1}`,
  );
  // 自定义任务仍可展示，批次默认从第一批开始，不错误关联其他任务。
  return {
    id: row.id,
    projectCode: MEDICAL_PROJECT_CODE,
    designerCode: "CT_DESIGNER",
    displayName: row.taskName,
    taskType: "NORMAL",
    batchNo: index < 0 ? 1 : Math.floor(index / 2) + 1,
    // 真实接口枚举不含待开始，页面单独使用原始任务状态展示该状态。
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
    startedAt: "2026-10-01",
    deadlineAt: "2026-11-30",
    samples: Array.from({ length: row.sampleTotal }, (_, sampleIndex) => ({
      // 样本编号限定在当前任务内，保证不同任务的入口参数不相互覆盖。
      id: `${row.id}-sample-${sampleIndex + 1}`,
      code: `#${sampleIndex + 1}`,
      name: i18n.global.t("taskManagement.projectTasks.medical.sample", {
        index: String(sampleIndex + 1).padStart(3, "0"),
      }),
      status:
        sampleIndex < row.processedSamples
          ? ("completed" as const)
          : ("annotating" as const),
      issueLevel: "none" as const,
      issueCount: 0,
    })),
    // 不为新医疗项目伪造道路图像校验错误和审核记录。
    validationRecords: [],
  };
}
