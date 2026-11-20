import { createApp, h, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getSettingsPopoverPosition,
  useSettingsPopoverPosition,
} from "./useSettingsPopoverPosition";

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((stop) => stop());
  vi.unstubAllGlobals();
});

describe("设置面板定位", () => {
  it.each([1, 0.75])(
    "按工作区左边和底边定位，箭头指向按钮，保留高度比例%s",
    (ratio) => {
      expect(
        getSettingsPopoverPosition(
          new DOMRect(72, 72, 1200, 860),
          new DOMRect(12, 884, 48, 48),
          60,
          944,
          ratio,
        ),
      ).toEqual({
        left: 72,
        bottom: 12,
        height: 860 * ratio,
        arrowBottom: 24,
        arrowWidth: 12,
      });
    },
  );

  it("宿主偏移、窗口缩放、全屏及捕获滚动后重新定位，卸载释放监听", async () => {
    let notify!: () => void;
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          notify = callback;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    const button = document.createElement("button");
    const area = document.createElement("section");
    const tools = document.createElement("aside");
    let left = 72;
    let bottom = 700;
    area.getBoundingClientRect = () => new DOMRect(left, 72, 1000, bottom - 72);
    button.getBoundingClientRect = () =>
      new DOMRect(left - 60, bottom - 48, 48, 48);
    tools.getBoundingClientRect = () =>
      new DOMRect(left - 60, 72, 48, bottom - 72);
    const host = document.createElement("div");
    const trigger = ref<HTMLElement>();
    const app = createApp({
      setup() {
        const placement = useSettingsPopoverPosition(
          trigger,
          () => area,
          () => tools,
        );
        return () => h("div", { style: placement.style.value });
      },
    });
    app.mount(host);
    trigger.value = button;
    await nextTick();
    const style = () => (host.firstElementChild as HTMLElement).style;
    expect(style().getPropertyValue("--wsp-left")).toBe("72px");
    expect(style().getPropertyValue("--wsp-arrow-width")).toBe("12px");
    expect(style().getPropertyValue("--wsp-arrow-bottom")).toBe("24px");
    for (const event of ["resize", "fullscreenchange", "scroll"]) {
      left += 10;
      bottom -= 10;
      (event === "resize" ? window : document).dispatchEvent(new Event(event));
      await nextTick();
      expect(style().getPropertyValue("--wsp-left")).toBe(`${left}px`);
      expect(style().getPropertyValue("--wsp-bottom")).toBe(
        `${window.innerHeight - bottom}px`,
      );
    }
    left += 20;
    notify();
    await nextTick();
    expect(style().getPropertyValue("--wsp-left")).toBe(`${left}px`);
    app.unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
