import { describe, expect, it } from "vitest";
import { frameAtPresentedTime } from "./frames";

describe("native presented timestamp rounding", () => {
  it("keeps 24fps microsecond-rounded callbacks on the actual source frame", () => {
    const table = {
      timescale: 12288,
      frames: Array.from({ length: 96 }, (_, index) => ({
        ptsTicks: index * 512,
        durationTicks: 512,
      })),
    };
    for (let index = 0; index < 96; index++)
      expect(
        frameAtPresentedTime(table, Math.round((index / 24) * 1e6) / 1e6),
      ).toBe(index);
  });
  it("uses source presentation timestamps for uneven VFR intervals", () => {
    const table = {
      timescale: 90000,
      frames: [
        { ptsTicks: 0, durationTicks: 3600 },
        { ptsTicks: 3600, durationTicks: 7200 },
        { ptsTicks: 10800, durationTicks: 10800 },
      ],
    };
    expect(frameAtPresentedTime(table, 0.039999)).toBe(1);
    expect(frameAtPresentedTime(table, 0.119999)).toBe(2);
    expect(frameAtPresentedTime(table, 0)).toBe(0);
  });
});
