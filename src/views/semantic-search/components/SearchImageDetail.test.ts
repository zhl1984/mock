import { createApp, h, nextTick, ref } from "vue";
import { createPinia } from "pinia";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import Page from "./SearchImageDetail.vue";
let dispose = () => {};
beforeEach(() => {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn(() => ({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});
afterEach(() => dispose());
describe("检索图片统一详情预览", () => {
  it("同一层展示原图信息、缩略图和导航，点击图片不嵌套预览，Esc关闭并恢复滚动", async () => {
    const current = ref<string | undefined>("img-001");
    const container = document.createElement("div");
    document.body.append(container);
    const initialOverflow = document.body.style.overflow;
    const app = createApp({
      render: () =>
        h(Page, {
          sampleId: current.value,
          ids: ["img-001", "img-002"],
          onMove: (id: string) => {
            current.value = id;
          },
          onClose: () => {
            current.value = undefined;
          },
        }),
    });
    app.use(createPinia()).use(i18n).use(Antd);
    app.mount(container);
    dispose = () => {
      app.unmount();
      container.remove();
    };
    await nextTick();
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain("分辨率");
    expect(dialog.querySelector("img[alt]")).not.toBeNull();
    const thumbs = dialog.querySelectorAll<HTMLButtonElement>(
      'button[aria-label^="查看 img-"]',
    );
    expect(thumbs).toHaveLength(2);
    const rotate =
      dialog.querySelector<HTMLButtonElement>('[aria-label="旋转"]');
    expect(rotate).not.toBeNull();
    rotate!.click();
    await nextTick();
    expect(
      dialog.querySelector<HTMLElement>(".sid-original")?.style.transform,
    ).toContain("90deg");
    dialog.querySelector<HTMLButtonElement>('[aria-label="原图"]')!.click();
    await nextTick();
    expect(
      dialog.querySelector<HTMLButtonElement>('[aria-label="下载"]'),
    ).not.toBeNull();
    dialog.querySelector("img")!.click();
    await nextTick();
    expect(document.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(current.value).toBe("img-002");
    expect(
      dialog.querySelector('[aria-current="true"]')?.getAttribute("aria-label"),
    ).toBe("查看 img-002");
    dialog.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(current.value).toBeUndefined();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe(initialOverflow);
  });
});
