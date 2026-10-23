import sdkScenarioIframeApi from "@/api/scenario-iframe/sdk";

/** SDK transport API is explicitly used by the scenario iframe experience. */
export type * from "@/api/scenario-iframe/sdk";

/** Semantic API names shared with ScenarioMessageClient consumers. */
export const scenarioIframeApi = {
  getTaskInfo: sdkScenarioIframeApi.getScenarioIframeTaskApi,
  getLabelConfig: sdkScenarioIframeApi.getScenarioIframeLabelConfigApi,
  getFrames: sdkScenarioIframeApi.getScenarioIframeFramesApi,
  queryResources: sdkScenarioIframeApi.queryScenarioIframeResourcesApi,
  queryAnnotations: sdkScenarioIframeApi.queryScenarioIframeAnnotationsApi,
  getQualityRecords: sdkScenarioIframeApi.getScenarioIframeQualityRecordsApi,
  saveAnnotations: sdkScenarioIframeApi.saveScenarioIframeAnnotationsApi,
  saveQualityIssue: sdkScenarioIframeApi.saveScenarioIframeQualityIssueApi,
  submitSample: sdkScenarioIframeApi.submitScenarioIframeSampleApi,
  reviewSample: sdkScenarioIframeApi.reviewScenarioIframeSampleApi,
  getOhifMetadata: sdkScenarioIframeApi.getScenarioIframeOhifMetadataApi,
  getOhifStudy: sdkScenarioIframeApi.getScenarioIframeOhifStudyApi,
} as const;
