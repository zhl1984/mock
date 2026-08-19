import { describe, expect, it } from "vitest";

import type { AnnotationTask } from "./types";
import {
  getAggregateStatus,
  getSampleIssueClass,
  matchesAggregateStatus,
} from "./utils";

const reviewingTask: AnnotationTask = {
  id: "task-1",
  projectId: "project-1",
  projectName: "项目",
  displayName: "任务",
  taskType: "normal",
  status: "reviewing",
  sampleCount: 1,
};

describe("annotation task utils", () => {
  it("groups reviewing into annotating", () => {
    expect(getAggregateStatus("reviewing")).toBe("annotating");
    expect(matchesAggregateStatus(reviewingTask, "annotating")).toBe(true);
    expect(matchesAggregateStatus(reviewingTask, "qualityChecking")).toBe(
      false,
    );
  });

  it("returns sample issue classes", () => {
    expect(getSampleIssueClass("mustFix")).toBe(
      "annotation-task-sample--must-fix",
    );
    expect(getSampleIssueClass("suggestion")).toBe(
      "annotation-task-sample--suggestion",
    );
    expect(getSampleIssueClass("none")).toBe("");
  });
});
