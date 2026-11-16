import { describe, expect, it } from "vitest";

import {
  buildQualityReviewViews,
  findCurrentQualityIssue,
  isQualityReviewTargetMissing,
  qualityIssueTargetKey,
} from "./qualityReview";

const issue = {
  id: 1,
  trackId: "track-01",
  annotationObjectId: null,
  annotationObjectName: "病灶1",
  issueLevel: "MUST_FIX" as const,
  description: "边界不清",
};

describe("quality review target", () => {
  it("uses box, track and sample as separate keys", () => {
    expect(qualityIssueTargetKey({ annotationObjectId: 9, trackId: "a" })).toBe(
      "box:9",
    );
    expect(qualityIssueTargetKey({ trackId: " a " })).toBe("track:a");
    expect(qualityIssueTargetKey({ trackId: "  " })).toBe("sample");
  });

  it("does not mark a target deleted before the host index arrives", () => {
    expect(isQualityReviewTargetMissing(issue, null)).toBe(false);
  });

  it("marks a missing box or track and keeps sample comments active", () => {
    expect(
      isQualityReviewTargetMissing(
        { ...issue, annotationObjectId: 9 },
        [{ annotationObjectId: 8, trackId: "track-01" }],
      ),
    ).toBe(true);
    expect(
      isQualityReviewTargetMissing(issue, [
        { annotationObjectId: 8, trackId: "other" },
      ]),
    ).toBe(true);
    expect(
      isQualityReviewTargetMissing(
        { ...issue, trackId: null },
        [],
      ),
    ).toBe(false);
  });

  it("refills the object issue and does not guess among several boxes", () => {
    const boxes = [
      { ...issue, id: 2, annotationObjectId: 11 },
      { ...issue, id: 3, annotationObjectId: 12 },
    ];
    expect(
      findCurrentQualityIssue(boxes, {
        scope: "OBJECT",
        objectId: "track-01",
        annotationIds: [11],
      })?.id,
    ).toBe(2);
    expect(
      findCurrentQualityIssue(boxes, {
        scope: "OBJECT",
        objectId: "track-01",
        annotationIds: ["canvas-uid"],
      }),
    ).toBeNull();
    expect(
      findCurrentQualityIssue([issue], {
        scope: "OBJECT",
        objectId: "track-01",
        annotationIds: [],
      })?.id,
    ).toBe(1);
  });

  it("builds current and history rows from grouped records", () => {
    const views = buildQualityReviewViews(
      {
        current: { reviewerName: "张三", editable: true, issues: [issue] },
        history: {
          list: [
            {
              id: 7,
              reviewerName: "张三",
              recordTime: "2026-11-05T10:10:00+08:00",
              issues: [{ ...issue, id: 6, trackId: null, annotationObjectName: null }],
            },
          ],
        },
      },
      [],
      (key) => key,
    );
    expect(views.current?.issues[0]?.deleted).toBe(true);
    expect(views.groups[0]?.issues[0]?.scope).toBe("SAMPLE");
    expect(views.groups[0]?.recordTimeDisplay).toContain("2026");
  });
});
