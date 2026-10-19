import { describe, expect, it } from "vitest";
import { dimensions, samples } from "./model";
import { dimensionLabels } from "./labels";
import { labelColor } from "./colors";

describe("dimension cluster labels", () => {
  it("switches all six dimensions to their own visible values and colors", () => {
    for (const dimension of dimensions) {
      const labels = dimensionLabels(samples, dimension.key);
      expect(labels.map((label) => label.value)).toEqual(dimension.values);
      for (const label of labels) {
        expect(label.color).toBe(labelColor(dimension.key, label.value));
        expect(Number.isFinite(label.x) && Number.isFinite(label.y)).toBe(true);
      }
    }
  });
  it("locates labels using only visible matching samples", () => {
    const rows = [
      { ...samples[0]!, weather: "雨", x: 10, y: 20 },
      { ...samples[1]!, weather: "雨", x: 30, y: 40 },
    ];
    expect(dimensionLabels(rows, "weather")).toEqual([
      { value: "雨", x: 20, y: 30, color: labelColor("weather", "雨") },
    ]);
    expect(dimensionLabels([], "weather")).toEqual([]);
    expect(dimensionLabels(rows, "all")).toEqual([]);
  });
});
