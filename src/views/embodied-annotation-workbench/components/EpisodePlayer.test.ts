import { createApp, h, nextTick, ref } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { embodiedEpisodeMock } from "@/api/embodied-annotation-workbench/seed";
import EpisodePlayer from "./EpisodePlayer.vue";

let cleanup: (() => void) | undefined;

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** 挂载真实播放器，以父级时间状态模拟页面与时间轴之间的联动。 */
async function mountPlayer() {
  const currentMs = ref(1860);
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({
    render: () =>
      h(EpisodePlayer, {
        episodeId: embodiedEpisodeMock.id,
        durationMs: 8986,
        fps: 30,
        currentMs: currentMs.value,
        action: embodiedEpisodeMock.actions[1],
        locked: false,
        onSeek: (ms: number) => {
          currentMs.value = ms;
        },
      }),
  });
  app.use(i18n).use(Antd).mount(container);
  await nextTick();
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  const video = container.querySelector("video");
  expect(video, "默认媒体应使用可播放的视频").not.toBeNull();
  video!.dispatchEvent(new Event("loadedmetadata"));
  await nextTick();
  return { container, video: video!, currentMs };
}

/** 通过用户可访问的操作按钮触发播放、暂停及循环。 */
async function click(container: HTMLElement, label: string) {
  const button = container.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
  expect(button, label).not.toBeNull();
  button!.click();
  await nextTick();
  await nextTick();
}

describe("具身工作台真实视频", () => {
  it("加载后定位到当前时间，外部逐帧定位同步到视频", async () => {
    const { video, currentMs } = await mountPlayer();
    expect(video.currentTime).toBeCloseTo(1.86);
    currentMs.value = 1893;
    await nextTick();
    expect(video.currentTime).toBeCloseTo(1.893);
  });

  it("播放进度来自视频时钟，暂停后不再自动推进时间", async () => {
    vi.useFakeTimers();
    const { container, video, currentMs } = await mountPlayer();
    await click(container, "播放");
    video.currentTime = 2.4;
    await vi.advanceTimersByTimeAsync(40);
    expect(currentMs.value).toBe(2400);
    await click(container, "暂停");
    video.currentTime = 3;
    await vi.advanceTimersByTimeAsync(100);
    expect(currentMs.value).toBe(2400);
  });

  it("动作循环回到动作起点，视频结束时停止播放", async () => {
    vi.useFakeTimers();
    const { container, video, currentMs } = await mountPlayer();
    await click(container, "循环当前动作");
    await click(container, "播放");
    video.currentTime = 2.8;
    await vi.advanceTimersByTimeAsync(40);
    expect(currentMs.value).toBe(1150);
    expect(video.currentTime).toBeCloseTo(1.15);
    await click(container, "循环当前动作");
    video.dispatchEvent(new Event("ended"));
    await nextTick();
    expect(currentMs.value).toBe(8986);
    expect(container.querySelector('button[aria-label="播放"]')).not.toBeNull();
  });
});
