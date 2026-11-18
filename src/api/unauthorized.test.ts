import { AxiosError, type AxiosAdapter } from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import http from "@/api/http";
import { requestLogin } from "@/router/toLogin";

vi.mock("@/router/toLogin", () => ({ requestLogin: vi.fn() }));

const originalAdapter = http.defaults.adapter;

afterEach(() => {
  http.defaults.adapter = originalAdapter;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** 使用真实拦截器模拟服务端 401，验证通知后不会把失败当作成功响应。 */
const unauthorized: AxiosAdapter = async (config) => {
  throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
    status: 401,
    statusText: "Unauthorized",
    headers: {},
    config,
    data: {},
  });
};

describe("Axios 401 navigation", () => {
  it("calls toLogin when already at top and preserves rejection", async () => {
    http.defaults.adapter = unauthorized;
    await expect(http.get("/private")).rejects.toMatchObject({ status: 401 });
    expect(requestLogin).toHaveBeenCalledOnce();
  });

  it("preserves HTTP 401 when login navigation fails", async () => {
    const cause = new Error("Navigation failed");
    vi.mocked(requestLogin).mockRejectedValueOnce(cause);
    http.defaults.adapter = unauthorized;
    await expect(http.get("/private")).rejects.toMatchObject({
      status: 401,
      cause,
    });
  });
});
