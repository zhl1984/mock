import { describe, expect, it, vi } from "vitest";

import { scenarioIframeApi } from "./api";

const sdkApi = vi.hoisted(() => ({
  getScenarioIframeTaskApi: vi.fn(),
  getScenarioIframeLabelConfigApi: vi.fn(),
  getScenarioIframeFramesApi: vi.fn(),
  queryScenarioIframeResourcesApi: vi.fn(),
  queryScenarioIframeAnnotationsApi: vi.fn(),
  saveScenarioIframeAnnotationsApi: vi.fn(),
  getScenarioIframeQualityRecordsApi: vi.fn(),
  saveScenarioIframeQualityIssueApi: vi.fn(),
  updateScenarioIframeQualityIssueApi: vi.fn(),
  deleteScenarioIframeQualityIssueApi: vi.fn(),
  submitScenarioIframeSampleApi: vi.fn(),
  reviewScenarioIframeSampleApi: vi.fn(),
  getScenarioIframeOhifMetadataApi: vi.fn(),
  getScenarioIframeOhifStudyApi: vi.fn(),
}));

vi.mock("@/api/scenario-iframe", () => sdkApi);

describe("scenario iframe api facade", () => {
  it("maps semantic names to sdk transport requests", () => {
    expect(scenarioIframeApi).toEqual({
      getTaskInfo: sdkApi.getScenarioIframeTaskApi,
      getLabelConfig: sdkApi.getScenarioIframeLabelConfigApi,
      getFrames: sdkApi.getScenarioIframeFramesApi,
      queryResources: sdkApi.queryScenarioIframeResourcesApi,
      queryAnnotations: sdkApi.queryScenarioIframeAnnotationsApi,
      saveAnnotations: sdkApi.saveScenarioIframeAnnotationsApi,
      getQualityRecords: sdkApi.getScenarioIframeQualityRecordsApi,
      saveQualityIssue: sdkApi.saveScenarioIframeQualityIssueApi,
      updateQualityIssue: sdkApi.updateScenarioIframeQualityIssueApi,
      deleteQualityIssue: sdkApi.deleteScenarioIframeQualityIssueApi,
      submitSample: sdkApi.submitScenarioIframeSampleApi,
      reviewSample: sdkApi.reviewScenarioIframeSampleApi,
      getOhifMetadata: sdkApi.getScenarioIframeOhifMetadataApi,
      getOhifStudy: sdkApi.getScenarioIframeOhifStudyApi,
    });
  });
});
