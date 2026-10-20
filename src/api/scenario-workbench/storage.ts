import type { WorkbenchData } from "./index";

/** 先检查记录字段的基础类型，避免损坏缓存进入表格与详情格式化流程。 */
function hasFields(
  value: unknown,
  strings: string[],
  numbers: string[] = [],
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const row = value as Record<string, unknown>;
  return (
    strings.every((key) => typeof row[key] === "string") &&
    numbers.every(
      (key) => typeof row[key] === "number" && Number.isFinite(row[key]),
    )
  );
}

/** 持久化资源必须具备各模块需要的字段及状态；空数组是有效用户数据。 */
export function isWorkbenchData(value: unknown): value is WorkbenchData {
  if (!hasFields(value, ["assignmentTeam"])) return false;
  const common = ["key", "name"];
  return (
    Array.isArray(value.assets) &&
    value.assets.every(
      (row: unknown) =>
        hasFields(
          row,
          [
            ...common,
            "description",
            "modality",
            "storage",
            "createdAt",
            "updatedAt",
          ],
          ["sensorCount", "sampleCount", "completeness", "relatedProjects"],
        ) && ["ready", "processing", "warning"].includes(String(row.status)),
    ) &&
    Array.isArray(value.projects) &&
    value.projects.every(
      (row: unknown) =>
        hasFields(
          row,
          [
            ...common,
            "solution",
            "owner",
            "dataScale",
            "workflow",
            "updatedAt",
          ],
          ["quality", "progress"],
        ) &&
        ["pending", "running", "reviewing", "completed", "paused"].includes(
          String(row.status),
        ),
    ) &&
    Array.isArray(value.tasks) &&
    value.tasks.every(
      (row: unknown) =>
        hasFields(
          row,
          [...common, "type", "project", "assignee", "deadline", "createdAt"],
          ["quantity", "progress"],
        ) &&
        [
          "pending",
          "annotating",
          "reviewing",
          "rejected",
          "completed",
        ].includes(String(row.status)),
    ) &&
    Array.isArray(value.models) &&
    value.models.every(
      (row: unknown) =>
        hasFields(row, [
          ...common,
          "task",
          "framework",
          "version",
          "metric",
          "deployment",
          "relatedWorkflow",
          "updatedAt",
        ]) &&
        typeof row.productionVersion === "boolean" &&
        ["available", "training", "validating"].includes(String(row.status)),
    ) &&
    Array.isArray(value.evaluations) &&
    value.evaluations.every(
      (row: unknown) =>
        hasFields(row, [
          ...common,
          "model",
          "dataset",
          "metric",
          "score",
          "threshold",
          "createdAt",
        ]) && ["running", "completed", "failed"].includes(String(row.status)),
    ) &&
    Array.isArray(value.workflows) &&
    value.workflows.every(
      (row: unknown) =>
        hasFields(
          row,
          [
            ...common,
            "description",
            "version",
            "type",
            "project",
            "lastRun",
            "updatedAt",
          ],
          ["usageCount", "successRate"],
        ) &&
        Array.isArray(row.nodes) &&
        row.nodes.every((node) => typeof node === "string") &&
        ["running", "completed", "warning", "failed"].includes(
          String(row.status),
        ),
    )
  );
}
