import { describe, expect, it } from "vitest";
import {
  pointColor,
  candidateColor,
  selectedColor,
  labelColor,
  activeSelection,
} from "./colors";
import { sampleById, snapshots, samples, dimensions } from "./model";

describe("selection status colors", () => {
  it("uses the same muted blue for all selected rounds without leaking future selection", () => {
    for (const snapshot of snapshots) {
      for (const id of snapshot.newlySelectedIds) {
        const sample = sampleById.get(id)!;
        expect(pointColor(sample, snapshot)).toBe(selectedColor);
        expect(pointColor(sample, snapshots[snapshots.length - 1]!)).toBe(
          selectedColor,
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
      (sample) =>
        snapshots[snapshots.length - 1]!.samples[sample.id]!.status ===
        "candidate",
    ))
      expect(pointColor(sample, snapshots[snapshots.length - 1]!)).toBe(
        candidateColor,
      );
  });
});

// 标签字典的色彩映射必须稳定，且不占用本轮新增的红色语义。
it("uses stable distinct non-current colors for each dimension", () => {
  for (const dimension of dimensions) {
    const colors = dimension.values.map((value) =>
      labelColor(dimension.key, value),
    );
    expect(new Set(colors).size).toBe(dimension.values.length);
    expect(colors).not.toContain(activeSelection.color);
    expect(colors).not.toContain(activeSelection.halo);
    for (const value of [...dimension.values].reverse()) {
      expect(labelColor(dimension.key, value)).toBe(
        colors[([...dimension.values] as readonly string[]).indexOf(value)],
      );
    }
  }
});
