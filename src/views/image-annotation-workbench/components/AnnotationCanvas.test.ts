import { createApp } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";

import AnnotationCanvas from "./AnnotationCanvas.vue";
import type { ImageAnnotationResult } from "../types";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("AnnotationCanvas", () => {
  it("移动工具下点击已有对象仍触发选择", () => {
    const selected = vi.fn();
    const result: ImageAnnotationResult = {
      id: "result-1",
      label: "车辆",
      order: 1,
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      visible: true,
      isAiSuggestion: false,
    };
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(AnnotationCanvas, {
      tool: "move",
      results: [result],
      onSelect: selected,
    });
    app.mount(container);
    mountedApps.push(() => app.unmount());

    container
      .querySelector<HTMLElement>(".ac-result")
      ?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));

    expect(selected).toHaveBeenCalledWith("result-1");
  });
});
