import { createApp, nextTick } from "vue";
import Antd, { message } from "ant-design-vue";
import { createPinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { i18n } from "@/locales";
import { useUserStore } from "@/stores/user";
import { AuthApiError } from "@/api/auth";

const loginApi = vi.hoisted(() => vi.fn());
const routerReplace = vi.hoisted(() => vi.fn());

vi.mock("./components/LoginParticleBackground.vue", () => ({
  default: { render: () => null },
}));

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

/** 只操作当前可交互的表单，覆盖登录方式切换后的提交。 */
async function submitPassword(container: HTMLElement) {
  container
    .querySelector<HTMLButtonElement>('[aria-label="切换到密码登录"]')
    ?.click();
  await nextTick();
  const form = container.querySelector("form:not([inert])")!;
  const [account, password] = form.querySelectorAll("input");
  account!.value = "admin";
  account!.dispatchEvent(new Event("input", { bubbles: true }));
  password!.value = "valid-password";
  password!.dispatchEvent(new Event("input", { bubbles: true }));
  await nextTick();
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

describe("login local design session", () => {
  it("默认展示验证码登录且可以切换为密码登录", async () => {
    const { container } = await mountLoginPage();

    const switchButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="切换到密码登录"]',
    )!;
    expect(
      Array.from(
        container.querySelectorAll<HTMLInputElement>("form:not([inert]) input"),
      ).map((input) => input.placeholder),
    ).toEqual(["请输入手机号", "请输入验证码"]);

    switchButton.click();
    await nextTick();

    expect(switchButton.getAttribute("aria-label")).toBe("切换到验证码登录");
    expect(
      Array.from(
        container.querySelectorAll<HTMLInputElement>("form:not([inert]) input"),
      ).map((input) => input.placeholder),
    ).toEqual(["请输入账号", "请输入密码"]);
  });

  it("手机号填写完整后可以获取验证码并进入倒计时", async () => {
    const { container } = await mountLoginPage();
    const phoneInput = container.querySelector<HTMLInputElement>("input");
    const codeButton =
      container.querySelector<HTMLButtonElement>(".code-button");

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

  it("密码登录请求成功后仍恢复本地设计会话", async () => {
    loginApi.mockResolvedValue({});
    const { pinia, container } = await mountLoginPage();
    await submitPassword(container);

    await vi.waitFor(() =>
      expect(loginApi).toHaveBeenCalledWith({
        loginName: "admin",
        loginPassword: "valid-password",
        platform: 1,
      }),
    );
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

  it("登录接口拒绝时显示原错误，不创建设计会话", async () => {
    vi.stubEnv("DEV", false);
    loginApi.mockRejectedValue(new AuthApiError("110004", "Role not found"));
    const { container, pinia } = await mountLoginPage();
    await submitPassword(container);

    await vi.waitFor(() => expect(loginApi).toHaveBeenCalledOnce());
    await vi.waitFor(() =>
      expect(container.textContent).toContain("Role not found"),
    );
    expect(useUserStore(pinia).user).toBeNull();
    expect(routerReplace).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("local-design-admin-session")).toBeNull();
  });
});
