import { createApp, h, nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getImageAnnotationTemplateColors } from "@/api/image-annotation-skeleton";
import {
  provideAnnotationLabelColors,
  useAnnotationLabelColors,
} from "./useAnnotationLabelColors";
import type { ImageAnnotationResult } from "./types";

vi.mock("@/api/image-annotation-skeleton", () => ({
  getImageAnnotationTemplateColors: vi.fn(),
}));
const readColors = vi.mocked(getImageAnnotationTemplateColors);
const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.resetAllMocks();
});
const skeleton: Pick<ImageAnnotationResult, "label" | "skeleton"> = {
  label: "人体",
  skeleton: { labelId: "body", color: "#00d2aa", points: [], edges: [] },
};
/** 实际父子组件验证注入隔离和模板异步刷新，不依赖全局配色缓存。 */
function mountColors(provided = true) {
  let provider: ReturnType<typeof provideAnnotationLabelColors> | undefined;
  let consumer!: ReturnType<typeof useAnnotationLabelColors>;
  const child = {
    setup() {
      consumer = useAnnotationLabelColors();
      return () => h("span", consumer.getColor(skeleton));
    },
  };
  const app = createApp({
    setup() {
      if (provided) provider = provideAnnotationLabelColors();
      return () => h(child);
    },
  });
  const element = document.createElement("div");
  app.mount(element);
  cleanups.push(() => app.unmount());
  return { element, consumer, refresh: () => provider!.refresh() };
}

describe("2D模板标签颜色", () => {
  it("挂载自动加载，窗口聚焦刷新，卸载后不再发起请求", async () => {
    readColors.mockResolvedValue([
      { id: "body", label: "人体", color: "#123456" },
    ]);
    const view = mountColors();
    await vi.waitFor(() => expect(view.element.textContent).toBe("#123456"));
    expect(readColors).toHaveBeenCalledTimes(1);
    readColors.mockResolvedValue([
      { id: "body", label: "人体", color: "#abcdef" },
    ]);
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(view.element.textContent).toBe("#abcdef"));
    expect(readColors).toHaveBeenCalledTimes(2);
    cleanups.pop()!();
    window.dispatchEvent(new Event("focus"));
    expect(readColors).toHaveBeenCalledTimes(2);
  });

  it("ID优先于旧名称和颜色快照，普通标签按名称匹配", async () => {
    readColors.mockResolvedValue([
      { id: "old", label: "人体", color: "#000000" },
      { id: "body", label: "人体新名称", color: "#ff0000" },
      { id: "car", label: "小轿车", color: "#123456" },
    ]);
    const view = mountColors();
    await view.refresh();
    await nextTick();
    expect(view.element.textContent).toBe("#ff0000");
    expect(view.consumer.getColor("小轿车")).toBe("#123456");
    expect(
      view.consumer.getColor({ id: "body", label: "人体", color: "#00d2aa" }),
    ).toBe("#ff0000");
    expect(skeleton.skeleton?.color).toBe("#00d2aa");
  });

  it("刷新后所有消费者响应新颜色，失败保留已加载的配色", async () => {
    const view = mountColors();
    readColors.mockResolvedValue([
      { id: "body", label: "人体", color: "#ff0000" },
    ]);
    await view.refresh();
    readColors.mockResolvedValue([
      { id: "body", label: "人体", color: "#9b51e0" },
    ]);
    await view.refresh();
    await nextTick();
    expect(view.element.textContent).toBe("#9b51e0");
    const warning = vi
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    readColors.mockRejectedValue(new Error("offline"));
    await view.refresh();
    expect(view.consumer.getColor(skeleton)).toBe("#9b51e0");
    expect(warning).toHaveBeenCalledOnce();
    warning.mockRestore();
  });

  it("不同工作台独立，未提供上下文时使用对象快照及原有标签默认色", async () => {
    readColors.mockResolvedValue([
      { id: "body", label: "人体", color: "#ff0000" },
    ]);
    const first = mountColors();
    await first.refresh();
    const second = mountColors();
    const standalone = mountColors(false);
    expect(first.consumer.getColor(skeleton)).toBe("#ff0000");
    expect(second.consumer.getColor(skeleton)).toBe("#00d2aa");
    expect(standalone.consumer.getColor(skeleton)).toBe("#00d2aa");
    expect(standalone.consumer.getColor("小轿车")).toBe("#2f80ed");
  });

  it("并发刷新不会被较早的响应覆盖", async () => {
    readColors.mockResolvedValueOnce([]);
    let resolveFirst!: (
      value: Awaited<ReturnType<typeof getImageAnnotationTemplateColors>>,
    ) => void;
    readColors.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const view = mountColors();
    const pending = view.refresh();
    readColors.mockResolvedValue([
      { id: "body", label: "人体", color: "#ff0000" },
    ]);
    await view.refresh();
    resolveFirst([{ id: "body", label: "人体", color: "#000000" }]);
    await pending;
    expect(view.consumer.getColor(skeleton)).toBe("#ff0000");
  });
});
