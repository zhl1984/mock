import { createApp, h, nextTick, ref } from "vue";
import { expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AnnotationCanvasControls from "@/views/image-annotation-workbench/components/AnnotationCanvasControls.vue";
import LaneLineScenePhotos from "./LaneLineScenePhotos.vue";

it("实景图按钮打开当前样本的图片并支持切换及编号跳转", async () => {
  const sample = ref(0);
  const open = ref<boolean>();
  const photos = [
    ["a1.jpg", "a2.jpg", "a3.jpg"],
    ["b1.jpg", "b2.jpg", "b3.jpg"],
  ];
  const container = document.createElement("div");
  const app = createApp({
    render: () => [
      h(AnnotationCanvasControls, {
        showLabels: false,
        onlySelected: false,
        showAnnotations: true,
        viewDisabled: false,
        zoomInDisabled: false,
        zoomOutDisabled: false,
        scenePhotosOpen: open.value,
        onToggleScenePhotos: () => (open.value = !open.value),
      }),
      open.value &&
        h(LaneLineScenePhotos, {
          key: sample.value,
          photos: photos[sample.value]!,
          onClose: () => (open.value = false),
        }),
    ],
  });
  app.use(i18n).mount(container);
  const button = (label: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const image = () => container.querySelector("img")?.getAttribute("src");

  try {
    expect(button("实景图")).toBeNull();
    open.value = false;
    await nextTick();
    button("实景图")!.click();
    await nextTick();
    expect(image()).toBe("a1.jpg");
    expect(button("上一张实景图")!.disabled).toBe(true);

    button("下一张实景图")!.click();
    await nextTick();
    expect(image()).toBe("a2.jpg");
    const input = container.querySelector<HTMLInputElement>("input")!;
    input.value = "3";
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await nextTick();
    expect(image()).toBe("a3.jpg");
    expect(button("下一张实景图")!.disabled).toBe(true);

    const preview = document.body.querySelector("dialog")!;
    preview.showModal = () => preview.setAttribute("open", "");
    preview.close = () => {
      preview.removeAttribute("open");
      preview.dispatchEvent(new Event("close"));
    };
    button("放大视角 5")!.dispatchEvent(new MouseEvent("dblclick"));
    await nextTick();
    expect(preview.open).toBe(true);
    expect(
      preview.querySelector('img[alt="视角 5"]')?.getAttribute("src"),
    ).toBe("a3.jpg");
    preview.querySelector<HTMLButtonElement>("button")!.click();
    await nextTick();
    expect(preview.open).toBe(false);
    expect(image()).toBe("a3.jpg");

    sample.value = 1;
    await nextTick();
    expect(image()).toBe("b1.jpg");
    button("关闭实景图")!.click();
    await nextTick();
    expect(image()).toBeUndefined();
  } finally {
    app.unmount();
  }
});

it("播放可暂停，重播从首张开始并在末张停止", async () => {
  vi.useFakeTimers();
  const container = document.createElement("div");
  const app = createApp({
    render: () =>
      h(LaneLineScenePhotos, { photos: ["1.jpg", "2.jpg", "3.jpg"] }),
  });
  app.use(i18n).mount(container);
  const button = (label: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const image = () => container.querySelector("img")?.getAttribute("src");

  try {
    button("播放")!.click();
    vi.advanceTimersByTime(1000);
    await nextTick();
    expect(image()).toBe("2.jpg");

    button("暂停")!.click();
    vi.advanceTimersByTime(2000);
    expect(image()).toBe("2.jpg");

    button("重播")!.click();
    await nextTick();
    expect(image()).toBe("1.jpg");
    vi.advanceTimersByTime(2000);
    await nextTick();
    expect(image()).toBe("3.jpg");
    expect(button("暂停")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);

    button("重播")!.click();
    await nextTick();
    button("下一张实景图")!.click();
    vi.advanceTimersByTime(3000);
    await nextTick();
    expect(image()).toBe("2.jpg");
  } finally {
    app.unmount();
    vi.useRealTimers();
  }
});
