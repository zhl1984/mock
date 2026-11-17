import { describe, expect, it } from "vitest";
import { publishedResult } from "./result-test-fixtures";
import {
  filterPublishedResults,
  selectPublishedResult,
} from "./result-selection";

describe("数据集正式结果选择", () => {
  it("只保留当前数据集及精确样本身份，保留派生帧而不猜测原视频身份", () => {
    const frame = { ...publishedResult("frame"), sampleId: "video@1.5" };
    const otherDataset = { ...publishedResult("other-dataset"), datasetId: 13 };
    const values = [publishedResult("image"), frame, otherDataset];
    expect(
      filterPublishedResults(values, 12, "7").map((item) => item.id),
    ).toEqual(["image"]);
    expect(
      filterPublishedResults(values, 12, "video@1.5").map((item) => item.id),
    ).toEqual(["frame"]);
    expect(filterPublishedResults(values, 12, "video")).toEqual([]);
  });

  it("默认最新发布版本，切换项目选该项目最新版本，允许选择固定旧版本", () => {
    const values = [
      publishedResult("p1-v9", "P1", 9),
      publishedResult("p2-v1", "P2", 1, "2026-11-16T11:00:00Z"),
      publishedResult("p1-v10", "P1", 10),
    ];
    expect(selectPublishedResult(values)?.id).toBe("p2-v1");
    expect(selectPublishedResult(values, "P1")?.id).toBe("p1-v10");
    expect(selectPublishedResult(values, "P1", "p1-v9")?.id).toBe("p1-v9");
    expect(selectPublishedResult(values, "P1", "p2-v1")?.id).toBe("p1-v10");
    expect(selectPublishedResult(values, "missing")).toBeNull();
    expect(selectPublishedResult([])).toBeNull();
    expect(values.map((item) => item.id)).toEqual(["p1-v9", "p2-v1", "p1-v10"]);
  });
});
