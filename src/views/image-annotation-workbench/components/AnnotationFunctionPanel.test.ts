import { createApp, h, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import AnnotationFunctionPanel from "./AnnotationFunctionPanel.vue";
import type { FunctionPanelMode } from "../useFunctionPanels";

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((stop) => stop());
  document.body.replaceChildren();
});

describe("悬窗标题拖动", () => {
  it("在画布内移动并夹紧四边，按钮不启动拖动，失焦停止，停靠后不再移动", async () => {
    const canvas = document.createElement("div");
    const host = document.createElement("div");
    document.body.append(canvas, host);
    canvas.getBoundingClientRect = () => new DOMRect(100, 80, 800, 600);
    const mode = ref<FunctionPanelMode>("floating");
    const app = createApp(() =>
      h(
        AnnotationFunctionPanel,
        {
          mode: mode.value,
          title: "审核批注",
          canvasElement: canvas,
        },
        {
          default: () =>
            h("div", { class: "arp-content" }, [
              h("header", { class: "arp-header" }, [
                h("strong", "审核批注"),
                h("button", "操作"),
              ]),
            ]),
        },
      ),
    );
    app.mount(host);
    cleanups.push(() => app.unmount());
    const panel = canvas.querySelector<HTMLElement>('[role="region"]')!;
    const card = panel.firstElementChild as HTMLElement;
    const header = panel.querySelector<HTMLElement>("header")!;
    const capture = vi.fn();
    const release = vi.fn();
    Object.defineProperty(panel, "offsetParent", { get: () => canvas });
    card.getBoundingClientRect = () => new DOMRect(570, 80, 330, 420);
    Object.assign(panel, {
      setPointerCapture: capture,
      hasPointerCapture: () => true,
      releasePointerCapture: release,
    });
    /** 保留同一指针标识，事件从真实标题冒泡至悬窗捕获节点。 */
    function pointer(target: EventTarget, type: string, x: number, y: number) {
      const event = new MouseEvent(type, {
        button: 0,
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, "pointerId", { value: 1 });
      target.dispatchEvent(event);
    }
    await nextTick();
    expect(panel.style.width).toBe("320px");
    expect(panel.style.height).toBe("600px");
    // 默认与画布等高，先缩小窗口再验证标题可在剩余空间自由移动。
    const corner = panel.querySelector<HTMLElement>('[data-resize-edge="se"]')!;
    pointer(corner, "pointerdown", 800, 600);
    pointer(window, "pointermove", 700, 300);
    pointer(window, "pointerup", 700, 300);
    await nextTick();
    expect(panel.style.width).toBe("220px");
    expect(panel.style.height).toBe("300px");
    pointer(header.querySelector("button")!, "pointerdown", 600, 100);
    expect(capture).not.toHaveBeenCalled();
    pointer(header, "pointerdown", 600, 100);
    expect(capture).toHaveBeenCalledWith(1);
    pointer(window, "pointermove", 200, 200);
    await nextTick();
    expect(panel.style.left).toBe("80px");
    expect(panel.style.top).toBe("100px");
    pointer(window, "pointermove", -1000, -1000);
    await nextTick();
    expect(panel.style.left).toBe("0px");
    expect(panel.style.top).toBe("0px");
    pointer(window, "pointermove", 5000, 5000);
    await nextTick();
    expect(panel.style.left).toBe("580px");
    expect(panel.style.top).toBe("300px");
    window.dispatchEvent(new Event("blur"));
    pointer(window, "pointermove", 200, 200);
    await nextTick();
    expect(panel.style.left).toBe("580px");
    expect(release).toHaveBeenCalledWith(1);
    mode.value = "fixed";
    await nextTick();
    expect(canvas.querySelector('[role="region"]')).toBeNull();
    expect(host.querySelector('[role="region"]')).toBe(panel);
    expect(panel.style.left).toBe("");
    pointer(header, "pointerdown", 600, 100);
    expect(capture).toHaveBeenCalledTimes(1);
  });
});
