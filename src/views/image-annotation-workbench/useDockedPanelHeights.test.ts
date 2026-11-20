import { createApp, h, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fitPanelHeights,
  useDockedPanelHeights,
} from "./useDockedPanelHeights";

const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach((stop) => stop()));

describe("停靠区域高度", () => {
  it("保留最小200px，足够高时按用户比例分配，空间不足仍保持下限", () => {
    expect(fitPanelHeights([300, 300], 600)).toEqual([300, 300]);
    expect(fitPanelHeights([100, 300], 600)).toEqual([200, 400]);
    expect(fitPanelHeights([300, 300, 300], 500)).toEqual([200, 200, 200]);
    expect(fitPanelHeights([], 100)).toEqual([]);
  });

  it("分隔条只调节上下两区，夹紧200px并在失焦、关闭区域及卸载时清理", async () => {
    let layout!: ReturnType<typeof useDockedPanelHeights>;
    const keys = ref(["unfixed", "results", "attributes"]);
    const area = ref<HTMLElement>();
    const app = createApp({
      setup() {
        layout = useDockedPanelHeights(area, () => keys.value);
        return () =>
          h("div", { ref: area }, [
            h("div", {
              onPointerdown: (event: PointerEvent) => layout.start(event, 0),
              onKeydown: (event: KeyboardEvent) =>
                layout.handleKeydown(event, 0),
            }),
          ]);
      },
    });
    const host = document.createElement("div");
    app.mount(host);
    cleanups.push(() => app.unmount());
    Object.defineProperty(area.value!, "clientHeight", { get: () => 924 });
    await nextTick();
    const handle = area.value!.firstElementChild as HTMLElement;
    const release = vi.fn();
    Object.assign(handle, {
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => true,
      releasePointerCapture: release,
    });
    /** 模拟真实分隔条事件，其他区域高度应始终保留。 */
    function pointer(target: EventTarget, type: string, y: number) {
      const event = new MouseEvent(type, {
        button: 0,
        clientY: y,
        cancelable: true,
      });
      Object.defineProperty(event, "pointerId", { value: 1 });
      target.dispatchEvent(event);
    }
    pointer(handle, "pointerdown", 300);
    pointer(window, "pointermove", 350);
    expect(layout.heights.value).toEqual({
      unfixed: 350,
      results: 250,
      attributes: 300,
    });
    pointer(window, "pointermove", 600);
    expect(layout.heights.value).toEqual({
      unfixed: 400,
      results: 200,
      attributes: 300,
    });
    pointer(window, "pointermove", -1000);
    expect(layout.heights.value).toEqual({
      unfixed: 200,
      results: 400,
      attributes: 300,
    });
    window.dispatchEvent(new Event("blur"));
    pointer(window, "pointermove", 400);
    expect(layout.heights.value.unfixed).toBe(200);
    expect(release).toHaveBeenCalledWith(1);
    handle.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true }),
    );
    expect(layout.heights.value).toEqual({
      unfixed: 210,
      results: 390,
      attributes: 300,
    });
    pointer(handle, "pointerdown", 300);
    keys.value = ["unfixed", "results"];
    await nextTick();
    const current = { ...layout.heights.value };
    pointer(window, "pointermove", 1000);
    expect(layout.heights.value).toEqual(current);
    pointer(handle, "pointerdown", 300);
    cleanups.pop()!();
    expect(release).toHaveBeenCalledTimes(3);
  });
});
