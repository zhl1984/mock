import { describe, expect, it } from "vitest";

import { buildQualityReviewViews } from "../../templates/qualityReview";

describe("health quality history view", () => {
  it("hides deleted objects from location by marking the row", () => {
    const views = buildQualityReviewViews(
      {
        current: null,
        history: {
          list: [
            {
              id: 1,
              reviewerName: "张三",
              recordTime: "2026-11-05T10:10:00+08:00",
              issues: [
                {
                  id: 2,
                  trackId: "track-01",
                  annotationObjectId: null,
                  annotationObjectName: "病灶",
                  issueLevel: "MUST_FIX",
                  description: "对象已删除",
                },
              ],
            },
          ],
        },
      },
      [],
      (key) => key,
    );
    expect(views.groups[0]?.issues[0]?.deleted).toBe(true);
  });
});
