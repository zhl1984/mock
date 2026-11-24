import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** 模拟真实窗口定位能力，避免测试触发 jsdom 不支持的整页导航。 */
function setupWindow(pathname = "/workbench", platform = "1") {
  const replace = vi.fn();
  const currentWindow = {
    location: { pathname, origin: "https://example.test", replace },
    sessionStorage: { getItem: vi.fn().mockReturnValue(platform) },
    parent: undefined as unknown,
    frameElement: null as HTMLElement | null,
  };
  currentWindow.parent = currentWindow;
  vi.stubGlobal("window", currentWindow);
  return { currentWindow, replace };
}

describe("shared login redirect", () => {
  it.each(["http://zjy.dev.whdei.com:8190", "http://zjy.test.whdei.com:8191"])(
    "returns expert users to %s hash login",
    async (base) => {
      vi.stubEnv("VITE_EXPERT_CLOUD_URL", base);
      const { replace } = setupWindow("/workbench", "expert-cloud");
      const { toLogin } = await import("./toLogin");
      await Promise.all([toLogin("/workbench"), toLogin()]);
      expect(replace).toHaveBeenCalledExactlyOnceWith(`${base}/#/login`);
    },
  );

  it.each(["unknown", ""])("falls back for source %s", async (source) => {
    vi.stubEnv("BASE_URL", "/");
    const { replace } = setupWindow("/workbench", source);
    const { toLogin } = await import("./toLogin");
    await toLogin();
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("notifies top once without navigating the embedded window", async () => {
    const { currentWindow, replace } = setupWindow();
    const postMessage = vi.fn();
    vi.stubGlobal("window", { ...currentWindow, top: { postMessage } });
    const { requestLogin } = await import("./toLogin");
    await Promise.all([requestLogin(), requestLogin()]);
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        type: "TO_LOGIN",
        source: "platform",
        target: "scenario",
      }),
      "https://example.test",
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it("navigates locally when the current window is top", async () => {
    vi.stubEnv("BASE_URL", "/");
    const { currentWindow, replace } = setupWindow();
    Object.assign(currentWindow, { top: currentWindow });
    const { requestLogin } = await import("./toLogin");
    await requestLogin();
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it.each([
    { platform: "1", base: "/", expected: "/login" },
    { platform: "2", base: "/console/", expected: "/console/admin/login" },
  ])(
    "preserves platform $platform and base $base",
    async ({ platform, base, expected }) => {
      vi.stubEnv("BASE_URL", base);
      const { replace } = setupWindow("/workbench", platform);
      const { toLogin } = await import("./toLogin");
      await Promise.all([toLogin(), toLogin()]);
      expect(replace).toHaveBeenCalledExactlyOnceWith(expected);
    },
  );

  it("only preserves an explicitly supplied redirect", async () => {
    vi.stubEnv("BASE_URL", "/");
    const { replace } = setupWindow();
    const { toLogin } = await import("./toLogin");
    await toLogin("/workbench?item=1#detail");
    const address = new URL(replace.mock.calls[0]![0], "https://example.test");
    expect(address.searchParams.get("redirect")).toBe(
      "/workbench?item=1#detail",
    );
  });

  it.each(["/login", "/admin/login", "/login/"])(
    "does not navigate from %s",
    async (pathname) => {
      vi.stubEnv("BASE_URL", "/");
      const { replace } = setupWindow(pathname);
      const { toLogin } = await import("./toLogin");
      await toLogin();
      expect(replace).not.toHaveBeenCalled();
    },
  );

  it("keeps navigation local even when called from an iframe", async () => {
    vi.stubEnv("BASE_URL", "/");
    const { currentWindow, replace } = setupWindow();
    const postMessage = vi.fn();
    currentWindow.parent = { postMessage };
    const { toLogin } = await import("./toLogin");
    await toLogin();
    expect(replace).toHaveBeenCalledWith("/login");
    expect(postMessage).not.toHaveBeenCalled();
  });
});
