import {
  qualityDetail,
  qualityList,
  qualityRecords,
  qualityValidation,
  submitQuality,
} from "@/mock/annotation/tasks";
import type {
  QualityTaskDetail,
  QualityTaskListParams,
  QualityTaskListResult,
  QualityTaskSampleStatistics,
  QualityTaskQualityRecordResult,
  QualityTaskRecordListParams,
  QualityTaskStatusSubmitResult,
  QualityTaskSubmitResult,
  QualityTaskValidationRecordResult,
} from "@/views/quality-task/types";

export const QUALITY_TASK_DEFAULT_PAGE = 1;
export const QUALITY_TASK_DEFAULT_PAGE_SIZE = 10;
export const QUALITY_TASK_SAMPLE_PAGE_SIZE = 30;
export const QUALITY_TASK_RECORD_PAGE_SIZE = 10;

/** 按筛选条件读取本地质检任务分页。 */
export async function getQualityTaskListApi(
  params: QualityTaskListParams = {},
): Promise<QualityTaskListResult> {
  return qualityList(params);
}

/** 读取指定质检任务的样本与状态。 */
export async function getQualityTaskDetailApi(
  taskId: string,
): Promise<QualityTaskDetail> {
  return qualityDetail(taskId);
}

/** 调用本地模拟模块完成对应业务操作，保留现有参数及返回类型。 */
export async function getQualityTaskValidationRecordsApi(
  taskId: string,
  params: QualityTaskRecordListParams = {},
): Promise<QualityTaskValidationRecordResult> {
  return qualityValidation(taskId, params);
}

/** 分页读取所选任务的审核历史。 */
export async function getQualityTaskQualityRecordsApi(
  taskId: string,
  params: QualityTaskRecordListParams = {},
): Promise<QualityTaskQualityRecordResult> {
  return qualityRecords(taskId, params);
}

/** 提交本地审核结论，并同步标注任务返工状态。 */
export async function submitQualityTaskStatusApi(
  taskId: string,
  result: QualityTaskSubmitResult,
): Promise<QualityTaskStatusSubmitResult> {
  return submitQuality(taskId, result);
}

/** 分页读取全部质检任务并按任务状态汇总样本数量，避免统计仅覆盖当前表格页。 */
export async function getQualityTaskSampleStatisticsApi(): Promise<QualityTaskSampleStatistics> {
  const byStatus: QualityTaskSampleStatistics["byStatus"] = {
    qualityChecking: 0,
    reworking: 0,
    completed: 0,
  };
  const pageSize = 100;
  let page = 1;
  let loaded = 0;
  let total = 0;
  do {
    const result = await getQualityTaskListApi({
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
