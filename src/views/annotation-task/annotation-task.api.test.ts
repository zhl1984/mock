import { describe, expect, it } from "vitest";

import {
  ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE,
  getAnnotationTaskDetailApi,
  getAnnotationTaskListApi,
  getAnnotationTaskSamplesApi,
} from "@/api/annotation-task";

describe("annotation task API adapter", () => {
  it("includes reviewing in annotating statistics and filtering", async () => {
    const result = await getAnnotationTaskListApi({ status: "annotating" });

    expect(result.statistics.annotating).toBe(2);
    expect(result.list.some((task) => task.status === "reviewing")).toBe(true);
  });

  it("returns samples with the requested server page size", async () => {
    const result = await getAnnotationTaskSamplesApi("annotation-task-001");

    expect(result.pageSize).toBe(ANNOTATION_TASK_SAMPLE_DEFAULT_PAGE_SIZE);
    expect(result.list).toHaveLength(30);
    expect(result.total).toBe(120);
  });

  it("returns detail records separately from list data", async () => {
    const detail = await getAnnotationTaskDetailApi("annotation-task-003");

    expect(detail.validationRecords).toHaveLength(1);
    expect(detail.qualityRecords).toHaveLength(1);
  });
});
