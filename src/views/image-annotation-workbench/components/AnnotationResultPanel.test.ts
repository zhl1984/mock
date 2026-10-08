import { createApp, defineComponent, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import AnnotationResultPanel from "./AnnotationResultPanel.vue";
import type { ImageAnnotationResult } from "../types";

type ResultPanelExpose = {
  focusResult: (result: ImageAnnotationResult) => Promise<void>;
};

const mountedApps: Array<() => void> = [];

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

describe("AnnotationResultPanel", () => {
  it("聚焦对象时切回标注对象并打开对象属性", async () => {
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
    const selectedResultId = ref<string>();
    const panel = ref<ResultPanelExpose>();
    const host = defineComponent({
      setup: () => () =>
        h(AnnotationResultPanel, {
          ref: panel,
          results: [result],
          selectedResultId: selectedResultId.value,
        }),
    });
    const container = document.createElement("div");
    document.body.append(container);
    const app = createApp(host);
    app.use(i18n).use(Antd).mount(container);
    mountedApps.push(() => app.unmount());

    const commentsTab = container.querySelector<HTMLElement>(
      '[role="tab"][aria-label="质检批注"]',
    );
    commentsTab?.click();
    await nextTick();
    expect(container.querySelector(".arp-header strong")?.textContent).toBe(
      "质检批注",
    );

    selectedResultId.value = result.id;
    await nextTick();
    await panel.value?.focusResult(result);
    await nextTick();

    expect(container.querySelector(".arp-header strong")?.textContent).toBe(
      "标注对象",
    );
    expect(container.textContent).toContain("对象属性");
    const focusedResult = container.querySelector<HTMLElement>(
      '[data-result-id="result-1"]',
    );
    expect(focusedResult?.classList.contains("arp-result--selected")).toBe(
      true,
    );
    expect(document.activeElement).toBe(focusedResult);
  });
});
