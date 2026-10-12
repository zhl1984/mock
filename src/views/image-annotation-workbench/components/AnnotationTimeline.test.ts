import { createApp, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it } from "vitest";

import AnnotationTimeline from "./AnnotationTimeline.vue";
import type { ImageAnnotationResult } from "../types";

const mountedApps: Array<() => void> = [];

afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  document.body.innerHTML = "";
});

const selectedResult: ImageAnnotationResult = {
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

/** 挂载带选中对象的时间轴，用于验证帧控制和缩放交互。 */
function mountTimeline(): HTMLElement {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(AnnotationTimeline, { selectedResult });
  app.use(Antd).mount(container);
  mountedApps.push(() => app.unmount());
  return container;
}

describe("AnnotationTimeline", () => {
  it("展示16帧并使用Ant Design按钮切换帧", async () => {
    const container = mountTimeline();
    expect(container.querySelectorAll(".atl-ruler button")).toHaveLength(16);
    expect(container.textContent).toContain("车辆1");
    expect(container.querySelectorAll(".atl-navigation .ant-btn")).toHaveLength(
      6,
    );

    container.querySelector<HTMLElement>('[title="末帧"]')?.click();
    await nextTick();
    expect(
      container
        .querySelector('[aria-label="第 16 帧"]')
        ?.classList.contains("atl-frame--active"),
    ).toBe(true);
  });

  it("在时间轴上滚动滚轮可调整横向缩放比例", async () => {
    const container = mountTimeline();
    const scrollArea =
      container.querySelector<HTMLElement>(".atl-track-scroll");
    const track = container.querySelector<HTMLElement>(".atl-track-area");
    expect(track?.style.width).toBe("320px");
    expect(track?.style.getPropertyValue("--atl-frame-width")).toBe("20px");

    scrollArea?.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        deltaY: -100,
      }),
    );
    await nextTick();

    expect(track?.style.width).toBe("352px");
    expect(track?.style.getPropertyValue("--atl-frame-width")).toBe("22px");

    scrollArea?.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        deltaY: 100,
      }),
    );
    await nextTick();

    expect(track?.style.width).toBe("320px");
    expect(track?.style.getPropertyValue("--atl-frame-width")).toBe("20px");
  });

  it("展示关键帧、插帧和叠帧按钮并维护页面内状态", async () => {
    const container = mountTimeline();
    const actionButtons = [
      ...container.querySelectorAll<HTMLButtonElement>(".atl-actions .ant-btn"),
    ];
    expect(actionButtons.map((button) => button.textContent?.trim())).toEqual([
      "关键帧",
      "插帧",
      "叠帧",
    ]);

    actionButtons[0]?.click();
    actionButtons[1]?.click();
    actionButtons[2]?.click();
    await nextTick();

    expect(
      actionButtons.every(
        (button) => button.getAttribute("aria-pressed") === "true",
      ),
    ).toBe(true);
  });

  it("使用蓝白灰状态区分已加载、关键帧对象和插帧对象", async () => {
    const container = mountTimeline();
    const keyframeButton = container.querySelector<HTMLButtonElement>(
      ".atl-actions .ant-btn:nth-child(1)",
    );
    const insertButton = container.querySelector<HTMLButtonElement>(
      ".atl-actions .ant-btn:nth-child(2)",
    );

    keyframeButton?.click();
    container.querySelector<HTMLElement>('[aria-label="第 2 帧"]')?.click();
    insertButton?.click();
    await nextTick();

    expect(
      container
        .querySelector('[aria-label="第 1 帧"]')
        ?.classList.contains("atl-frame--keyframe"),
    ).toBe(true);
    expect(
      container
        .querySelector('[aria-label="切换到第 1 帧"]')
        ?.classList.contains("atl-track-cell--keyframe"),
    ).toBe(true);
    expect(
      container
        .querySelector('[aria-label="切换到第 2 帧"]')
        ?.classList.contains("atl-track-cell--inserted"),
    ).toBe(true);
    expect(
      container
        .querySelector('[aria-label="第 2 帧"]')
        ?.classList.contains("atl-frame--loaded"),
    ).toBe(true);
  });
});
