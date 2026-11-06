import { createApp, h, nextTick } from "vue";
import type { App } from "vue";
import Antd from "ant-design-vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityTimer } from "../../../../src/utils/tracking/timer";
import TimerDemo from "./TimerDemo.vue";

let app: App | undefined;
let host: HTMLDivElement | undefined;

/** 每次测试都释放 Vue 与假时钟，避免组件调度任务串到下个用例。 */
afterEach(() => {
  app?.unmount();
  host?.remove();
  app = undefined;
  host = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** 使用真实 SDK 计时器和 Antdv，通过用户可见操作验证生命周期。 */
async function mountTimer() {
  vi.useFakeTimers();
  // jsdom 缺少媒体查询；只补浏览器环境，不替换组件或计时行为。
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: false,
    media,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }));
  host = document.createElement("div");
  document.body.append(host);
  app = createApp({ render: () => h(TimerDemo, { sdk: { ActivityTimer } }) });
  app.use(Antd).mount(host);
  await nextTick();
}

/** 以按钮可见文案触发操作，不绑定组件内部实现方法。 */
async function click(label: string) {
  const button = [...(host?.querySelectorAll("button") ?? [])].find(
    (item) => item.textContent?.replace(/\s/g, "") === label,
  );
  expect(button, host?.innerHTML).toBeDefined();
  button?.click();
  await nextTick();
}

describe("Tracking 完整 Demo 的计时生命周期", () => {
  it("暂停只停止有效计时，对照时间继续；恢复后接着累计", async () => {
    await mountTimer();
    await click("创建并启动");
    await vi.advanceTimersByTimeAsync(1100);
    await nextTick();
    expect(host?.textContent).toContain("00:00:01");
    await click("暂停");
    await vi.advanceTimersByTimeAsync(2000);
    await nextTick();
    const readings = host?.querySelectorAll(".ant-statistic-content");
    expect(readings?.[0]?.textContent).toBe("00:00:01");
    expect(readings?.[1]?.textContent).toBe("00:00:03.0");
    await click("恢复");
    await vi.advanceTimersByTimeAsync(1000);
    await nextTick();
    expect(host?.querySelector(".ant-statistic-content")?.textContent).toBe(
      "00:00:02",
    );
  });

  it("销毁和离页后释放 SDK 与对照调度，不留后台任务", async () => {
    await mountTimer();
    await click("创建并启动");
    await click("销毁");
    await click("创建并启动");
    app?.unmount();
    app = undefined;
    await vi.advanceTimersByTimeAsync(2000);
    expect(vi.getTimerCount()).toBe(0);
  });
});
