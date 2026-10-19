import { dimensions, type ClipSample, type Dimension } from "./model";
import { labelColor } from "./colors";

export interface DimensionLabel {
  value: string;
  x: number;
  y: number;
  color: string;
}

/** 仅使用可见样本定位，不将 Mock 空间类别误作标签维度。 */
export function dimensionLabels(
  rows: ClipSample[],
  dimension: Dimension | "all",
): DimensionLabel[] {
  if (dimension === "all") return [];
  const groups = new Map<string, { x: number; y: number; count: number }>();
  for (const sample of rows) {
    const value = sample[dimension];
    const group = groups.get(value) ?? { x: 0, y: 0, count: 0 };
    group.x += sample.x;
    group.y += sample.y;
    group.count += 1;
    groups.set(value, group);
  }
  return dimensions
    .find((item) => item.key === dimension)!
    .values.flatMap((value) => {
      const group = groups.get(value);
      return group
        ? [
            {
              value,
              x: group.x / group.count,
              y: group.y / group.count,
              color: labelColor(dimension, value),
            },
          ]
        : [];
    });
}
