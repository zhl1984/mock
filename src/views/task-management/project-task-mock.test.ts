import { beforeEach, describe, expect, it } from "vitest";

import {
  applyProjectTaskReviewDecision,
  getProjectTaskMockRows,
} from "./project-task-mock";

const projectCode = "PJ202609220001";

beforeEach(() => {
  sessionStorage.clear();
});

describe("project task mock state", () => {
  it("默认数据覆盖标注和审核的全部任务状态", () => {
    const rows = getProjectTaskMockRows(projectCode);

    expect(rows.map((row) => `${row.type}:${row.status}`)).toEqual([
      "annotation:completed",
      "review:running",
      "annotation:running",
      "review:pending",
      "annotation:pending",
      "review:completed",
    ]);
  });

  it("审核开始前标注任务已完成且审核任务进行中", () => {
    const rows = getProjectTaskMockRows(projectCode);

    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });

  it("审核通过后审核任务完成并在当前标签页保持状态", () => {
    applyProjectTaskReviewDecision(projectCode, "project-task-2", "pass");

    const rows = getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "completed",
    );
    expect(
      sessionStorage.getItem("project-task-mocks:PJ202609220001"),
    ).toContain('"status":"completed"');
  });

  it("审核驳回后审核任务保持进行中且对应标注任务恢复进行中", () => {
    applyProjectTaskReviewDecision(projectCode, "project-task-2", "reject");

    const rows = getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "running",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });

  it("标注任务重新提交后变为已完成且审核任务保持进行中", async () => {
    applyProjectTaskReviewDecision(projectCode, "project-task-2", "reject");
    const { submitProjectAnnotationTask } = await import("./project-task-mock");

    submitProjectAnnotationTask(projectCode, "project-task-1");

    const rows = getProjectTaskMockRows(projectCode);
    expect(rows.find((row) => row.id === "project-task-1")?.status).toBe(
      "completed",
    );
    expect(rows.find((row) => row.id === "project-task-2")?.status).toBe(
      "running",
    );
  });
});
