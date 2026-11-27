import type { AnnotationTaskSampleStatistics } from "@/views/annotation-task/types";
import {
  annotationDetail,
  annotationLabels,
  annotationList,
  annotationRecords,
  assignAnnotation,
  completeAnnotation,
  submitAnnotation,
} from "@/mock/annotation/tasks";
import { getMemberListApi } from "@/api/member-management";

import type {
  AnnotationTaskCompleteIterativeResult,
  AnnotationTaskDetail,
  AnnotationTaskListParams,
  AnnotationTaskListResult,
  AnnotationTaskLabelConfig,
  AnnotationTaskQualityRecordsParams,
  AnnotationTaskQualityRecordsResult,
  AnnotationTaskSubmitQualityResult,
  AnnotationTaskValidationRecord,
} from "@/views/annotation-task/types";

export const ANNOTATION_TASK_DEFAULT_PAGE = 1;
export const ANNOTATION_TASK_DEFAULT_PAGE_SIZE = 10;
export const ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE = 30;
export const ANNOTATION_TASK_QUALITY_RECORD_DEFAULT_PAGE_SIZE = 10;

/** 查询当前会话内的标注任务及分页统计。 */
export async function getAnnotationTaskListApi(
  params: AnnotationTaskListParams = {},
): Promise<AnnotationTaskListResult> {
  return annotationList(params);
}

/** 读取指定标注任务及其样本详情。 */
export async function getAnnotationTaskDetailApi(
  taskId: string,
): Promise<AnnotationTaskDetail> {
  return annotationDetail(taskId);
}

/** 调用本地模拟模块完成对应业务操作，保留现有参数及返回类型。 */
export async function getAnnotationTaskValidationRecordsApi(
  taskId: string,
): Promise<AnnotationTaskValidationRecord[]> {
  return annotationDetail(taskId).validationRecords;
}

/** 分页读取本地质检退回记录。 */
export async function getAnnotationTaskQualityRecordsApi(
  taskId: string,
  params: AnnotationTaskQualityRecordsParams = {},
): Promise<AnnotationTaskQualityRecordsResult> {
  return annotationRecords(taskId, params);
}

/** 校验本地成员后指派任务，详情和列表共享更新结果。 */
export async function assignAnnotationTaskApi(
  taskId: string,
  annotatorId: number,
): Promise<void> {
  const members = await getMemberListApi({
    pageNo: 1,
    pageSize: Number.MAX_SAFE_INTEGER,
  });
  const member = members.list.find((row) => row.id === annotatorId);
  if (!member) throw new Error("未找到可指派的标注员");
  assignAnnotation(taskId, annotatorId, member.userName);
}

/** 读取任务所需的本地标签配置。 */
export async function getAnnotationTaskLabelConfigApi(
  taskId: string,
): Promise<AnnotationTaskLabelConfig> {
  return annotationLabels(taskId);
}

/** 提交标注任务并关联生成的本地质检任务。 */
export async function submitAnnotationTaskQualityApi(
  taskId: string,
): Promise<AnnotationTaskSubmitQualityResult> {
  return submitAnnotation(taskId);
}

/** 完成本地迭代标注任务并返回原业务结果结构。 */
export async function completeIterativeAnnotationTaskApi(
  taskId: string,
): Promise<AnnotationTaskCompleteIterativeResult> {
  return completeAnnotation(taskId);
}

/** 分页读取全部标注任务并按任务状态汇总样本数量，避免统计仅覆盖当前表格页。 */
export async function getAnnotationTaskSampleStatisticsApi(): Promise<AnnotationTaskSampleStatistics> {
  const byStatus: AnnotationTaskSampleStatistics["byStatus"] = {
    annotating: 0,
    qualityChecking: 0,
    reworking: 0,
    completed: 0,
  };
  const pageSize = 100;
  let page = 1;
  let loaded = 0;
  let total = 0;
  do {
    const result = await getAnnotationTaskListApi({
      page,
      pageSize,
      status: "all",
    });
    total = result.total;
    result.list.forEach((task) => {
      byStatus[task.status] += Number.isFinite(task.sampleCount)
        ? Math.max(task.sampleCount, 0)
        : 0;
    });
    loaded += result.list.length;
    page += 1;
    if (!result.list.length) break;
  } while (loaded < total);
  return {
    total: Object.values(byStatus).reduce((sum, value) => sum + value, 0),
    byStatus,
  };
}
