import { createApp, nextTick } from "vue";
import Antd, { message } from "ant-design-vue";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import { useUserStore } from "@/stores/user";
import { AuthApiError } from "@/api/auth";

const loginApi = vi.hoisted(() => vi.fn());
const routerReplace = vi.hoisted(() => vi.fn());

vi.mock("@/api/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/auth")>();
  return { ...actual, loginApi };
});
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRoute: () => ({
      name: "login",
      query: { redirect: "/label-management" },
    }),
    useRouter: () => ({ replace: routerReplace }),
  };
});

import LoginPage from "./index.vue";

let dispose = () => {};

beforeEach(() => {
  dispose = () => {};
  sessionStorage.clear();
  loginApi.mockReset();
  routerReplace.mockReset();
  vi.spyOn(message, "success").mockImplementation(() => undefined as never);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  dispose();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  document.body.innerHTML = "";
});

async function mountLoginPage() {
  const container = document.createElement("div");
  document.body.append(container);
  const pinia = createPinia();
  const app = createApp(LoginPage);
  app.use(pinia).use(i18n).use(Antd);
  app.mount(container);
  dispose = () => app.unmount();

  await nextTick();
  return { container, pinia };
}

async function mountAndSubmit(account: string, password = "valid-password") {
  const { container, pinia } = await mountLoginPage();

  const inputs = container.querySelectorAll<HTMLInputElement>("input");
  inputs[0]!.value = account;
  inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
  inputs[1]!.value = password;
  inputs[1]!.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  container
    .querySelector("form")
    ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await nextTick();

  return { container, pinia };
}

describe("login local design session", () => {
  it("默认展示验证码登录且可以切换为密码登录", async () => {
    const { container } = await mountLoginPage();

    const modeButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".login-mode-tab"),
    );
    expect(modeButtons.map((button) => button.textContent?.trim())).toEqual([
      "验证码登录",
      "密码登录",
    ]);
    expect(modeButtons[0]?.getAttribute("aria-selected")).toBe("true");
    expect(
      Array.from(container.querySelectorAll<HTMLInputElement>("input")).map(
        (input) => input.placeholder,
      ),
    ).toEqual(["请输入手机号", "请输入验证码"]);

    modeButtons[1]?.click();
    await nextTick();

    expect(modeButtons[1]?.getAttribute("aria-selected")).toBe("true");
    expect(
      Array.from(container.querySelectorAll<HTMLInputElement>("input")).map(
        (input) => input.placeholder,
      ),
    ).toEqual(["请输入账号", "请输入密码"]);
  });

  it("手机号填写完整后可以获取验证码并进入倒计时", async () => {
    const { container } = await mountLoginPage();
    const phoneInput = container.querySelector<HTMLInputElement>("input");
    const codeButton = container.querySelector<HTMLButtonElement>(
      ".verification-code-button",
    );

    expect(codeButton?.disabled).toBe(true);
    phoneInput!.value = "13800138000";
    phoneInput!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(codeButton?.disabled).toBe(false);

    codeButton?.click();
    await nextTick();
    expect(codeButton?.textContent?.trim()).toBe("60秒后重试");
    expect(codeButton?.disabled).toBe(true);
  });

  it("开发环境任意非空验证码凭据直接进入本地设计会话且不请求登录接口", async () => {
    const { container, pinia } = await mountAndSubmit("13800138000", "123456");

    expect(loginApi).not.toHaveBeenCalled();
    const store = useUserStore(pinia);
    await vi.waitFor(() => {
      expect(store.user?.loginName).toBe("admin");
      expect(routerReplace).toHaveBeenCalledWith("/label-management");
    });
    expect(Object.fromEntries(Object.entries(sessionStorage))).toEqual({
      "local-design-admin-session": "1",
    });
    expect(container.textContent).not.toContain("Role not found");
  });

  it("生产环境继续调用登录接口且不启用本地设计会话", async () => {
    vi.stubEnv("DEV", false);
    loginApi.mockRejectedValue(new AuthApiError("110004", "Role not found"));
    const { container, pinia } = await mountLoginPage();
    const passwordTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".login-mode-tab"),
    ).find((button) => button.textContent?.trim() === "密码登录");
    passwordTab?.click();
    await nextTick();

    const inputs = container.querySelectorAll<HTMLInputElement>("input");
    inputs[0]!.value = "admin";
    inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
    inputs[1]!.value = "valid-password";
    inputs[1]!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    container
      .querySelector("form")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await nextTick();

    await vi.waitFor(() => expect(loginApi).toHaveBeenCalledOnce());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("Role not found"),
    );
    expect(useUserStore(pinia).user).toBeNull();
    expect(routerReplace).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("local-design-admin-session")).toBeNull();
  });
});
