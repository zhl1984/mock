import { createApp, h, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getResultPanelWidth, useWorkbenchLayout } from "./useWorkbenchLayout";

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllGlobals();
});

describe("2D画布布局", () => {
  it("内容面板保持200～400px，图标栏和边框单独预留，范围内画布保持16:9", () => {
    for (const width of [1062, 1162, 1262]) {
      const panel = getResultPanelWidth(width, 450, 12);
      expect((width - panel - 12) / 450).toBeCloseTo(16 / 9);
      const contentWidth = panel - 48 - 2;
      expect(contentWidth).toBeGreaterThanOrEqual(200);
      expect(contentWidth).toBeLessThanOrEqual(400);
    }
    expect(getResultPanelWidth(900, 450, 12) - 48 - 2).toBe(200);
    expect(getResultPanelWidth(1400, 450, 12) - 48 - 2).toBe(400);
    expect(getResultPanelWidth(900, 450, 12, 64) - 64 - 2).toBe(200);
  });

  it("响应容器和时间轴高度变化，重新显示恢复计算并清理观察器", async () => {
    let notifyResize!: () => void;
    let pendingFrame: FrameRequestCallback | undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    const cancelFrame = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          notifyResize = callback;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      pendingFrame = callback;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);
    const container = document.createElement("div");
    container.style.rowGap = "12px";
    const canvas = document.createElement("section");
    let width = 1112;
    let height = 450;
    container.getBoundingClientRect = () => new DOMRect(0, 0, width, 600);
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 800, height);
    const stage = ref<HTMLElement>(container);
    const canvasRef = ref<HTMLElement>(canvas);
    const app = createApp({
      setup() {
        const layout = useWorkbenchLayout(
          () => stage.value,
          () => canvasRef.value,
        );
        return () => h("div", { style: layout.style.value });
      },
    });
    const host = document.createElement("div");
    app.mount(host);
    cleanups.push(() => app.unmount());
    const panelWidth = () =>
      Number.parseFloat(
        host.firstElementChild!.getAttribute("style")!.split(":")[1]!,
      );
    // 开合只改变画布宽度，不改变计算输入，重开仍得到同一面板宽度。
    expect(panelWidth()).toBe(300);
    expect(observe.mock.calls.map(([element]) => element)).toEqual([
      container,
      canvas,
    ]);
    notifyResize();
    pendingFrame!(0);
    await nextTick();
    expect(panelWidth()).toBe(300);

    // 时间轴压缩画布高度后重新分配横向空间。
    height = 400;
    notifyResize();
    pendingFrame!(0);
    await nextTick();
    expect(panelWidth()).toBeCloseTo(388.889);
    width = 1500;
    notifyResize();
    pendingFrame!(0);
    await nextTick();
    expect(panelWidth()).toBe(450);
    width = 800;
    notifyResize();
    pendingFrame!(0);
    await nextTick();
    expect(panelWidth()).toBe(250);

    // 隐藏时不将面板压到下限，恢复布局后继续响应。
    height = 0;
    notifyResize();
    pendingFrame!(0);
    await nextTick();
    expect(panelWidth()).toBe(250);
    height = 450;
    width = 1112;
    notifyResize();
    pendingFrame!(0);
    await nextTick();
    expect(panelWidth()).toBe(300);
    notifyResize();
    cleanups.pop()!();
    expect(disconnect).toHaveBeenCalled();
    expect(cancelFrame).toHaveBeenCalledWith(1);
  });
});
