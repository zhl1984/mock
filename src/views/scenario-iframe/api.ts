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

/** API 尚未接入时只输出入参；不收集、不转换数据，也不模拟持久化成功。 */
async function outputParameters(
  purpose:
    | "annotation-draft"
    | "annotation-submit"
    | "quality-submit"
    | "quality-approve"
    | "quality-reject",
  snapshot: unknown,
) {
  // 参数输出独立于通信 log 开关，便于接入方检查最终提交内容。
  console.log("[ScenarioMessageClient] API 参数", { purpose, snapshot });
  return {
    success: true,
    message: "参数已输出到控制台，未调用 API",
    snapshot,
  };
}

/** 纯请求入口；实际业务请求接入后应托管到 src/api，不在此处理收集。 */
export function saveScenarioAnnotationDraftApi(data: unknown) {
  return outputParameters("annotation-draft", data);
}

/** 提交已格式化的标注数据，当前仅输出参数，返回输出结果。 */
export function submitScenarioAnnotationsApi(data: unknown) {
  return outputParameters("annotation-submit", data);
}

/** 提交已收集的质检数据；区别于按 taskId 提交任务质检的真实接口。 */
export function submitScenarioQualityDataApi(data: unknown) {
  return outputParameters("quality-submit", data);
}

/** 确认质检通过，当前仅打印审核参数，不修改任务状态。 */
export function approveScenarioQualityApi(data: unknown) {
  return outputParameters("quality-approve", data);
}

/** 确认质检驳回，当前仅打印审核参数，不修改任务状态。 */
export function rejectScenarioQualityApi(data: unknown) {
  return outputParameters("quality-reject", data);
}
