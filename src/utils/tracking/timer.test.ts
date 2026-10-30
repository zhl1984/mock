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

it("keeps the remaining refresh time after pause and resume", () => {
  const tick = vi.fn();
  const timer = new ActivityTimer({ intervalMs: 5000, onTick: tick });
  timer.resume();
  now = 5000;
  vi.advanceTimersByTime(5000);
  tick.mockClear();
  now = 7000;
  timer.pause();
  timer.resume();
  now = 9999;
  vi.advanceTimersByTime(2999);
  expect(tick).not.toHaveBeenCalled();
  now = 10000;
  vi.advanceTimersByTime(1);
  expect(tick).toHaveBeenCalledOnce();
  timer.destroy();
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

it("excludes a long pause from the remaining refresh interval", () => {
  const tick = vi.fn();
  const timer = new ActivityTimer({ intervalMs: 5000, onTick: tick });
  timer.resume();
  now = 3000;
  vi.advanceTimersByTime(3000);
  timer.pause();
  now = 23000;
  vi.advanceTimersByTime(20000);
  timer.pause(); // 重复暂停不得改变剩余间隔。
  timer.resume();
  now = 24999;
  vi.advanceTimersByTime(1999);
  expect(tick).not.toHaveBeenCalled();
  now = 25000;
  vi.advanceTimersByTime(1);
  expect(tick).toHaveBeenCalledExactlyOnceWith({
    seconds: 5,
    formatted: "00:00:05",
  });
  timer.destroy();
});

it("emits the final snapshot once on destroy and cannot restart from its callback", () => {
  const tick = vi.fn(() => timer.resume());
  const timer = new ActivityTimer({ intervalMs: 5000, onTick: tick });
  timer.resume();
  now = 3700;
  timer.destroy();
  expect(tick).toHaveBeenCalledExactlyOnceWith({
    seconds: 3,
    formatted: "00:00:03",
  });
  timer.destroy();
  expect(tick).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  now = 10000;
  expect(timer.elapsed()).toBe(3700);
});

it.each([0, -1, NaN, Infinity, 2147483648])(
  "rejects invalid refresh interval %s",
  (intervalMs) => {
    expect(() => new ActivityTimer({ intervalMs })).toThrow(RangeError);
  },
);
