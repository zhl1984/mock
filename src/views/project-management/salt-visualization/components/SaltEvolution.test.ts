import { createApp, h, nextTick } from "vue";
import Antd from "ant-design-vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "@/locales";
import { getSaltVisualizationApi } from "@/api/salt-visualization";
import SaltEvolution from "./SaltEvolution.vue";

vi.mock("./SaltEmbeddingPlot.vue", () => ({
  default: { setup: () => () => h("div", "向量投影") },
}));
let dispose = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: false,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  );
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** 使用真实设计数据验证播放与指标同步，图表仅隔离 canvas 渲染依赖。 */
async function mountEvolution() {
  const data = await getSaltVisualizationApi("test");
  if (!data) throw new Error("Expected design data");
  const container = document.createElement("div");
  document.body.append(container);
  const app = createApp(SaltEvolution, { data });
  app.use(i18n).use(Antd).mount(container);
  dispose = () => {
    app.unmount();
    container.remove();
  };
  await nextTick();
  return container;
}

/** 按可访问文案触发可见操作，不依赖组件内部状态。 */
function clickButton(container: HTMLElement, label: string) {
  const button = [...container.querySelectorAll("button")].find(
    (item) =>
      item.getAttribute("aria-label") === label ||
      item.textContent?.trim() === label,
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  button.click();
}

describe("SALT 轮次演示", () => {
  it("自动播放至最后一轮后停止，重播回到初始快照", async () => {
    const container = await mountEvolution();
    expect(container.textContent).toContain("Round 0 · 初始标注");
    await vi.advanceTimersByTimeAsync(9000);
    expect(container.textContent).toContain("Round 3 · 本轮新增 20 个标注");
    expect(container.textContent).toContain("播放");
    await vi.advanceTimersByTimeAsync(6000);
    expect(container.textContent).toContain("Round 3 · 本轮新增 20 个标注");
    clickButton(container, "重新播放");
    await nextTick();
    expect(container.textContent).toContain("Round 0 · 初始标注");
    expect(container.textContent).toContain("暂停");
  });

  it("手动选轮暂停，暂停期间指标不推进；卸载清理定时器", async () => {
    const container = await mountEvolution();
    clickButton(container, "R2 · 44 个");
    await nextTick();
    expect(container.textContent).toContain("本轮 +20 · 历史 24");
    await vi.advanceTimersByTimeAsync(6000);
    expect(container.textContent).toContain("Round 2 · 本轮新增 20 个标注");
    expect(
      container.querySelector('[aria-current="step"]')?.textContent,
    ).toContain("R2");
    dispose();
    dispose = () => {};
    expect(vi.getTimerCount()).toBe(0);
  });

  it("后台页面不推进，手动暂停仍然有效", async () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const container = await mountEvolution();
    await vi.advanceTimersByTimeAsync(6000);
    expect(container.textContent).toContain("Round 0 · 初始标注");
    clickButton(container, "暂停");
    await nextTick();
    expect(container.textContent).not.toContain("暂停");
  });

  it("减少动画偏好默认暂停，用户仍可主动播放", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({
        matches: true,
        addListener: vi.fn(),
        removeListener: vi.fn(),
      }),
    );
    const container = await mountEvolution();
    await vi.advanceTimersByTimeAsync(6000);
    expect(container.textContent).toContain("Round 0 · 初始标注");
    expect(container.textContent).not.toContain("暂停");
    clickButton(container, "播放");
    await vi.advanceTimersByTimeAsync(3000);
    expect(container.textContent).toContain("Round 1 · 本轮新增 20 个标注");
  });
});
