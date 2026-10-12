import { describe, expect, it } from "vitest";
import { interpolateCoverage } from "./motion";
import { snapshots } from "./model";
import { isCovered } from "./selectors";

describe("coverage motion", () => {
  it("preserves exact endpoints forward and backward without mutating snapshots", () => {
    const before = snapshots[1]!.coverageCircles;
    const after = snapshots[4]!.coverageCircles;
    const saved = JSON.stringify([before, after]);
    expect(interpolateCoverage(before, after, 0)).toEqual(before);
    expect(interpolateCoverage(before, after, 1)).toEqual(after);
    expect(interpolateCoverage(after, before, 1)).toEqual(before);
    expect(JSON.stringify([before, after])).toBe(saved);
  });

  it("retains old coverage while new circles grow across consecutive rounds", () => {
    const before = snapshots[1]!.coverageCircles;
    const after = snapshots[2]!.coverageCircles;
    const midway = interpolateCoverage(before, after, 0.5);
    for (const circle of before) {
      expect(isCovered(circle, midway)).toBe(true);
      expect(
        midway.find((item) => item.sampleId === circle.sampleId)!.radius2D,
      ).toBeGreaterThanOrEqual(circle.radius2D);
    }
    const added = after.find(
      (circle) => !before.some((old) => old.sampleId === circle.sampleId),
    )!;
    expect(
      midway.find((circle) => circle.sampleId === added.sampleId)!.radius2D,
    ).toBe(added.radius2D / 2);
  });

  it("removes degenerate circles when resetting to an empty coverage", () => {
    expect(interpolateCoverage(snapshots[1]!.coverageCircles, [], 1)).toEqual(
      [],
    );
    expect(interpolateCoverage([], [], 0.5)).toEqual([]);
  });
});
