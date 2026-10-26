import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ActivityTimer } from "./timer";

let now = 0;
beforeEach(() => {
  vi.useFakeTimers();
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("corrects callback cost against the expected refresh deadline", () => {
  const tick = vi.fn(() => {
    now += 200;
  });
  const timer = new ActivityTimer({ onTick: tick });
  timer.resume();
  now = 1000;
  vi.advanceTimersByTime(1000);
  expect(tick).toHaveBeenLastCalledWith({ seconds: 1, formatted: "00:00:01" });
  now = 2000;
  vi.advanceTimersByTime(800);
  expect(tick).toHaveBeenCalledTimes(2);
  timer.destroy();
  expect(vi.getTimerCount()).toBe(0);
});

it("skips missed refreshes and uses actual seconds with a custom formatter", () => {
  const tick = vi.fn();
  const timer = new ActivityTimer({
    intervalMs: 500,
    format: (seconds) => `${seconds}s`,
    onTick: tick,
  });
  timer.resume();
  now = 5200;
  vi.advanceTimersByTime(500);
  expect(tick).toHaveBeenCalledExactlyOnceWith({ seconds: 5, formatted: "5s" });
  timer.pause();
  now = 15000;
  expect(timer.seconds).toBe(5);
  expect(timer.formatted).toBe("5s");
  timer.resume();
  now = 15800;
  expect(timer.seconds).toBe(6);
  timer.destroy();
  timer.resume();
  expect(vi.getTimerCount()).toBe(0);
});

it("formats hours beyond 24 and does not schedule without a subscriber", () => {
  const timer = new ActivityTimer({});
  timer.resume();
  now = 90061000;
  expect(timer.formatted).toBe("25:01:01");
  expect(timer.elapsed()).toBe(90061000);
  expect(vi.getTimerCount()).toBe(0);
  timer.destroy();
});

it.each([0, -1, NaN, Infinity, 2147483648])(
  "rejects invalid refresh interval %s",
  (intervalMs) => {
    expect(() => new ActivityTimer({ intervalMs })).toThrow(RangeError);
  },
);
