import { createApp, defineComponent, h, nextTick, type App } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { message } from "ant-design-vue";
import { useVisualization, type Visualization } from "./useVisualization";
import { samples } from "./model";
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
    expect(state.stats.value.annotated).toBe(4);
    await vi.advanceTimersByTimeAsync(720);
    expect(state.stats.value.annotated).toBe(84);
    state.goTo(1);
    await vi.advanceTimersByTimeAsync(720);
    expect(state.stats.value.annotated).toBe(24);
  });
  it("starts automatically with panels collapsed and loops from R5 to R0", async () => {
    expect(state.playing.value).toBe(true);
    expect(state.samplePanelOpen.value).toBe(false);
    expect(state.chartPanelOpen.value).toBe(false);
    expect(state.contours.value).toBe(true);
    expect(state.circles.value).toBe(true);
    expect(state.labels.value).toBe(true);
    await vi.advanceTimersByTimeAsync(31000);
    expect(state.round.value).toBe(5);
    await vi.advanceTimersByTimeAsync(6000);
    expect(state.round.value).toBe(0);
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
    expect(state.stats.value.count).toBe(3000);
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
});
