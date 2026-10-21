import { createApp, h, nextTick, ref, type VNode } from "vue";
import { createI18n } from "vue-i18n";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TargetObject } from "@/api/embodied-annotation-workbench/types";
import { embodiedEpisodeMock } from "@/api/embodied-annotation-workbench/seed";
import player from "@/locales/messages/embodied-player-v2";
import timeline from "@/locales/messages/embodied-timeline-v2";
import EpisodePlayer from "./EpisodePlayer.vue";
import ActionTimeline from "./ActionTimeline.vue";

let cleanup: (() => void) | undefined;

beforeEach(() => {
  // jsdom 没有媒体解码器，仅替代媒体设备；时间同步和 UI 均运行真实组件。
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** 独立语言包确保测试不依赖父级尚未合并的语言入口。 */
function testI18n() {
  return createI18n({
    legacy: false,
    locale: "zh-CN",
    messages: {
      "zh-CN": { embodiedWorkbench: { nextUi: { player, timeline } } },
    },
  });
}

/** 两个同帧对象和一个未标注邻帧用于验证稀疏叠加规则。 */
function targets(): TargetObject[] {
  return ["first", "second"].map((id) => ({
    ...embodiedEpisodeMock.targets[0]!,
    id,
    trackId: id,
    name: id,
    keyframes: [
      {
        frame: 56,
        timeMs: 1860,
        box: { x: 25, y: 25, width: 25, height: 50 },
        visible: true,
      },
    ],
  }));
}

/** 两类组件共用最小挂载宿主，清理事件监听与 DOM，避免测试间状态泄漏。 */
function mountHarness(render: () => VNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp({ render });
  app.use(testI18n()).use(Antd).mount(container);
  cleanup = () => {
    app.unmount();
    container.remove();
  };
  return container;
}

/** 挂载真实播放器，父级仅接收时间和数据事件，不参与画面计算。 */
async function mountPlayer(
  options: { locked?: boolean; drawing?: boolean } = {},
) {
  const currentMs = ref(1860);
  const drawing = ref(options.drawing ?? false);
  const locked = ref(options.locked ?? false);
  const episodeId = ref("episode-one");
  const onDraw = vi.fn();
  const onTarget = vi.fn();
  const onCancelDraw = vi.fn();
  const onAddObject = vi.fn();
  const container = mountHarness(() =>
    h(EpisodePlayer, {
      episodeId: episodeId.value,
      durationMs: 8986,
      fps: 30,
      currentMs: currentMs.value,
      action: embodiedEpisodeMock.actions[1],
      targets: targets(),
      targetColors: { first: "#123456", second: "#654321" },
      activeTargetId: "first",
      drawing: drawing.value,
      locked: locked.value,
      onDraw,
      onTarget,
      onCancelDraw,
      onAddObject,
      onSeek: (ms: number) => {
        currentMs.value = ms;
      },
    }),
  );
  await nextTick();
  const video = container.querySelector("video")!;
  Object.defineProperties(video, {
    videoWidth: { configurable: true, value: 1920 },
    videoHeight: { configurable: true, value: 1080 },
    readyState: { configurable: true, value: 1 },
  });
  // 800×600 容器上下各 75px 黑边；绘框必须相对中间 800×450 原画面。
  const stage = video.parentElement!;
  vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(
    new DOMRect(100, 50, 800, 600),
  );
  video.dispatchEvent(new Event("loadedmetadata"));
  await nextTick();
  return {
    container,
    video,
    currentMs,
    drawing,
    locked,
    episodeId,
    onDraw,
    onTarget,
    onCancelDraw,
    onAddObject,
  };
}

/** 通过可访问名称操作真实按钮，避免绑定组件私有函数。 */
async function click(container: HTMLElement, label: string) {
  const button = container.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
  expect(button, label).not.toBeNull();
  button!.click();
  await nextTick();
  await nextTick();
}

/** jsdom 的 PointerEvent 支持不完整，用标准鼠标坐标触发指针事件处理。 */
function pointer(element: Element, type: string, x: number, y: number) {
  element.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      button: 0,
      buttons: 1,
      clientX: x,
      clientY: y,
    }),
  );
}

describe("具身工作台真实视频", () => {
  it("方向键与编辑快捷键交给父级；Space 和 L 只处理播放器状态", async () => {
    const { container, currentMs, onAddObject } = await mountPlayer();
    for (const key of ["ArrowLeft", "ArrowRight", "i", "o", "b", "v", "s"])
      window.dispatchEvent(new KeyboardEvent("keydown", { key }));
    await nextTick();
    expect(currentMs.value).toBe(1860);
    expect(onAddObject).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }));
    await nextTick();
    await nextTick();
    expect(
      container.querySelector('button[aria-label="暂停视频"]'),
    ).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "l" }));
    await nextTick();
    expect(
      container
        .querySelector('button[aria-label="循环当前片段"]')
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("加载与外部定位同步视频；逐帧暂停并吸附真实源帧", async () => {
    const { container, video, currentMs } = await mountPlayer();
    expect(video.currentTime).toBeCloseTo(1.86);
    await click(container, "下一帧");
    expect(currentMs.value).toBeCloseTo(1866.6666667);
    expect(video.currentTime).toBeCloseTo(1.8666667);
    currentMs.value = 8986;
    await nextTick();
    await click(container, "下一帧");
    expect(currentMs.value).toBe(8986);
    expect(container.textContent).toContain("帧 269 / 269");
  });

  it("播放只使用视频时钟，缓冲时不模拟时间，暂停停止推进", async () => {
    vi.useFakeTimers();
    const { container, video, currentMs } = await mountPlayer();
    await click(container, "播放视频");
    await vi.advanceTimersByTimeAsync(100);
    expect(currentMs.value).toBe(1860);
    video.currentTime = 2.4;
    await vi.advanceTimersByTimeAsync(40);
    expect(currentMs.value).toBe(2400);
    await click(container, "暂停视频");
    video.currentTime = 3;
    await vi.advanceTimersByTimeAsync(100);
    expect(currentMs.value).toBe(2400);
  });

  it("外部帧定位暂停正在播放的视频，定位后不会被媒体时钟立即覆盖", async () => {
    vi.useFakeTimers();
    const { container, video, currentMs } = await mountPlayer();
    await click(container, "播放视频");
    currentMs.value = 4000;
    await nextTick();
    video.currentTime = 4.5;
    await vi.advanceTimersByTimeAsync(100);
    expect(currentMs.value).toBe(4000);
    expect(
      container.querySelector('button[aria-label="播放视频"]'),
    ).not.toBeNull();
  });

  it("片段循环返回起点；自然结束停在标注终点", async () => {
    vi.useFakeTimers();
    const { container, video, currentMs } = await mountPlayer();
    await click(container, "循环当前片段");
    await click(container, "播放视频");
    video.currentTime = 2.8;
    await vi.advanceTimersByTimeAsync(40);
    expect(currentMs.value).toBe(1150);
    expect(video.currentTime).toBeCloseTo(1.15);
    await click(container, "循环当前片段");
    video.dispatchEvent(new Event("ended"));
    await nextTick();
    expect(currentMs.value).toBe(8986);
    expect(
      container.querySelector('button[aria-label="播放视频"]'),
    ).not.toBeNull();
  });

  it("同帧展示多个有色对象并发出对象 ID，邻帧不借用最近框", async () => {
    const { container, currentMs, onTarget } = await mountPlayer();
    await click(container, "first · first · 人工关键帧");
    expect(onTarget).toHaveBeenCalledWith("first");
    expect(
      container.querySelectorAll('button[aria-label$="人工关键帧"]'),
    ).toHaveLength(2);
    currentMs.value = 1900;
    await nextTick();
    expect(
      container.querySelectorAll('button[aria-label$="人工关键帧"]'),
    ).toHaveLength(0);
  });

  it("反向拖拽输出相对真实图像的百分比框，并排除黑边", async () => {
    const { container, onDraw } = await mountPlayer({ drawing: true });
    const canvas = container.querySelector('[aria-label="画面标注区域"]')!;
    // 图像原点 (100,125)，两点相对原图为 (50%,75%) 与 (25%,25%)。
    pointer(canvas, "pointerdown", 500, 462.5);
    pointer(canvas, "pointermove", 300, 237.5);
    pointer(canvas, "pointerup", 300, 237.5);
    expect(onDraw).toHaveBeenCalledOnce();
    expect(onDraw).toHaveBeenCalledWith({
      x: 25,
      y: 25,
      width: 25,
      height: 50,
    });
  });

  it("黑边起笔、过小矩形和锁定后的拖动不保存框", async () => {
    const { container, onDraw, locked } = await mountPlayer({ drawing: true });
    const canvas = container.querySelector('[aria-label="画面标注区域"]')!;
    pointer(canvas, "pointerdown", 300, 80);
    pointer(canvas, "pointerup", 500, 300);
    pointer(canvas, "pointerdown", 300, 250);
    pointer(canvas, "pointerup", 301, 251);
    locked.value = true;
    await nextTick();
    pointer(canvas, "pointerdown", 300, 250);
    pointer(canvas, "pointerup", 600, 450);
    expect(onDraw).not.toHaveBeenCalled();
  });

  it("Esc 取消绘框；切换样本清理播放和未完成拖动", async () => {
    vi.useFakeTimers();
    const { container, episodeId, onCancelDraw, onDraw } = await mountPlayer({
      drawing: true,
    });
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onCancelDraw).toHaveBeenCalledOnce();
    const canvas = container.querySelector('[aria-label="画面标注区域"]')!;
    pointer(canvas, "pointerdown", 300, 250);
    episodeId.value = "episode-two";
    await nextTick();
    pointer(canvas, "pointerup", 600, 450);
    expect(onDraw).not.toHaveBeenCalled();
  });

  it("绘制工具请求父级添加对象，锁定仍可播放但不能添加", async () => {
    const { container, onAddObject, locked } = await mountPlayer();
    await click(container, "绘制矩形对象");
    expect(onAddObject).toHaveBeenCalledOnce();
    locked.value = true;
    await nextTick();
    await click(container, "绘制矩形对象");
    expect(onAddObject).toHaveBeenCalledOnce();
    await click(container, "播放视频");
    expect(
      container.querySelector('button[aria-label="暂停视频"]'),
    ).not.toBeNull();
  });

  it("媒体失败显示错误并停止时钟，恢复元数据后可重新播放", async () => {
    vi.useFakeTimers();
    const { container, video, currentMs } = await mountPlayer();
    await click(container, "播放视频");
    video.dispatchEvent(new Event("error"));
    await nextTick();
    video.currentTime = 4;
    await vi.advanceTimersByTimeAsync(100);
    expect(currentMs.value).toBe(1860);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "视频未能加载或播放",
    );
    video.dispatchEvent(new Event("loadedmetadata"));
    await nextTick();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});

/** 时间轴挂载同样运行真实 Ant 控件，验证对外事件而非模板源码。 */
async function mountTimeline() {
  const currentMs = ref(1860);
  const unit = ref<"seconds" | "frames">("frames");
  const locked = ref(false);
  const onSelect = vi.fn();
  const onBoundary = vi.fn();
  const onTarget = vi.fn();
  const container = mountHarness(() =>
    h(ActionTimeline, {
      actions: embodiedEpisodeMock.actions.map((action, index) =>
        index === 1 ? { ...action, targetIds: ["first", "second"] } : action,
      ),
      targets: targets(),
      actionId: embodiedEpisodeMock.actions[1]!.id,
      currentMs: currentMs.value,
      durationMs: 8986,
      fps: 30,
      locked: locked.value,
      unit: unit.value,
      onSelect,
      onBoundary,
      onTarget,
      onSeek: (ms: number) => {
        currentMs.value = ms;
      },
      onUnit: (value: "seconds" | "frames") => {
        unit.value = value;
      },
    }),
  );
  await nextTick();
  return { container, currentMs, unit, locked, onSelect, onBoundary, onTarget };
}

describe("同步时间轴公开交互", () => {
  it("关联对象的显式关键帧可选择身份并吸附定位", async () => {
    const { container, currentMs, onTarget } = await mountTimeline();
    await click(container, "first · 关键帧 00:01.860");
    expect(onTarget).toHaveBeenCalledWith("first");
    expect(currentMs.value).toBeCloseTo(1866.6666667);
  });

  it("平移箭头、键盘与 Shift 拖动只移动视口，不修改时刻或误选帧", async () => {
    const { container, currentMs, onSelect } = await mountTimeline();
    const region = container.querySelector<HTMLElement>('[role="region"]')!;
    Object.defineProperties(region, {
      clientWidth: { configurable: true, value: 600 },
      scrollWidth: { configurable: true, value: 4446 },
    });
    await click(container, "向右平移时间轴");
    expect(region.scrollLeft).toBeGreaterThan(0);
    const panRight = region.scrollLeft;
    const globalKey = vi.fn();
    window.addEventListener("keydown", globalKey);
    region.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    expect(region.scrollLeft).toBeLessThan(panRight);
    expect(globalKey).not.toHaveBeenCalled();
    window.removeEventListener("keydown", globalKey);
    region.scrollLeft = 500;
    region.dispatchEvent(
      new MouseEvent("pointerdown", {
        button: 0,
        clientX: 100,
        shiftKey: true,
        bubbles: true,
      }),
    );
    pointer(region, "pointermove", 300, 0);
    pointer(region, "pointerup", 300, 0);
    expect(region.scrollLeft).toBe(300);
    container
      .querySelector<HTMLButtonElement>('button[aria-label^="第 60 帧"]')!
      .click();
    expect(currentMs.value).toBe(1860);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("连续帧 0..269 点选同时定位片段，切换单位不重写时间", async () => {
    const { container, currentMs, unit, onSelect } = await mountTimeline();
    expect(
      container.querySelectorAll('button[aria-label^="第 "]'),
    ).toHaveLength(270);
    const cell = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="第 60 帧"]',
    )!;
    cell.click();
    await nextTick();
    expect(currentMs.value).toBe(2000);
    expect(onSelect).toHaveBeenCalledWith(embodiedEpisodeMock.actions[1]!.id);
    await click(container, "秒级");
    expect(unit.value).toBe("seconds");
    expect(currentMs.value).toBe(2000);
  });

  it("帧模式能缩至 50%，秒模式最小 100%；边界事件受锁定保护", async () => {
    const { container, locked, onBoundary } = await mountTimeline();
    await click(container, "缩小时间轴");
    await click(container, "缩小时间轴");
    expect(container.querySelector("output")?.textContent).toBe("50%");
    await click(container, "秒级");
    expect(container.querySelector("output")?.textContent).toBe("100%");
    await click(container, "设为起点");
    expect(onBoundary).toHaveBeenCalledWith("startMs");
    locked.value = true;
    await nextTick();
    await click(container, "设为终点");
    expect(onBoundary).toHaveBeenCalledOnce();
  });
});
