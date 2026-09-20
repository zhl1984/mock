import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getScenarioAnnotationApi,
  getScenarioLabelListApi,
  getScenarioPropertyListApi,
  getScenarioQualityListApi,
  submitScenarioQualityApi,
} from "./api";

const mocks = vi.hoisted(() => ({
  getAnnotationTaskDetailApi: vi.fn(),
  getAnnotationTaskLabelConfigApi: vi.fn(),
  getLabelPropertyListApi: vi.fn(),
  getAnnotationTaskQualityRecordsApi: vi.fn(),
  submitAnnotationTaskQualityApi: vi.fn(),
}));

vi.mock("@/api/annotation-task", () => ({
  getAnnotationTaskDetailApi: mocks.getAnnotationTaskDetailApi,
  getAnnotationTaskLabelConfigApi: mocks.getAnnotationTaskLabelConfigApi,
  getAnnotationTaskQualityRecordsApi: mocks.getAnnotationTaskQualityRecordsApi,
  submitAnnotationTaskQualityApi: mocks.submitAnnotationTaskQualityApi,
}));

vi.mock("@/api/label", () => ({
  getLabelPropertyListApi: mocks.getLabelPropertyListApi,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("scenario layout api facade", () => {
  it("gets labels from the annotation task label configuration", async () => {
    const labels = [{ labelId: 1, labelName: "肺部", attributes: [] }];
    mocks.getAnnotationTaskLabelConfigApi.mockResolvedValue({ labels });

    await expect(getScenarioLabelListApi("task-1")).resolves.toEqual(labels);
    expect(mocks.getAnnotationTaskLabelConfigApi).toHaveBeenCalledWith(
      "task-1",
    );
  });

  it("gets properties for a concrete label", async () => {
    const properties = [{ id: 2, attributeName: "面积" }];
    mocks.getLabelPropertyListApi.mockResolvedValue(properties);

    await expect(getScenarioPropertyListApi(1)).resolves.toEqual(properties);
    expect(mocks.getLabelPropertyListApi).toHaveBeenCalledWith(1);
  });

  it("uses existing task and quality APIs for annotation and quality data", async () => {
    const detail = { id: "task-1", samples: [] };
    const qualityRecords = { list: [], total: 0, page: 1, pageSize: 10 };
    mocks.getAnnotationTaskDetailApi.mockResolvedValue(detail);
    mocks.getAnnotationTaskQualityRecordsApi.mockResolvedValue(qualityRecords);

    await expect(getScenarioAnnotationApi("task-1")).resolves.toEqual(detail);
    await expect(getScenarioQualityListApi("task-1")).resolves.toEqual(
      qualityRecords,
    );
  });

  it("submits quality through the existing annotation task API", async () => {
    const result = { ruleCheckRecordId: 3 };
    mocks.submitAnnotationTaskQualityApi.mockResolvedValue(result);

    await expect(submitScenarioQualityApi("task-1")).resolves.toEqual(result);
    expect(mocks.submitAnnotationTaskQualityApi).toHaveBeenCalledWith("task-1");
  });
});
