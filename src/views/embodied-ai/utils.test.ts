import { describe, expect, it } from "vitest";
import { embodiedMvpClips } from "@/mock/embodiedWorkspace";
import {
  completeClip,
  formatTimestamp,
  moveBox,
  parseTimestamp,
  timelineIssues,
  validRange,
} from "./utils";

describe("embodied annotation geometry and time", () => {
  it("rounds hundredths and rejects invalid timestamps", () => {
    expect(formatTimestamp(59.9996)).toBe("01:00.00");
    expect(formatTimestamp(3.933)).toBe("00:03.93");
    expect(formatTimestamp(3.996)).toBe("00:04.00");
    expect(formatTimestamp(0)).toBe("00:00.00");
    expect(parseTimestamp("00:01.15")).toBe(1.15);
    expect(parseTimestamp("00:60.000")).toBeNull();
    expect(validRange(2, 1, 9)).toBe(false);
    expect(validRange(0, 10, 9)).toBe(false);
  });
  it("reports full gaps for empty timelines and preserves outer coverage for nested clips", () => {
    expect(timelineIssues([], 9, 30)).toEqual([
      { type: "gap", start: 0, end: 9 },
    ]);
    const clip = embodiedMvpClips[0]!;
    const issues = timelineIssues(
      [
        { ...clip, start: 0, end: 9 },
        { ...clip, id: "nested", start: 2, end: 4 },
      ],
      9,
      30,
    );
    expect(issues).toEqual([{ type: "overlap", start: 2, end: 4 }]);
    expect(timelineIssues(embodiedMvpClips, 8.986, 30)).toEqual([]);
  });
  it("clamps move and resize inside the video without inverted boxes", () => {
    expect(moveBox([0.2, 0.2, 0.3, 0.4], "move", 4, -2)).toEqual([
      0.7, 0, 0.3, 0.4,
    ]);
    const resized = moveBox([0.2, 0.2, 0.3, 0.4], "nw", 4, 4);
    expect(resized[2]).toBeCloseTo(0.025);
    expect(resized[3]).toBeCloseTo(0.025);
    expect(resized[0] + resized[2]).toBeCloseTo(0.5);
  });
  it("requires target geometry and an in-range keyframe before completion", () => {
    const clip = structuredClone(embodiedMvpClips[0]!);
    expect(completeClip(clip)).toBe(true);
    expect(completeClip({ ...clip, target: undefined })).toBe(false);
    expect(completeClip({ ...clip, reasoning: " " })).toBe(false);
    clip.target!.keyframe = 99;
    expect(completeClip(clip)).toBe(false);
  });
});
