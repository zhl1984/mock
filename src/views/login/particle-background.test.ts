import { createApp, type App } from "vue";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ILoadParams } from "@tsparticles/engine";
import LoginParticleBackground from "@/views/login/components/LoginParticleBackground.vue";

const engine = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@tsparticles/engine", () => ({ tsParticles: engine }));
vi.mock("@tsparticles/plugin-hex-color", () => ({
  loadHexColorPlugin: vi.fn(),
}));
vi.mock("@tsparticles/move-base", () => ({ loadBaseMover: vi.fn() }));
vi.mock("@tsparticles/shape-circle", () => ({ loadCircleShape: vi.fn() }));
vi.mock("@tsparticles/updater-color", () => ({ loadColorUpdater: vi.fn() }));
vi.mock("@tsparticles/updater-opacity", () => ({
  loadOpacityUpdater: vi.fn(),
}));
vi.mock("@tsparticles/updater-out-modes", () => ({
  loadOutModesUpdater: vi.fn(),
}));
vi.mock("@tsparticles/updater-size", () => ({ loadSizeUpdater: vi.fn() }));
vi.mock("@tsparticles/interaction-external-repulse", () => ({
  loadExternalRepulseInteraction: vi.fn(),
}));
vi.mock("@tsparticles/interaction-particles-links", () => ({
  loadParticlesLinksInteraction: vi.fn(),
}));

let app: App | undefined;
let reduced = false;
let changed: (() => Promise<void>) | undefined;
const removeListener = vi.fn();

/** 只模拟动画偏好与插件边界，使用真实 Vue 挂载、卸载生命周期。 */
beforeEach(() => {
  reduced = false;
  changed = undefined;
  engine.load.mockReset();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("reduced-motion") ? reduced : true;
    },
    addEventListener: (_event: string, handler: () => Promise<void>) => {
      changed = handler;
    },
    removeEventListener: removeListener,
  }));
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** 在独立 DOM 容器挂载，允许验证真实的资源清理时机。 */
function mountBackground(): void {
  const root = document.createElement("div");
  document.body.append(root);
  app = createApp(LoginParticleBackground);
  app.mount(root);
}

it("destroys a late particle instance after navigating away", async () => {
  let resolveLoad: ((value: { destroy: () => void }) => void) | undefined;
  engine.load.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveLoad = resolve;
      }),
  );
  mountBackground();
  await vi.waitFor(() => expect(engine.load).toHaveBeenCalledOnce());
  app?.unmount();
  app = undefined;
  const destroy = vi.fn();
  resolveLoad?.({ destroy });
  await vi.waitFor(() => expect(destroy).toHaveBeenCalledOnce());
  expect(removeListener).toHaveBeenCalledOnce();
});

it("draws a static frame for reduced motion and rebuilds when preference changes", async () => {
  reduced = true;
  const first = { destroy: vi.fn(), pause: vi.fn(), draw: vi.fn() };
  const second = { destroy: vi.fn(), pause: vi.fn(), draw: vi.fn() };
  engine.load.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  mountBackground();
  await vi.waitFor(() => expect(first.draw).toHaveBeenCalledWith(true));
  const params = engine.load.mock.calls[0]?.[0] as ILoadParams;
  expect(params.options).toMatchObject({
    autoPlay: false,
    particles: { move: { enable: false } },
    interactivity: { events: { onHover: { enable: false } } },
  });
  expect(first.pause).toHaveBeenCalledOnce();
  reduced = false;
  await changed?.();
  expect(first.destroy).toHaveBeenCalledOnce();
  expect(engine.load.mock.calls[1]?.[0].options).toMatchObject({
    autoPlay: true,
    interactivity: { events: { onHover: { mode: "repulse", enable: true } } },
  });
  app?.unmount();
  app = undefined;
  expect(second.destroy).toHaveBeenCalledOnce();
});

it("redraws static particles after a viewport resize", async () => {
  reduced = true;
  const first = { destroy: vi.fn(), pause: vi.fn(), draw: vi.fn() };
  const second = { destroy: vi.fn(), pause: vi.fn(), draw: vi.fn() };
  engine.load.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
  mountBackground();
  await vi.waitFor(() => expect(first.draw).toHaveBeenCalledOnce());
  window.dispatchEvent(new Event("resize"));
  await vi.waitFor(() => expect(second.draw).toHaveBeenCalledWith(true), {
    timeout: 1500,
  });
  expect(first.destroy).toHaveBeenCalledOnce();
});

/** 点击通过真实 DOM 冒泡触发，防止表单误触与卸载后监听泄漏。 */
it("adds four particles only for background clicks and respects the limit", async () => {
  const push = vi.fn();
  const particles = { count: 318, push };
  engine.load.mockResolvedValue({ destroy: vi.fn(), particles });
  mountBackground();
  await vi.waitFor(() => expect(engine.load).toHaveBeenCalledOnce());
  await Promise.resolve();
  const page = document.createElement("main");
  page.className = "login-page";
  document.body.append(page);
  const panel = document.createElement("section");
  panel.className = "form-panel";
  const input = document.createElement("input");
  panel.append(input);
  page.append(panel);
  input.click();
  expect(push).not.toHaveBeenCalled();
  page.dispatchEvent(
    new MouseEvent("click", { bubbles: true, clientX: 80, clientY: 90 }),
  );
  expect(push).toHaveBeenCalledWith(
    2,
    expect.objectContaining({ position: { x: 80, y: 90 } }),
  );
  push.mockClear();
  particles.count = 100;
  page.click();
  expect(push).toHaveBeenCalledWith(4, expect.anything());
  push.mockClear();
  particles.count = 320;
  page.click();
  expect(push).not.toHaveBeenCalled();
  particles.count = 100;
  reduced = true;
  page.click();
  expect(push).not.toHaveBeenCalled();
  reduced = false;
  app?.unmount();
  app = undefined;
  page.click();
  expect(push).not.toHaveBeenCalled();
});
