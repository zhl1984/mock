import { describe, expect, it, vi } from "vitest";
vi.mock("../../api", () => ({ scenarioIframeApi: {} }));
import { findRoadIssue, readRoadTargetIndex } from "./roadReview";

describe("PC 审核批注的身份匹配", () => {
  const issues = [
    { id: 1, annotationObjectId: 11, trackId: "same" },
    { id: 2, annotationObjectId: 12, trackId: "same" },
    { id: 3, annotationObjectId: null, trackId: null },
  ];

  it("同轨的不同标注不能互相回填，样本只取样本批注", () => {
    expect(findRoadIssue(issues, 12)?.id).toBe(2);
    expect(findRoadIssue(issues, 13)).toBeUndefined();
    expect(findRoadIssue(issues, null)?.id).toBe(3);
  });

  it("未就绪或损坏的索引不能把所有对象误判为已删除", () => {
    expect(readRoadTargetIndex(null)).toBeNull();
    expect(
      readRoadTargetIndex([{ annotationObjectId: "错", trackId: null }]),
    ).toBeNull();
    expect(readRoadTargetIndex([])).toEqual([]);
    expect(readRoadTargetIndex([issues[2]])).toBeNull();
    expect(
      readRoadTargetIndex([{ annotationObjectId: -1, trackId: null }]),
    ).toBeNull();
    expect(readRoadTargetIndex(issues.slice(0, 2))).toHaveLength(2);
  });
});
