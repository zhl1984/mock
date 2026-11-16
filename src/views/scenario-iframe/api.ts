import * as scenarioIframeHttpApi from "@/api/scenario-iframe";

/** SDK transport API is explicitly used by the scenario iframe experience. */
export type * from "@/api/scenario-iframe";

/** Semantic API names shared with ScenarioMessageClient consumers. */
export const scenarioIframeApi = {
  getTaskInfo: scenarioIframeHttpApi.getScenarioIframeTaskApi,
  getLabelConfig: scenarioIframeHttpApi.getScenarioIframeLabelConfigApi,
  getFrames: scenarioIframeHttpApi.getScenarioIframeFramesApi,
  queryResources: scenarioIframeHttpApi.queryScenarioIframeResourcesApi,
  queryAnnotations: scenarioIframeHttpApi.queryScenarioIframeAnnotationsApi,
  getQualityRecords: scenarioIframeHttpApi.getScenarioIframeQualityRecordsApi,
  saveAnnotations: scenarioIframeHttpApi.saveScenarioIframeAnnotationsApi,
  saveQualityIssue: scenarioIframeHttpApi.saveScenarioIframeQualityIssueApi,
  updateQualityIssue: scenarioIframeHttpApi.updateScenarioIframeQualityIssueApi,
  deleteQualityIssue: scenarioIframeHttpApi.deleteScenarioIframeQualityIssueApi,
  submitSample: scenarioIframeHttpApi.submitScenarioIframeSampleApi,
  reviewSample: scenarioIframeHttpApi.reviewScenarioIframeSampleApi,
  getOhifMetadata: scenarioIframeHttpApi.getScenarioIframeOhifMetadataApi,
  getOhifStudy: scenarioIframeHttpApi.getScenarioIframeOhifStudyApi,
} as const;
