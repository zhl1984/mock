import { afterEach, expect, it, vi } from "vitest";
import { ActivitySession } from "./session";

/** 构造可观察的生命周期对象，验证协调行为而非具体业务。 */
function activity() {
  return { start: vi.fn(), pause: vi.fn(), resume: vi.fn(), destroy: vi.fn() };
}
afterEach(() => vi.restoreAllMocks());

it("validates all methods before invoking any activity", () => {
  const first = activity();
  const invalid = { ...activity(), resume: undefined };
  // 模拟 JavaScript 宿主或不可信接入方，验证运行时边界。
  expect(
    () =>
      new ActivitySession({
        activities: [first, invalid as unknown as ReturnType<typeof activity>],
      }),
  ).toThrow("activities[1].resume");
  expect(first.start).not.toHaveBeenCalled();
});

it("applies per-activity hidden policies and preserves manual pause", () => {
  let hidden = true;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  const first = activity();
  const second = activity();
  const session = new ActivitySession({
    activities: [first, { ...second, pauseWhenHidden: false }],
  });
  session.start();
  expect(first.start).toHaveBeenCalledOnce();
  expect(first.pause).toHaveBeenCalledOnce();
  expect(second.pause).not.toHaveBeenCalled();
  session.pause();
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(first.resume).not.toHaveBeenCalled();
  session.resume();
  session.resume();
  expect(first.resume).toHaveBeenCalledOnce();
  session.destroy();
  session.destroy();
  expect(first.destroy).toHaveBeenCalledOnce();
  expect(second.destroy).toHaveBeenCalledOnce();
  expect(() => session.start()).toThrow();
});

it("cleans up every object when one destroy fails", () => {
  const first = activity();
  const second = activity();
  first.destroy.mockImplementation(() => {
    throw new Error("cleanup failed");
  });
  const session = new ActivitySession({ activities: [first, second] });
  session.start();
  expect(() => session.destroy()).toThrow("ActivitySession cleanup failed");
  expect(second.destroy).toHaveBeenCalledOnce();
});
