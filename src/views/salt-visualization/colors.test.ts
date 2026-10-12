import { describe, expect, it } from "vitest";
import { pointColor, candidateColor, roundColors } from "./colors";
import { sampleById, snapshots, samples } from "./model";

describe("selection round colors", () => {
  it("assigns six distinct round colors and preserves them in later snapshots", () => {
    expect(new Set(roundColors.map((entry) => entry.color)).size).toBe(6);
    for (const snapshot of snapshots) {
      for (const id of snapshot.newlySelectedIds) {
        const sample = sampleById.get(id)!;
        expect(pointColor(sample, snapshot)).toBe(
          roundColors[snapshot.round]!.color,
        );
        expect(pointColor(sample, snapshots[5]!)).toBe(
          roundColors[snapshot.round]!.color,
        );
        if (snapshot.round > 0)
          expect(pointColor(sample, snapshots[snapshot.round - 1]!)).toBe(
            candidateColor,
          );
      }
    }
  });
  it("keeps unselected samples neutral regardless of road category", () => {
    for (const sample of samples.filter(
      (sample) => snapshots[5]!.samples[sample.id]!.status === "candidate",
    ))
      expect(pointColor(sample, snapshots[5]!)).toBe(candidateColor);
  });
});
