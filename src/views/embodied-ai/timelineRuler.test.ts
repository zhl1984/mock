import { expect, it } from "vitest";
import { buildRulerTicks } from "./timelineRuler";
it("shows seconds and frame offsets at sufficient zoom", () => {
  const ticks = buildRulerTicks(9, 30, 3600);
  expect(ticks.find((t) => t.value === 1)?.label).toBe("00:01");
  expect(ticks.find((t) => t.label === "5f")?.value).toBeCloseTo(5 / 30);
  expect(ticks.some((t) => !t.major && !t.label)).toBe(true);
  expect(ticks.every((t) => t.value <= 9)).toBe(true);
});
it("adapts to long videos without creating a tick per frame", () => {
  const ticks = buildRulerTicks(3600, 30, 1200);
  expect(ticks.length).toBeLessThan(150);
  expect(ticks.some((t) => t.label === "05:00")).toBe(true);
});
it("handles invalid metadata and different frame rates", () => {
  expect(buildRulerTicks(0, 30, 1000)).toEqual([]);
  expect(buildRulerTicks(9, 0, 1000)).toEqual([]);
  const tick = buildRulerTicks(3, 24, 2400).find((t) => t.label === "5f");
  expect(tick?.value).toBeCloseTo(5 / 24);
});
