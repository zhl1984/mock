import { describe, expect, it } from "vitest";

import type { Dataset } from "@/api/dataset";
import {
  buildDatasetDisplayRows,
  filterDatasetRows,
  paginateDatasetRows,
} from "@/views/dataset-management/utils";

const datasets: Dataset[] = [
  {
    id: "dataset-001",
    name: "通用文本数据集",
    code: "GENERAL_TEXT",
    description: "用于文本标注流程",
    type: "text",
    status: "enabled",
  },
  {
    id: "dataset-002",
    name: "图像质量数据集",
    code: "IMAGE_QUALITY",
    description: "用于图像质量检查",
    type: "image",
    status: "enabled",
  },
];

describe("buildDatasetDisplayRows", () => {
  it("adds the approved fallback display fields without changing source data", () => {
    const rows = buildDatasetDisplayRows(datasets);

    expect(rows[0]).toMatchObject({
      version: "1.0.0",
      projectReferenceCount: 0,
      sampleCount: 0,
    });
    expect(rows[0]).not.toBe(datasets[0]);
  });
});

describe("filterDatasetRows", () => {
  const rows = buildDatasetDisplayRows(datasets);

  it("returns every row when the normalized keyword is empty", () => {
    expect(filterDatasetRows(rows, "   ")).toEqual(rows);
  });

  it.each([
    ["通用文本", "dataset-001"],
    ["质量检查", "dataset-002"],
    ["  IMAGE ", "dataset-002"],
  ])("matches name, description, or type using keyword %s", (keyword, id) => {
    expect(filterDatasetRows(rows, keyword).map((row) => row.id)).toEqual([id]);
  });
});

describe("paginateDatasetRows", () => {
  const rows = buildDatasetDisplayRows(datasets);

  it("returns the requested page slice", () => {
    expect(paginateDatasetRows(rows, 2, 1)).toEqual([rows[1]]);
  });

  it("normalizes non-positive page values to the first page", () => {
    expect(paginateDatasetRows(rows, 0, 1)).toEqual([rows[0]]);
  });
});
