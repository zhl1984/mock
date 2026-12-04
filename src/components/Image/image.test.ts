import { createApp, defineComponent, h, nextTick, ref } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import ImageViewer from "./ImageViewer.vue";
import ImageLoader from "./ImageLoader.vue";
import { i18n } from "@/locales";
const cleanups: Array<() => void> = [];
/** Mount real components with localization, without network access. */
function mount(component: ReturnType<typeof defineComponent>) {
  const container = document.createElement("div");
  const app = createApp(component);
  app.use(i18n);
  app.mount(container);
  cleanups.push(() => app.unmount());
  return container;
}
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
describe("image viewer behavior", () => {
  it("disables boundaries and emits an index when navigating", async () => {
    const change = vi.fn();
    const container = mount(
      defineComponent(
        () => () => h(ImageViewer, { data: ["a", "b"], onChange: change }),
      ),
    );
    const previous = container.querySelector<HTMLButtonElement>(".iv-prev")!;
    const next = container.querySelector<HTMLButtonElement>(".iv-next")!;
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    next.click();
    await nextTick();
    expect(change).toHaveBeenCalledWith(1);
    expect(next.disabled).toBe(true);
    expect(previous.disabled).toBe(false);
  });
  it("ignores the index for a single image and hides navigation", () => {
    const container = mount(
      defineComponent(() => () => h(ImageViewer, { data: "a", value: 99 })),
    );
    expect(container.querySelector(".iv-prev")).toBeNull();
    expect(container.querySelector(".iv-picture")).not.toBeNull();
  });
  it("does not request an image until load becomes true", async () => {
    const decode = vi.fn().mockResolvedValue(undefined);
    const construct = vi.fn();
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        constructor() {
          construct();
        }
        decode = decode;
      },
    );
    const enabled = ref(false);
    const container = mount(
      defineComponent(
        () => () => h(ImageLoader, { src: "a", load: enabled.value }),
      ),
    );
    expect(construct).not.toHaveBeenCalled();
    enabled.value = true;
    await nextTick();
    await Promise.resolve();
    await nextTick();
    expect(construct).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".il-image")?.getAttribute("src")).toBe("a");
  });
});
