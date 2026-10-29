import { describe, expect, it } from "vitest";

import type { QualityHistoryRecord } from "../../templates/qualityComment";
import { annotationIdFromHistoryRecord } from "./QcHistory";

function record(
  overrides: Partial<QualityHistoryRecord> = {},
): QualityHistoryRecord {
  return {
    qcId: "1",
    createdAt: "2026-10-29T00:00:00Z",
    reviewerName: "reviewer",
    content: "comment",
    severity: "MUST_FIX",
    annotationId: "ann-1",
    target: {
      scope: "OBJECT",
      objectId: "object-1",
      objectName: "object",
      annotationIds: ["ann-1"],
    },
    ...overrides,
  };
}

describe("annotationIdFromHistoryRecord", () => {
  it("returns the annotation id for an existing object record", () => {
    expect(annotationIdFromHistoryRecord(record())).toBe("ann-1");
  });

  it("clears selection for a sample record", () => {
    expect(
      annotationIdFromHistoryRecord(
        record({
          annotationId: "ignored",
          target: { scope: "SAMPLE", itemId: "item-1" },
        }),
      ),
    ).toBeNull();
  });

  it("does not locate a deleted object", () => {
    expect(
      annotationIdFromHistoryRecord(record({ objectExists: false })),
    ).toBeNull();
  });
});
