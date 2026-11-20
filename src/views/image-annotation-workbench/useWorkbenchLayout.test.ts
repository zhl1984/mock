import { createApp, h, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWorkbenchLayout } from "./useWorkbenchLayout";

const cleanups: Array<() => void> = [];

/** 复用测试宿主，所有布局场景都通过真实Vue挂载和DOM事件验证。 */
function createLayoutApp(setup: () => () => ReturnType<typeof h>) {
  return createApp({ setup });
}
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.unstubAllGlobals();
});

describe("2D画布布局", () => {
  it("左边缘拖动调宽并保持手动尺寸，限制内容宽度并在各结束路径停止", async () => {
    const container = document.createElement("div");
    container.style.rowGap = "12px";
    container.getBoundingClientRect = () => new DOMRect(0, 0, 1112, 600);
    const canvas = document.createElement("section");
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 800, 450);
    const stage = ref<HTMLElement>(container);
    const open = ref(true);
    const host = document.createElement("div");
    const app = createLayoutApp(() => {
      const layout = useWorkbenchLayout(
        () => stage.value,
        () => canvas,
        () => open.value,
      );
      return () =>
        h("div", { style: layout.style.value }, [
          h("div", { onPointerdown: layout.startResize }),
        ]);
    });
    app.mount(host);
    cleanups.push(() => app.unmount());
    const root = host.firstElementChild as HTMLElement;
    const handle = root.firstElementChild as HTMLElement;
    const capture = vi.fn();
    const release = vi.fn();
    Object.assign(handle, {
      setPointerCapture: capture,
      hasPointerCapture: () => true,
      releasePointerCapture: release,
    });
    /** 使用实际DOM事件验证启动、窗口移动及取消，不直接调用内部实现。 */
    function pointer(
      target: EventTarget,
      type: string,
      x: number,
      button = 0,
      id = 1,
    ) {
      const event = new MouseEvent(type, {
        clientX: x,
        button,
        cancelable: true,
      });
      Object.defineProperty(event, "pointerId", { value: id });
      target.dispatchEvent(event);
    }
    const width = () => root.style.getPropertyValue("--iaw-result-panel-width");
    expect(width()).toBe("370px");
    pointer(handle, "pointerdown", 500, 2);
    expect(capture).not.toHaveBeenCalled();
    pointer(handle, "pointerdown", 500);
    pointer(window, "pointermove", 450);
    await nextTick();
    expect(width()).toBe("420px");
    expect(root.style.getPropertyValue("--iaw-panel-width-transition")).toBe(
      "none",
    );
    pointer(window, "pointermove", 100);
    await nextTick();
    expect(width()).toBe("450px");
    pointer(window, "pointermove", 1000);
    await nextTick();
    expect(width()).toBe("250px");
    pointer(window, "pointermove", 450);
    pointer(window, "pointerup", 450, 0, 2);
    pointer(window, "pointermove", 400);
    await nextTick();
    expect(width()).toBe("450px");
    pointer(window, "pointerup", 400);
    pointer(window, "pointermove", 200);
    await nextTick();
    expect(width()).toBe("450px");
    expect(release).toHaveBeenCalledWith(1);

    // 宿主替换也保留手动宽度，不再使用容器比例重新分配空间。
    const replacement = container.cloneNode() as HTMLElement;
    replacement.getBoundingClientRect = () => new DOMRect(0, 0, 1300, 600);
    stage.value = replacement;
    await nextTick();
    expect(width()).toBe("450px");
    for (const end of [
      "pointercancel",
      "lostpointercapture",
      "blur",
      "close",
    ]) {
      pointer(handle, "pointerdown", 500);
      if (end === "close") {
        open.value = false;
        await nextTick();
      } else if (end === "blur") window.dispatchEvent(new Event("blur"));
      else pointer(end === "lostpointercapture" ? handle : window, end, 500);
      pointer(window, "pointermove", 200);
      await nextTick();
      expect(width()).toBe("450px");
      open.value = true;
      await nextTick();
    }
    pointer(handle, "pointerdown", 500);
    cleanups.pop()!();
    expect(release).toHaveBeenCalledTimes(6);
    pointer(window, "pointermove", 200);
  });

  it.each([
    [900, 600],
    [1440, 900],
    [2560, 1440],
  ])(
    "defaults to 320px content at %ix%i and keeps width when canvas changes",
    async (width, height) => {
      const stage = ref<HTMLElement>();
      const canvas = ref<HTMLElement>();
      const open = ref(true);
      const host = document.createElement("div");
      const app = createLayoutApp(() => {
        const layout = useWorkbenchLayout(
          () => stage.value,
          () => canvas.value,
          () => open.value,
        );
        return () => h("div", { style: layout.style.value });
      });
      app.mount(host);
      cleanups.push(() => app.unmount());
      const panelWidth = () =>
        (host.firstElementChild as HTMLElement).style.getPropertyValue(
          "--iaw-result-panel-width",
        );
      expect(panelWidth()).toBe("370px");
      const container = document.createElement("div");
      container.getBoundingClientRect = () => new DOMRect(0, 0, width, height);
      const image = document.createElement("section");
      image.getBoundingClientRect = () =>
        new DOMRect(0, 0, width - 450, height - 150);
      stage.value = container;
      canvas.value = image;
      await nextTick();
      expect(panelWidth()).toBe("370px");
      for (const size of [0, 300, 1000]) {
        const nextCanvas = document.createElement("section");
        nextCanvas.getBoundingClientRect = () => new DOMRect(0, 0, size, size);
        canvas.value = nextCanvas;
        window.dispatchEvent(new Event("resize"));
        await nextTick();
        expect(panelWidth()).toBe("370px");
      }
      open.value = false;
      await nextTick();
      open.value = true;
      await nextTick();
      expect(panelWidth()).toBe("370px");
    },
  );
});
