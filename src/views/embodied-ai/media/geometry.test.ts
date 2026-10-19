import { expect, it } from "vitest";
import { displayGeometry, sourcePoint } from "./geometry";

it("keeps source points aligned in contain, cover and fullscreen sizes", () => {
  for (const dimensions of [
    [800, 600, 1920, 1080],
    [800, 600, 1080, 1920],
    [1920, 1080, 1920, 1080],
  ]) {
    for (const mode of ["contain", "cover"] as const) {
      const geometry = displayGeometry(
        dimensions[0]!,
        dimensions[1]!,
        dimensions[2]!,
        dimensions[3]!,
        mode,
      );
      expect(
        sourcePoint(
          geometry,
          geometry.left + geometry.width * 0.3,
          geometry.top + geometry.height * 0.7,
        ),
      ).toEqual([0.3, 0.7]);
    }
  }
});
it("rejects letterbox drawing and clamps an existing drag to the image", () => {
  const geometry = displayGeometry(800, 600, 1920, 1080, "contain");
  expect(sourcePoint(geometry, 400, 0)).toBeNull();
  expect(sourcePoint(geometry, 400, 0, true)).toEqual([0.5, 0]);
  expect(() => displayGeometry(0, 1, 1, 1, "cover")).toThrow();
});
