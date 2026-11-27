import { expect, it, vi } from "vitest";
import http, { getHttpResponseMessage } from "./http";
/** 历史客户端入口拒绝任何请求，避免新代码误用后悄悄联网。 */
it("拒绝真实 HTTP 调用且没有创建传输", async () => {
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  for (const method of [
    http.get,
    http.post,
    http.put,
    http.patch,
    http.delete,
    http.request,
  ])
    await expect(method("/api/example")).rejects.toThrow(
      "UI branch forbids HTTP",
    );
  expect(network).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
it("错误消息仍按业务内层优先读取", () => {
  expect(
    getHttpResponseMessage({ message: "外层", data: { message: "业务" } }),
  ).toBe("业务");
  expect(getHttpResponseMessage(null)).toBeUndefined();
});
