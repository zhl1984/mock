import {
  getScenarioIframeTaskApi,
  getScenarioIframeLabelConfigApi,
  getScenarioIframeFramesApi,
  queryScenarioIframeResourcesApi,
  queryScenarioIframeAnnotationsApi,
  saveScenarioIframeAnnotationsApi,
  getScenarioIframeQualityRecordsApi,
  saveScenarioIframeQualityIssueApi,
  submitScenarioIframeSampleApi,
  reviewScenarioIframeSampleApi,
  getScenarioIframeOhifMetadataApi,
  getScenarioIframeOhifStudyApi,
} from "@/api/scenario-iframe";

/** 新版工作台协议类型从页面请求入口统一提供，避免组件依赖底层文件路径。 */
export type * from "@/api/scenario-iframe";

/**
 * 新版工作台请求组合；参数、返回类型与错误直接沿用底层 API。
 * 仅定义入口，不触发请求；现有面板及 SDK 在后续接入时显式选择新版方法。
 */
export const scenarioIframeApi = {
  getTaskInfo: getScenarioIframeTaskApi,
  getLabelConfig: getScenarioIframeLabelConfigApi,
  getFrames: getScenarioIframeFramesApi,
  queryResources: queryScenarioIframeResourcesApi,
  queryAnnotations: queryScenarioIframeAnnotationsApi,
  getQualityRecords: getScenarioIframeQualityRecordsApi,
  saveAnnotations: saveScenarioIframeAnnotationsApi,
  saveQualityIssue: saveScenarioIframeQualityIssueApi,
  submitSample: submitScenarioIframeSampleApi,
  reviewSample: reviewScenarioIframeSampleApi,
  getOhifMetadata: getScenarioIframeOhifMetadataApi,
  getOhifStudy: getScenarioIframeOhifStudyApi,
} as const;
