import { createApp, h, nextTick, reactive } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import AnnotationTimelineControls from "./AnnotationTimelineControls.vue";

const mountedApps: Array<() => void> = [];
afterEach(() => {
  mountedApps.splice(0).forEach((unmount) => unmount());
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

/** 受控父级模拟真实切帧回传，使用假时钟检查播放资源等待及清理。 */
function mountControls(totalFrames = 4) {
  const state = reactive({
    currentFrame: 1,
    totalFrames,
    loading: false,
    loadFailed: false,
    canInterpolate: false,
    readonly: false,
    overlay: false,
    keyframe: false,
    canToggleKeyframe: false,
  });
  const change = vi.fn((frame: number) => {
    state.currentFrame = frame;
  });
  const interpolate = vi.fn();
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    setup: () => () =>
      h(AnnotationTimelineControls, {
        ...state,
        onFrameChange: change,
        onInterpolate: interpolate,
        onOverlayChange: (enabled: boolean) => {
          state.overlay = enabled;
        },
        onKeyframeChange: (enabled: boolean) => {
          state.keyframe = enabled;
        },
      }),
  });
  app.use(i18n).use(Antd).mount(container);
  const unmount = () => app.unmount();
  mountedApps.push(unmount);
  const button = (name: string) =>
    container.querySelector<HTMLButtonElement>('[aria-label="' + name + '"]')!;
  return { container, state, change, interpolate, button, unmount };
}

describe("AnnotationTimelineControls", () => {
  it("按参考图顺序展示调速控制，单步跳转保留边界", async () => {
    const { container, state, button } = mountControls();
    expect(
      [...container.querySelectorAll("button")].map(
        (item) => item.getAttribute("aria-label") || item.textContent?.trim(),
      ),
    ).toEqual([
      "降低播放倍速",
      "重播",
      "上一帧",
      "下一帧",
      "播放",
      "提高播放倍速",
      "插帧",
    ]);
    expect(button("降低播放倍速").disabled).toBe(false);
    expect(button("上一帧").disabled).toBe(true);
    button("下一帧").click();
    await nextTick();
    expect(state.currentFrame).toBe(2);
    for (let frame = 3; frame <= 4; frame++) {
      button("下一帧").click();
      await nextTick();
      expect(state.currentFrame).toBe(frame);
    }
    expect(button("下一帧").disabled).toBe(true);
    button("上一帧").click();
    await nextTick();
    expect(state.currentFrame).toBe(3);
    button("降低播放倍速").click();
    await nextTick();
    expect(state.currentFrame).toBe(3);
    expect(button("降低播放倍速").disabled).toBe(true);
  });

  it("输入确认跳帧、夹紧越界，空值和非数值还原", async () => {
    const { container, state, change } = mountControls(16);
    const input = container.querySelector<HTMLInputElement>("input")!;
    for (const [value, expected] of [
      ["5", 5],
      ["99", 16],
      ["-3", 1],
      ["3.8", 3],
      ["", 3],
      ["abc", 3],
    ] as const) {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await nextTick();
      input.dispatchEvent(new FocusEvent("blur"));
      await nextTick();
      expect(state.currentFrame).toBe(expected);
      expect(input.value).toBe(String(expected));
    }
    expect(change).toHaveBeenCalledTimes(4);
  });

  it("播放等待加载、单步禁用、末帧停止；重播从首帧开始", async () => {
    vi.useFakeTimers();
    const { container, state, button } = mountControls(3);
    button("播放").click();
    await nextTick();
    expect(button("下一帧").disabled).toBe(true);
    expect(container.querySelector("input")!.disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(250);
    expect(state.currentFrame).toBe(2);
    state.loading = true;
    await nextTick();
    await vi.advanceTimersByTimeAsync(1000);
    expect(state.currentFrame).toBe(2);
    state.loading = false;
    await nextTick();
    await vi.advanceTimersByTimeAsync(500);
    expect(state.currentFrame).toBe(3);
    expect(button("播放")).not.toBeNull();
    button("播放").click();
    await nextTick();
    expect(state.currentFrame).toBe(1);
    button("暂停").click();
    await nextTick();
    await vi.advanceTimersByTimeAsync(1000);
    expect(state.currentFrame).toBe(1);
    button("下一帧").click();
    await nextTick();
    button("下一帧").click();
    await nextTick();
    button("重播").click();
    await nextTick();
    expect(state.currentFrame).toBe(1);
    await vi.advanceTimersByTimeAsync(250);
    expect(state.currentFrame).toBe(2);
  });

  it.each([
    { steps: -1, interval: 500 },
    { steps: 0, interval: 250 },
    { steps: 1, interval: 125 },
    { steps: 2, interval: 62.5 },
  ])(
    "倍速档位$steps按$interval毫秒推进，调速不跳帧",
    async ({ steps, interval }) => {
      vi.useFakeTimers();
      const { state, change, button } = mountControls(16);
      for (let step = 0; step < Math.abs(steps); step++) {
        button(steps < 0 ? "降低播放倍速" : "提高播放倍速").click();
        await nextTick();
      }
      expect(change).not.toHaveBeenCalled();
      button("播放").click();
      await nextTick();
      await vi.advanceTimersByTimeAsync(interval - 1);
      expect(state.currentFrame).toBe(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(state.currentFrame).toBe(2);
    },
  );

  it("播放中立即调速且仅保留一个计时器，暂停和重播保留倍速", async () => {
    vi.useFakeTimers();
    const { state, button } = mountControls(16);
    button("播放").click();
    await nextTick();
    await vi.advanceTimersByTimeAsync(250);
    expect(state.currentFrame).toBe(2);
    button("提高播放倍速").click();
    await nextTick();
    expect(state.currentFrame).toBe(2);
    await vi.advanceTimersByTimeAsync(125);
    expect(state.currentFrame).toBe(3);
    button("暂停").click();
    await nextTick();
    await vi.advanceTimersByTimeAsync(500);
    expect(state.currentFrame).toBe(3);
    button("重播").click();
    await nextTick();
    expect(state.currentFrame).toBe(1);
    await vi.advanceTimersByTimeAsync(125);
    expect(state.currentFrame).toBe(2);
    button("提高播放倍速").click();
    await nextTick();
    expect(button("提高播放倍速").disabled).toBe(true);
    button("提高播放倍速").click();
    await vi.advanceTimersByTimeAsync(125);
    expect(state.currentFrame).toBe(4);
  });

  it("悬停调速按钮显示当前倍速，播放提示同步更新", async () => {
    vi.useFakeTimers();
    const { button } = mountControls();
    const trigger = button("提高播放倍速").parentElement!;
    trigger.dispatchEvent(new MouseEvent("mouseenter"));
    await vi.advanceTimersByTimeAsync(200);
    expect(document.body.textContent).toContain("1 倍速");
    button("提高播放倍速").click();
    await nextTick();
    expect(document.body.textContent).toContain("2 倍速");
    trigger.dispatchEvent(new MouseEvent("mouseleave"));
    button("播放").parentElement!.dispatchEvent(new MouseEvent("mouseenter"));
    await vi.advanceTimersByTimeAsync(200);
    expect(document.body.textContent).toContain("播放（2倍速）");
    button("播放").click();
    await nextTick();
    expect(document.body.textContent).toContain("暂停（2倍速）");
  });

  it("加载失败停止播放，卸载清除定时器，空样本禁用操作", async () => {
    vi.useFakeTimers();
    const intervals = vi.spyOn(window, "setInterval");
    const clear = vi.spyOn(window, "clearInterval");
    const { state, button, unmount } = mountControls();
    button("播放").click();
    await nextTick();
    state.loadFailed = true;
    await nextTick();
    expect(button("播放").disabled).toBe(true);
    expect(clear).toHaveBeenCalledWith(intervals.mock.results[0].value);
    const stoppedFrame = state.currentFrame;
    await vi.advanceTimersByTimeAsync(1000);
    expect(state.currentFrame).toBe(stoppedFrame);
    state.loadFailed = false;
    await nextTick();
    button("播放").click();
    await nextTick();
    mountedApps.pop();
    unmount();
    expect(clear).toHaveBeenCalledWith(intervals.mock.results[1].value);
    const empty = mountControls(0);
    expect(
      [...empty.container.querySelectorAll("button")].every(
        (item) => item.disabled,
      ),
    ).toBe(true);
  });

  it("插帧受可用性约束，叠帧是可关闭开关，质检不展示插帧", async () => {
    const { container, state, button, interpolate } = mountControls();
    expect(button("插帧").disabled).toBe(true);
    state.canInterpolate = true;
    await nextTick();
    button("插帧").click();
    expect(interpolate).toHaveBeenCalledOnce();
    const overlay = container.querySelector<HTMLInputElement>(
      'input[aria-label="叠帧"]',
    )!;
    overlay.click();
    await nextTick();
    expect(state.overlay).toBe(true);
    expect(overlay.checked).toBe(true);
    overlay.click();
    await nextTick();
    expect(state.overlay).toBe(false);
    state.readonly = true;
    await nextTick();
    expect(button("插帧")).toBeNull();
  });

  it("关键帧复选框受当前几何与播放状态控制，受控勾选与取消", async () => {
    const { container, state, button } = mountControls();
    const keyframe = container.querySelector<HTMLInputElement>(
      'input[aria-label="关键帧"]',
    )!;
    expect(keyframe.disabled).toBe(true);
    state.canToggleKeyframe = true;
    await nextTick();
    keyframe.click();
    await nextTick();
    expect(state.keyframe).toBe(true);
    expect(keyframe.checked).toBe(true);
    keyframe.click();
    await nextTick();
    expect(state.keyframe).toBe(false);
    button("播放").click();
    await nextTick();
    expect(keyframe.disabled).toBe(true);
    button("暂停").click();
    await nextTick();
    state.keyframe = true;
    await nextTick();
    expect(keyframe.checked).toBe(true);
  });
});
