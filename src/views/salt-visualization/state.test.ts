import { createApp, defineComponent, h, nextTick, type App } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { message } from "ant-design-vue";
import { useVisualization, type Visualization } from "./useVisualization";
import { samples, snapshots } from "./model";
let app: App, host: HTMLDivElement, state: Visualization;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.spyOn(message, "info").mockImplementation(() =>
    Object.assign(() => {}, {
      then: Promise.resolve().then.bind(Promise.resolve()),
    }),
  );
  host = document.createElement("div");
  document.body.append(host);
  app = createApp(
    defineComponent({
      setup() {
        state = useVisualization();
        return () => h("div");
      },
    }),
  );
  app.mount(host);
});
afterEach(() => {
  app.unmount();
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("SALT playback and shared state", () => {
  it("commits integer snapshot counts only after the transition, and rolls back", async () => {
    state.goTo(4);
    expect(state.stats.value.annotated).toBe(snapshots[0]!.annotatedIds.length);
    await vi.advanceTimersByTimeAsync(720);
    expect(state.stats.value.annotated).toBe(snapshots[4]!.annotatedIds.length);
    state.goTo(1);
    await vi.advanceTimersByTimeAsync(720);
    expect(state.stats.value.annotated).toBe(snapshots[1]!.annotatedIds.length);
  });
  it("starts automatically and settles into the final completed state", async () => {
    expect(state.playing.value).toBe(true);
    expect(state.samplePanelOpen.value).toBe(false);
    expect(state.chartPanelOpen.value).toBe(false);
    expect(state.contours.value).toBe(true);
    expect(state.circles.value).toBe(true);
    expect(state.labels.value).toBe(true);
    await vi.advanceTimersByTimeAsync(55000);
    expect(state.round.value).toBe(9);
    await vi.advanceTimersByTimeAsync(6000);
    expect(state.round.value).toBe(9);
    expect(state.completed.value).toBe(true);
    expect(state.playing.value).toBe(false);
    state.play();
    await vi.advanceTimersByTimeAsync(720);
    expect(state.round.value).toBe(0);
    expect(state.completed.value).toBe(false);
    expect(state.playing.value).toBe(true);
  });
  it("keeps autoplay after filtering and selection without mutating coverage", async () => {
    state.toggleFilter("weather", "雨");
    await nextTick();
    expect(state.playing.value).toBe(true);
    const before = { ...state.stats.value };
    const sample = state.ordered.value[40]!;
    state.samplePanelOpen.value = false;
    state.select(sample.id);
    expect(state.page.value).toBe(3);
    expect(state.samplePanelOpen.value).toBe(false);
    expect(state.activeId.value).toBe(sample.id);
    expect(state.stats.value).toEqual(before);
    state.clearFilters();
    await nextTick();
    expect(state.stats.value.count).toBe(10000);
  });
  it("clears excluded selection and prevents zero-result arithmetic errors", async () => {
    state.select(samples[0]!.id);
    state.toggleFilter("timeOfDay", "夜间");
    state.toggleFilter("lighting", "光照充足");
    await nextTick();
    expect(state.activeId.value).toBeNull();
    expect(state.stats.value.coverage).toBe("—");
    expect(message.info).toHaveBeenCalled();
  });
  it("pauses in background without jumping when returning", async () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(15000);
    expect(state.round.value).toBe(0);
    expect(state.playing.value).toBe(false);
    vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(state.round.value).toBe(0);
    await vi.advanceTimersByTimeAsync(6720);
    expect(state.round.value).toBe(1);
  });
  it("commits reduced-motion transitions without the animated delay", async () => {
    state.reduced.value = true;
    state.goTo(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.round.value).toBe(3);
    expect(state.transitioning.value).toBe(false);
  });
  it("keeps manual pause through filters, selection, seeking and visibility until play", async () => {
    state.pause();
    state.toggleFilter("weather", "晴");
    state.clearFilters();
    state.select(samples[0]!.id);
    state.goTo(2);
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(20000);
    expect(state.playing.value).toBe(false);
    expect(state.round.value).toBe(2);
    state.play();
    await vi.advanceTimersByTimeAsync(6720);
    expect(state.playing.value).toBe(true);
    expect(state.round.value).toBe(3);
  });
  it("stops pending transitions, returns to initial round and stays stopped", async () => {
    state.goTo(4);
    state.stop();
    expect(state.stopped.value).toBe(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(state.playing.value).toBe(false);
    expect(state.round.value).toBe(0);
    expect(state.targetRound.value).toBe(0);
    state.goTo(3);
    await vi.advanceTimersByTimeAsync(10000);
    expect(state.round.value).toBe(3);
    expect(state.playing.value).toBe(false);
    expect(state.stopped.value).toBe(true);
    state.play();
    expect(state.stopped.value).toBe(false);
  });
  it("allows a full final breathing interval and cancels completion when seeking away", async () => {
    state.goTo(9);
    await vi.advanceTimersByTimeAsync(720);
    expect(state.completed.value).toBe(false);
    await vi.advanceTimersByTimeAsync(3999);
    expect(state.completed.value).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(state.completed.value).toBe(true);
    state.play();
    state.goTo(9);
    state.pause();
    await vi.advanceTimersByTimeAsync(10000);
    expect(state.completed.value).toBe(false);
    state.goTo(2);
    await vi.advanceTimersByTimeAsync(10000);
    expect(state.completed.value).toBe(false);
    expect(state.round.value).toBe(2);
  });
  it("resets stopped metrics immediately and restores them only on play", async () => {
    state.goTo(4);
    await vi.advanceTimersByTimeAsync(720);
    const beforePause = { ...state.stats.value };
    state.pause();
    expect(state.stats.value).toEqual(beforePause);
    state.stop();
    expect(state.round.value).toBe(0);
    expect(state.stats.value).toEqual({
      count: 10000,
      added: 0,
      annotated: 0,
      coverage: "0%",
      covered: 0,
    });
    state.toggleFilter("weather", "晴");
    expect(state.stats.value.added).toBe(0);
    expect(state.stats.value.annotated).toBe(0);
    expect(state.stats.value.coverage).toBe("0%");
    state.clearFilters();
    state.play();
    expect(state.stats.value.added).toBe(snapshots[0]!.newlySelectedIds.length);
    expect(state.stats.value.annotated).toBe(snapshots[0]!.annotatedIds.length);
    expect(state.stats.value.coverage).not.toBe("0%");
  });
});
