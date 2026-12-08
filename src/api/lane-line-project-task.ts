import firstSampleUrl from "@/assets/lane-line-samples/20240314_115839_i.jpg";
import secondSampleUrl from "@/assets/lane-line-samples/merged_1148293069913718784_i.jpg";
import { i18n } from "@/locales";
import type { AnnotationTaskDetail } from "@/views/annotation-task/types";
import type { AnnotationSample } from "@/views/image-annotation-workbench/types";
import type { ProjectTaskRow } from "@/views/task-management/project-task-mock";
import { laneLineProjectDesignSeed } from "./project-design-seed";

// 任务详情和设计器共用同一组样本 ID、文件名及顺序。
export const LANE_LINE_SAMPLES: readonly AnnotationSample[] = [
  {
    id: "20240314_115839_i",
    name: "20240314_115839_i.jpg",
    imageName: "20240314_115839_i.jpg",
    imageUrl: firstSampleUrl,
    imageWidth: 8000,
    imageHeight: 8000,
  },
  {
    id: "merged_1148293069913718784_i",
    name: "merged_1148293069913718784_i.jpg",
    imageName: "merged_1148293069913718784_i.jpg",
    imageUrl: secondSampleUrl,
    imageWidth: 8000,
    imageHeight: 8000,
  },
];

/** 保留项目列表中的批次名称、状态和负责人。 */
export function createLaneLineTaskDetail(
  row: ProjectTaskRow,
): AnnotationTaskDetail {
  return {
    id: row.id,
    projectCode: laneLineProjectDesignSeed.projectCode,
    displayName: row.taskName,
    taskType: "NORMAL",
    batchNo: 1,
    status: row.status === "completed" ? "completed" : "annotating",
    annotatorId: laneLineProjectDesignSeed.annotatorUserIds?.[0] ?? -1,
    assigneeName:
      row.assigneeName || i18n.global.t("annotationTask.unassigned"),
    sampleCount: LANE_LINE_SAMPLES.length,
    deadlineAt: laneLineProjectDesignSeed.deadline,
    samples: LANE_LINE_SAMPLES.map(({ id, name }, index) => ({
      id,
      code: `#${index + 1}`,
      name,
      status: index < row.processedSamples ? "completed" : "annotating",
      issueLevel: "none",
      issueCount: 0,
    })),
    validationRecords: [],
  };
}
