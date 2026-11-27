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
  localStorage.clear();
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
  container.querySelectorAll<HTMLButtonElement>(".login-mode-tab")[0]!.click();
  await nextTick();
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
  it("默认填入可登录账号并直接建立满权限会话", async () => {
    loginApi.mockImplementation(async (input) => {
      const { startDemoSession } = await import("@/mock/auth/session");
      if (input.loginName !== "admin" || input.loginPassword !== "demo123456")
        throw new Error("错误的默认账号");
      return { user: startDemoSession(input.platform) };
    });
    const { container, pinia } = await mountLoginPage();
    const inputs = container.querySelectorAll<HTMLInputElement>("input");
    expect(inputs[0]!.value).toBe("admin");
    expect(inputs[1]!.value).toBe("demo123456");
    container
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await vi.waitFor(() =>
      expect(routerReplace).toHaveBeenCalledWith("/label-management"),
    );
    const store = useUserStore(pinia);
    expect(store.user?.roleCode).toBe("R0");
    const { MENU_TREE } = await import("@/router/menuTree");
    expect(store.menus).toEqual(MENU_TREE);
  });

  it("手机号填写完整后可以获取验证码并进入倒计时", async () => {
    const { container } = await mountLoginPage();
    container
      .querySelectorAll<HTMLButtonElement>(".login-mode-tab")[0]!
      .click();
    await nextTick();
    const phoneInput = container.querySelector<HTMLInputElement>("input");
    const codeButton = container.querySelector<HTMLButtonElement>(
      ".verification-code-button",
    );

    expect(codeButton?.disabled).toBe(false);
    phoneInput!.value = "13800138000";
    phoneInput!.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    expect(codeButton?.disabled).toBe(false);

    codeButton?.click();
    await vi.waitFor(() => {
      expect(codeButton?.textContent?.trim()).toBe("60秒后重试");
    });
    expect(codeButton?.disabled).toBe(true);
  });

  it("使用内置验证码进入本地会话", async () => {
    const { container, pinia } = await mountAndSubmit("13800138000", "999999");

    expect(loginApi).not.toHaveBeenCalled();
    const store = useUserStore(pinia);
    await vi.waitFor(() => {
      expect(store.user?.loginName).toBe("admin");
      expect(routerReplace).toHaveBeenCalledWith("/label-management");
    });
    expect(localStorage.getItem("ui-demo-auth-platform")).toBe("1");
    expect(container.textContent).not.toContain("Role not found");
  });

  it("部署模式也展示无效密码错误且不建立会话", async () => {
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
  it("布局加载失败不会清除已登录用户", async () => {
    loginApi.mockImplementation(async () => {
      const { startDemoSession } = await import("@/mock/auth/session");
      return { user: startDemoSession(1) };
    });
    routerReplace.mockRejectedValueOnce(
      new Error("Failed to fetch dynamically imported module"),
    );
    const { container, pinia } = await mountLoginPage();
    container
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await vi.waitFor(() =>
      expect(container.textContent).toContain(
        "Failed to fetch dynamically imported module",
      ),
    );
    expect(useUserStore(pinia).user?.roleCode).toBe("R0");
  });
});
