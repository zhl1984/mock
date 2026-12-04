import { expect, it } from "vitest";
import {
  findWorkflowApis,
  getWorkflowApi,
  workflowApiId,
} from "./workflow-api-catalog";

it("only offers APIs that represent workflow steps while resolving old draft references", () => {
  const available = findWorkflowApis("").map(workflowApiId);
  expect(available).toContain("POST /api/dataset-imports/{importId}/start");
  expect(available).toContain("GET /api/datasets/{datasetId}/items");
  expect(available).toContain("POST /api/api/exports");
  expect(available).not.toContain("GET /api/projects");
  expect(available).not.toContain("POST /api/task/{taskId}/claim");
  expect(findWorkflowApis("part-urls")).toEqual([]);
  expect(getWorkflowApi("POST /api/task/{taskId}/claim")?.name).toBe(
    "当前成员领取待开始任务",
  );
});
