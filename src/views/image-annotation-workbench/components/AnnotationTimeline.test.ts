import { createApp, h, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AnnotationTimeline from "./AnnotationTimeline.vue";
import type { ImageAnnotationResult } from "../types";

const mountedApps: Array<() => void> = [];
afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

/** 用受控父级模拟切帧，加载结果独立于点击和自动加载开关。 */
function mountTimeline(totalFrames = 16, loadedFrames = [1]) {
  const state = reactive({
    totalFrames,
    loadedFrames,
    currentFrame: 1,
    autoLoad: false,
    selectedResult: undefined as ImageAnnotationResult | undefined,
    keyframes: [] as number[],
    interpolatedFrames: [] as number[],
    canInterpolate: false,
    readonly: false,
    deleteDisabled: false,
  });
  const interpolate = vi.fn();
  const deleteTrack = vi.fn();
  const frameChange = vi.fn((frame: number) => {
    state.currentFrame = frame;
  });
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    setup: () => () =>
      h(AnnotationTimeline, {
        ...state,
        onFrameChange: frameChange,
        onAutoLoadChange: (enabled: boolean) => {
          state.autoLoad = enabled;
        },
        onInterpolate: interpolate,
        onDeleteTrack: deleteTrack,
      }),
  });
  app.use(i18n).use(Antd).mount(container);
  mountedApps.push(() => app.unmount());
  return { container, state, interpolate, frameChange, deleteTrack };
}

/** 通过无障碍状态获取当前帧，不依赖黑色游标的样式坐标。 */
function currentFrame(container: HTMLElement) {
  return container
    .querySelector('[aria-current="step"]')
    ?.getAttribute("aria-label");
}

describe("AnnotationTimeline", () => {
  it("右键平移时间轴并夹紧边界，不切帧，整张卡片屏蔽浏览器菜单", async () => {
    const { container, state, frameChange } = mountTimeline(100);
    const viewport = container.querySelector<HTMLElement>(".atl-track-scroll")!;
    const cell = container.querySelector<HTMLElement>(".atl-frame-cell")!;
    const capture = vi.fn();
    const release = vi.fn();
    Object.defineProperties(viewport, {
      clientWidth: { value: 400 },
      scrollWidth: { value: 2000, configurable: true },
      setPointerCapture: { value: capture },
      hasPointerCapture: { value: () => true },
      releasePointerCapture: { value: release },
    });
    /** 模拟浏览器在捕获后向视口发送同一指针的事件。 */
    function pointer(target: HTMLElement, type: string, x: number, id = 1) {
      const event = new MouseEvent(type, {
        button: 2,
        clientX: x,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, "pointerId", { value: id });
      target.dispatchEvent(event);
      return event;
    }
    viewport.scrollLeft = 100;
    expect(pointer(cell, "pointerdown", 300).defaultPrevented).toBe(true);
    expect(capture).toHaveBeenCalledWith(1);
    pointer(viewport, "pointermove", 200);
    expect(viewport.scrollLeft).toBe(200);
    pointer(viewport, "pointermove", 500);
    expect(viewport.scrollLeft).toBe(0);
    pointer(viewport, "pointermove", -3000);
    expect(viewport.scrollLeft).toBe(1600);
    pointer(viewport, "pointerup", -3000);
    expect(release).toHaveBeenCalledWith(1);
    pointer(viewport, "pointermove", 200);
    expect(viewport.scrollLeft).toBe(1600);
    expect(frameChange).not.toHaveBeenCalled();

    // 查看模式仍可平移，取消、失焦及捕获丢失后不再响应位移。
    state.readonly = true;
    await nextTick();
    for (const end of ["pointercancel", "lostpointercapture", "blur"]) {
      viewport.scrollLeft = 100;
      pointer(cell, "pointerdown", 300);
      pointer(viewport, "pointermove", 200, 2);
      expect(viewport.scrollLeft).toBe(100);
      pointer(viewport, "pointermove", 200);
      expect(viewport.scrollLeft).toBe(200);
      if (end === "blur") window.dispatchEvent(new Event("blur"));
      else pointer(viewport, end, 200);
      pointer(viewport, "pointermove", 100);
      expect(viewport.scrollLeft).toBe(200);
    }
    Object.defineProperty(viewport, "scrollWidth", { value: 400 });
    viewport.scrollLeft = 0;
    pointer(cell, "pointerdown", 300);
    pointer(viewport, "pointermove", 100);
    expect(viewport.scrollLeft).toBe(0);
    pointer(viewport, "pointerup", 100);
    for (const target of [
      cell,
      container.querySelector<HTMLElement>(".atl-toolbar")!,
    ]) {
      const menu = new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(menu);
      expect(menu.defaultPrevented).toBe(true);
    }
    expect(frameChange).not.toHaveBeenCalled();
  });

  it("全帧删除只在二次确认后发出固定对象ID，取消、无选择和审核不删除", async () => {
    const { container, state, deleteTrack } = mountTimeline();
    const button = () =>
      container.querySelector<HTMLButtonElement>(
        '[aria-label="删除对象全部帧"]',
      )!;
    expect(button().disabled).toBe(true);
    state.selectedResult = {
      id: "track-1",
      label: "小轿车",
      order: 1,
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      visible: true,
      isAiSuggestion: false,
    };
    await nextTick();
    button().click();
    await nextTick();
    const dialog = () =>
      document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog().textContent).toContain("所有帧");
    expect(deleteTrack).not.toHaveBeenCalled();
    dialog()
      .querySelector<HTMLButtonElement>(".ant-modal-footer button")!
      .click();
    await nextTick();
    expect(deleteTrack).not.toHaveBeenCalled();
    button().click();
    await nextTick();
    state.selectedResult = { ...state.selectedResult, id: "track-2", order: 2 };
    await nextTick();
    dialog()
      .querySelector<HTMLButtonElement>(".ant-modal-footer .ant-btn-primary")!
      .click();
    await nextTick();
    expect(deleteTrack).toHaveBeenCalledExactlyOnceWith("track-1");
    state.deleteDisabled = true;
    await nextTick();
    expect(button().disabled).toBe(true);
    state.readonly = true;
    await nextTick();
    expect(button()).toBeNull();
  });
  it("刻度延伸但状态格仅包含实际帧，自动加载默认关闭", () => {
    const { container } = mountTimeline();
    expect(
      container.querySelectorAll(".atl-ruler button").length,
    ).toBeGreaterThanOrEqual(20);
    expect(container.querySelectorAll(".atl-frame-cell")).toHaveLength(16);
    expect(container.querySelectorAll('[data-loaded="true"]')).toHaveLength(1);
    expect(currentFrame(container)).toBe("第 1 帧");
    expect(container.textContent).toContain("请选择一个对象");
    expect(
      container.querySelector('[role="switch"]')?.getAttribute("aria-checked"),
    ).toBe("false");
    expect(
      container.querySelectorAll<HTMLButtonElement>(".atl-ruler button")[19]
        .disabled,
    ).toBe(true);
  });

  it("上下两行均切帧，只有外部加载完成才改变加载状态", async () => {
    const { container, state } = mountTimeline();
    container
      .querySelectorAll<HTMLButtonElement>(".atl-frame-cell")[15]
      .click();
    await nextTick();
    expect(currentFrame(container)).toBe("第 16 帧");
    expect(container.querySelectorAll('[data-loaded="true"]')).toHaveLength(1);
    state.loadedFrames = [1, 16];
    await nextTick();
    expect(container.querySelectorAll('[data-loaded="true"]')).toHaveLength(2);
    container
      .querySelectorAll<HTMLButtonElement>(".atl-ruler button")[4]
      .click();
    await nextTick();
    expect(currentFrame(container)).toBe("第 5 帧");
    container.querySelector<HTMLButtonElement>('[role="switch"]')!.click();
    await nextTick();
    expect(state.autoLoad).toBe(true);
    expect(container.querySelectorAll('[data-loaded="true"]')).toHaveLength(2);
  });

  it("展示选中对象关键帧及插帧，插帧入口受兼容性和质检模式约束", async () => {
    const { container, state, interpolate } = mountTimeline();
    state.selectedResult = {
      id: "car",
      label: "车辆",
      labelName: "小轿车1",
      order: 1,
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      visible: true,
      isAiSuggestion: false,
    };
    state.keyframes = [3, 8];
    state.interpolatedFrames = [4, 5, 6, 7];
    await nextTick();
    expect(container.textContent).toContain("小轿车1");
    expect(
      container.querySelectorAll(".atl-frame-cell--keyframe"),
    ).toHaveLength(2);
    expect(
      container.querySelectorAll(".atl-frame-cell--interpolated"),
    ).toHaveLength(4);
    const button =
      container.querySelector<HTMLButtonElement>('[aria-label="插帧"]')!;
    expect(button.disabled).toBe(true);
    state.canInterpolate = true;
    state.currentFrame = 12;
    await nextTick();
    expect(container.textContent).toContain("小轿车1");
    container.querySelector<HTMLButtonElement>('[aria-label="插帧"]')!.click();
    expect(interpolate).toHaveBeenCalledOnce();
    state.readonly = true;
    await nextTick();
    expect(container.querySelector('[aria-label="插帧"]')).toBeNull();
  });

  it("关键帧和插帧颜色随当前对象标签变化", async () => {
    const { container, state } = mountTimeline();
    state.selectedResult = {
      id: "pedestrian-1",
      label: "行人",
      order: 1,
      x: 10,
      y: 10,
      width: 20,
      height: 20,
      visible: true,
      isAiSuggestion: false,
    };
    await nextTick();
    expect(
      container
        .querySelector<HTMLElement>(".annotation-timeline")
        ?.style.getPropertyValue("--atl-label-color"),
    ).toBe("#f2994a");
    state.selectedResult = { ...state.selectedResult, label: "车辆" };
    await nextTick();
    expect(
      container
        .querySelector<HTMLElement>(".annotation-timeline")
        ?.style.getPropertyValue("--atl-label-color"),
    ).toBe("#2f80ed");
  });

  it("两行拖动按完整帧定位，越界夹紧，取消后停止", async () => {
    const { container } = mountTimeline();
    const track = container.querySelector<HTMLElement>(".atl-track-area")!;
    Object.defineProperty(track, "setPointerCapture", { value: vi.fn() });
    vi.spyOn(track, "getBoundingClientRect").mockReturnValue({
      left: 100,
      right: 500,
      top: 0,
      bottom: 68,
      width: 400,
      height: 68,
      x: 100,
      y: 0,
      toJSON: () => ({}),
    });
    track.dispatchEvent(
      new MouseEvent("pointerdown", { button: 0, clientX: 145, bubbles: true }),
    );
    await nextTick();
    expect(currentFrame(container)).toBe("第 3 帧");
    track.dispatchEvent(
      new MouseEvent("pointermove", { clientX: 1000, bubbles: true }),
    );
    await nextTick();
    expect(currentFrame(container)).toBe("第 16 帧");
    track.dispatchEvent(
      new MouseEvent("pointermove", { clientX: 0, bubbles: true }),
    );
    await nextTick();
    expect(currentFrame(container)).toBe("第 1 帧");
    track.dispatchEvent(new Event("pointercancel"));
    track.dispatchEvent(
      new MouseEvent("pointermove", { clientX: 300, bubbles: true }),
    );
    await nextTick();
    expect(currentFrame(container)).toBe("第 1 帧");
  });

  it("缩放不新增样本帧，空序列没有状态格和游标", async () => {
    const { container, state, frameChange } = mountTimeline(3);
    container
      .querySelector<HTMLElement>(".atl-track-scroll")!
      .dispatchEvent(
        new WheelEvent("wheel", { cancelable: true, deltaY: -100 }),
      );
    await nextTick();
    expect(container.querySelectorAll(".atl-frame-cell")).toHaveLength(3);
    state.totalFrames = 0;
    await nextTick();
    expect(container.querySelectorAll(".atl-frame-cell")).toHaveLength(0);
    expect(container.querySelector(".atl-playhead")).toBeNull();
    container
      .querySelectorAll<HTMLButtonElement>(".atl-ruler button")[0]
      .click();
    expect(frameChange).not.toHaveBeenCalled();
  });
});
