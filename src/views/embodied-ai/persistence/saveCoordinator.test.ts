import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveCoordinator, type SaveState } from "./saveCoordinator";

afterEach(() => vi.useRealTimers());

describe("serial autosave", () => {
  it("waits one second after the last edit, and flush saves immediately", async () => {
    vi.useFakeTimers();
    let state = { revision: 0, text: "" };
    const write = vi.fn(async () => {});
    const onState = vi.fn();
    const saver = new SaveCoordinator(
      { snapshot: () => state, write, onState },
      0,
    );
    state = { revision: 1, text: "a" };
    saver.changed();
    await vi.advanceTimersByTimeAsync(500);
    state = { revision: 2, text: "ab" };
    saver.changed();
    await vi.advanceTimersByTimeAsync(400);
    state = { revision: 3, text: "abc" };
    saver.changed();
    await vi.advanceTimersByTimeAsync(999);
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(write).toHaveBeenCalledExactlyOnceWith(
      { revision: 3, text: "abc" },
      0,
    );
    expect(saver.dirty).toBe(false);
    state = { revision: 4, text: "drag end" };
    saver.changed();
    await saver.flush();
    expect(write).toHaveBeenLastCalledWith(state, 3);
    saver.dispose();
  });
  it("old completion cannot clear newer dirty data or overlap transactions", async () => {
    let state = { revision: 1, text: "v1" };
    let release: (() => void) | undefined;
    const states: SaveState[] = [];
    const write = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const saver = new SaveCoordinator(
      {
        snapshot: () => state,
        write,
        onState: (status) => states.push(status),
      },
      0,
    );
    const pending = saver.flush();
    state = { revision: 2, text: "v2" };
    saver.changed();
    expect(write).toHaveBeenCalledTimes(1);
    release!();
    await Promise.resolve();
    expect(saver.dirty).toBe(true);
    expect(states).not.toContain("saved");
    expect(write).toHaveBeenLastCalledWith({ revision: 2, text: "v2" }, 1);
    release!();
    expect(await pending).toBe(true);
    expect(saver.savedRevision).toBe(2);
    expect(states.at(-1)).toBe("saved");
    saver.dispose();
  });
  it("failure preserves the last revision and permits explicit retry", async () => {
    const state = { revision: 2, text: "keep this" };
    const onState = vi.fn();
    const write = vi
      .fn()
      .mockRejectedValueOnce(new Error("quota"))
      .mockResolvedValueOnce(undefined);
    const saver = new SaveCoordinator(
      { snapshot: () => state, write, onState },
      1,
    );
    expect(await saver.flush()).toBe(false);
    expect(saver.savedRevision).toBe(1);
    expect(saver.dirty).toBe(true);
    expect(onState).toHaveBeenLastCalledWith("failed", expect.any(Error));
    expect(await saver.flush()).toBe(true);
    expect(saver.dirty).toBe(false);
    saver.dispose();
  });
  it("disposal cancels scheduled writes", async () => {
    vi.useFakeTimers();
    const write = vi.fn(async () => {});
    const saver = new SaveCoordinator(
      { snapshot: () => ({ revision: 1 }), write, onState: vi.fn() },
      0,
    );
    saver.changed();
    saver.dispose();
    await vi.runAllTimersAsync();
    expect(write).not.toHaveBeenCalled();
    expect(await saver.flush()).toBe(false);
  });
});
