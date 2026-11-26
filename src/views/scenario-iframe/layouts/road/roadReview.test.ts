import { describe, expect, it, vi } from "vitest";
const { getQualityRecords } = vi.hoisted(() => ({
  getQualityRecords: vi.fn(),
}));
vi.mock("../../api", () => ({ scenarioIframeApi: { getQualityRecords } }));
import {
  findRoadIssue,
  loadRoadReviews,
  readRoadTargetIndex,
  roadReviewerDisplay,
} from "./roadReview";

describe("PC 审核批注的身份匹配", () => {
  it("区分未领取、姓名缺失和已知审核人，不把旁观者显示为审核人", () => {
    const current = {
      qualityTaskId: 1333,
      reviewerId: null,
      reviewerName: null,
    };
    const user = { id: 7, userName: "当前用户" };
    const translate = (key: string) =>
      key === "taskManagement.taskDetail.fields.unassigned" ? "未领取" : key;
    expect(roadReviewerDisplay(current, user, translate)).toBe("未领取");
    expect(
      roadReviewerDisplay({ ...current, qualityTaskId: null }, user, translate),
    ).toBe("—");
    expect(
      roadReviewerDisplay({ ...current, reviewerId: 7 }, user, translate),
    ).toBe("当前用户");
    expect(
      roadReviewerDisplay({ ...current, reviewerId: 8 }, user, translate),
    ).toBe("#8");
    expect(
      roadReviewerDisplay(
        { ...current, reviewerId: 8, reviewerName: "审核员" },
        user,
        translate,
      ),
    ).toBe("审核员");
  });
  it("标注任务的当前问题和每一页历史都限定到同一个样本", async () => {
    getQualityRecords
      .mockResolvedValueOnce({
        current: null,
        history: { list: [{ roundNo: 2 }], total: 2 },
      })
      .mockResolvedValueOnce({
        current: null,
        history: { list: [{ roundNo: 1 }], total: 2 },
      });
    const result = await loadRoadReviews(
      {
        sessionId: "s",
        taskId: "610",
        qualityTaskId: "",
        itemId: "42",
        itemName: "",
        target: null,
        dataSource: "real",
        canCreate: false,
      },
      () => true,
    );
    for (const pageNo of [1, 2]) {
      expect(getQualityRecords).toHaveBeenNthCalledWith(pageNo, "610", {
        itemId: "42",
        pageNo,
        pageSize: 100,
      });
    }
    expect(result.history.list).toHaveLength(2);
  });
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
