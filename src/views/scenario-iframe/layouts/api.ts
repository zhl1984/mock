import {
  getAnnotationTaskDetailApi,
  getAnnotationTaskLabelConfigApi,
  getAnnotationTaskQualityRecordsApi,
  submitAnnotationTaskQualityApi,
} from "@/api/annotation-task";
import type {
  AnnotationTaskDetail,
  AnnotationTaskLabelAttribute,
  AnnotationTaskLabelConfig,
  AnnotationTaskQualityRecordsParams,
  AnnotationTaskQualityRecordsResult,
  AnnotationTaskSubmitQualityResult,
} from "@/views/annotation-task/types";
import { getLabelPropertyListApi, type LabelAttribute } from "@/api/label";

/** 场景布局可直接消费的标签模型。 */
export type ScenarioLabel = AnnotationTaskLabelConfig["labels"][number];

/** 查询任务标签列表，隐藏任务标签配置接口的外层字段。 */
export async function getScenarioLabelListApi(
  taskId: string,
): Promise<ScenarioLabel[]> {
  const config = await getAnnotationTaskLabelConfigApi(taskId);
  return config.labels ?? [];
}

/** 查询任务标签配置，供需要同时读取标签和属性的布局使用。 */
export function getScenarioLabelConfigApi(
  taskId: string,
): Promise<AnnotationTaskLabelConfig> {
  return getAnnotationTaskLabelConfigApi(taskId);
}

/** 查询平台标签定义中的属性列表。 */
export function getScenarioPropertyListApi(
  labelId: number,
): Promise<LabelAttribute[]> {
  return getLabelPropertyListApi(labelId);
}

/** 查询任务当前详情，作为现有可用的标注任务数据入口。 */
export function getScenarioAnnotationApi(
  taskId: string,
): Promise<AnnotationTaskDetail> {
  return getAnnotationTaskDetailApi(taskId);
}

/** 查询任务人工质检记录，供质检列表布局使用。 */
export function getScenarioQualityListApi(
  taskId: string,
  params: AnnotationTaskQualityRecordsParams = {},
): Promise<AnnotationTaskQualityRecordsResult> {
  return getAnnotationTaskQualityRecordsApi(taskId, params);
}

/** 提交标注任务质检，具体规则校验和任务流转由后端处理。 */
export function submitScenarioQualityApi(
  taskId: string,
): Promise<AnnotationTaskSubmitQualityResult> {
  return submitAnnotationTaskQualityApi(taskId);
}

/**
 * 说明：当前项目尚未提供保存标注和提交标注的底层 API。
 * 待后端接口加入 src/api 后，在本文件补充统一参数和返回类型适配。
 */
export type ScenarioAnnotationWriteApiPending =
  | "saveAnnotation"
  | "submitAnnotation";

/** 防止未接入的标注写入能力被误当成已实现接口。 */
export const SCENARIO_PENDING_API: readonly ScenarioAnnotationWriteApiPending[] =
  ["saveAnnotation", "submitAnnotation"];

/** 任务标签属性类型别名，方便布局类型声明避免跨模块路径。 */
export type ScenarioTaskLabelAttribute = AnnotationTaskLabelAttribute;
