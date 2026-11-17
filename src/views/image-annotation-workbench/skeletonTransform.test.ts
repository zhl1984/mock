import { describe, expect, it } from "vitest";
import { scaleSkeleton, type SkeletonResizeHandle } from "./skeletonTransform";
import type { ImageAnnotationResult } from "./types";

const original: ImageAnnotationResult = {
  id: "skeleton",
  label: "人体",
  order: 1,
  visible: true,
  isAiSuggestion: false,
  shape: "skeleton",
  x: 20,
  y: 30,
  width: 20,
  height: 40,
  points: [
    { x: 20, y: 30 },
    { x: 40, y: 70 },
    { x: 25, y: 50 },
  ],
};

describe("骨骼自由缩放", () => {
  it.each<SkeletonResizeHandle>(["nw", "n", "ne", "e", "se", "s", "sw", "w"])(
    "%s 控制点自由改变对应轴并保持各点相对位置",
    (mode) => {
      const dx = mode.includes("w") ? -10 : mode.includes("e") ? 10 : 0;
      const dy = mode.includes("n") ? -20 : mode.includes("s") ? 20 : 0;
      const result = scaleSkeleton(original, mode, dx, dy);
      expect(result.width).toBeCloseTo(
        mode.includes("w") || mode.includes("e") ? 30 : 20,
      );
      expect(result.height).toBeCloseTo(
        mode.includes("n") || mode.includes("s") ? 60 : 40,
      );
      expect((result.points![2].x - result.x) / result.width).toBeCloseTo(0.25);
      expect((result.points![2].y - result.y) / result.height).toBeCloseTo(0.5);
      if (mode.includes("w")) expect(result.x + result.width).toBeCloseTo(40);
      if (mode.includes("e")) expect(result.x).toBeCloseTo(20);
      if (mode.includes("n")) expect(result.y + result.height).toBeCloseTo(70);
      if (mode.includes("s")) expect(result.y).toBeCloseTo(30);
      expect(original.points).toEqual([
        { x: 20, y: 30 },
        { x: 40, y: 70 },
        { x: 25, y: 50 },
      ]);
    },
  );
  it("角点不锁定原比例，全部点约束在画布内且不能翻转", () => {
    const stretched = scaleSkeleton(original, "se", 10, 0);
    expect(stretched.width).toBe(30);
    expect(stretched.height).toBe(40);
    for (const delta of [500, -500]) {
      const result = scaleSkeleton(original, "se", delta, delta / 3);
      expect(result.width).toBeGreaterThan(0);
      for (const point of result.points!) {
        expect(point.x).toBeGreaterThanOrEqual(0);
        expect(point.x).toBeLessThanOrEqual(100);
        expect(point.y).toBeGreaterThanOrEqual(0);
        expect(point.y).toBeLessThanOrEqual(100);
      }
    }
  });
});
