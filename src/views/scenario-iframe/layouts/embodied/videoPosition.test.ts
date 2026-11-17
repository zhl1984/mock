import { expect, it } from "vitest";
import {
  frameToTime,
  timeToFrame,
  readVideoMetadata,
  validVideoRange,
} from "./videoPosition";

const video = { duration: 10, totalFrameCount: 240, avgFps: 24 };
it("uses one-based rounded frames and clamps both ends", () => {
  expect(timeToFrame(0, video)).toBe(1);
  expect(timeToFrame(0.042, video)).toBe(2);
  expect(timeToFrame(10, video)).toBe(240);
  expect(frameToTime(1, video)).toBe(0);
  expect(frameToTime(2, video)).toBe(1 / 24);
  expect(frameToTime(0, video)).toBeNull();
  expect(frameToTime(2.5, video)).toBeNull();
  expect(frameToTime(241, video)).toBeNull();
  expect(frameToTime(1, null)).toBeNull();
});
it("rejects missing metadata and validates seconds without losing frame precision", () => {
  expect(readVideoMetadata({ ...video, avgFps: 0 })).toBeNull();
  expect(readVideoMetadata(video)).toEqual(video);
  expect(validVideoRange(0, 1 / 24, video, true)).toBe(true);
  expect(validVideoRange(0, 11, video, true)).toBe(false);
  expect(validVideoRange(1, 1, video, true)).toBe(false);
});
