// @vitest-environment node
import { AxiosError, type AxiosAdapter } from "axios";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  assign: vi.fn(),
  login: vi.fn(),
  modal: vi.fn(),
}));
vi.mock("ant-design-vue", () => ({ Modal: { error: mocks.modal } }));
vi.mock("@/router", () => ({ toLogin: mocks.login }));
vi.mock("@/locales", () => ({ i18n: { global: { t: (key: string) => key } } }));
import http from "./http";

/** 使用真实Axios拦截器，只在HTTP适配器边界模拟后端状态码。 */
function failed(status: number): AxiosAdapter {
  return async (config) => {
    throw new AxiosError(
      "Request failed",
      "ERR_BAD_REQUEST",
      config,
      undefined,
      {
        config,
        status,
        statusText: "Failed",
        headers: {},
        data: { message: "接口不存在" },
      },
    );
  };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", {
    location: { pathname: "/dataset-management/create", assign: mocks.assign },
  });
});
afterEach(() => vi.unstubAllGlobals());
it("默认请求404仍按既有规则跳转", async () => {
  await expect(
    http.get("/ordinary", { adapter: failed(404) }),
  ).rejects.toMatchObject({ status: 404 });
  expect(mocks.assign).toHaveBeenCalledWith("/404");
});
it("目录请求显式处理404，不导航也不弹全局错误", async () => {
  await expect(
    http.get("/upload-trial/folders", {
      adapter: failed(404),
      skipError: true,
      skipNotFoundRedirect: true,
    }),
  ).rejects.toMatchObject({ status: 404, message: "接口不存在" });
  expect(mocks.assign).not.toHaveBeenCalled();
  expect(mocks.modal).not.toHaveBeenCalled();
});
it("skipError本身不改变既有404导航语义", async () => {
  await expect(
    http.get("/ordinary", { adapter: failed(404), skipError: true }),
  ).rejects.toMatchObject({ status: 404 });
  expect(mocks.assign).toHaveBeenCalledWith("/404");
});
it("自行处理404的请求仍遵循401登录处理", async () => {
  await expect(
    http.get("/upload-trial/folders", {
      adapter: failed(401),
      skipError: true,
      skipNotFoundRedirect: true,
    }),
  ).rejects.toMatchObject({ status: 401 });
  expect(mocks.login).toHaveBeenCalledOnce();
});
