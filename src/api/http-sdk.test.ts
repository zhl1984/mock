import { afterEach, describe, expect, it, vi } from "vitest";
import http from "./http-sdk";
import { requestLogin } from "@/router/toLogin";

vi.mock("@/router/toLogin", () => ({ requestLogin: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("fetch SDK transport", () => {
  it("sends PUT data and DELETE config.data using the requested methods", async () => {
    const fetcher = vi.fn().mockImplementation(async () => new Response(""));
    vi.stubGlobal("fetch", fetcher);
    await http.put("/example", { name: "updated" });
    await http.delete("/example", {
      data: { ids: [1] },
      params: { force: true },
    });
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({
      method: "PUT",
      body: '{"name":"updated"}',
    });
    expect(fetcher.mock.calls[1]?.[1]).toMatchObject({
      method: "DELETE",
      body: '{"ids":[1]}',
    });
    expect(fetcher.mock.calls[1]?.[0].searchParams.get("force")).toBe("true");
  });
  it("sends Cookie and JSON, returning HTTP 400 for business validation", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response('{"code":"1"}', { status: 400 }));
    vi.stubGlobal("fetch", fetcher);
    const result = await http.post(
      "/example",
      { id: 1 },
      { params: { pageNo: 2 } },
    );
    expect(result.data).toEqual({ code: "1" });
    expect(fetcher.mock.calls[0]![0].searchParams.get("pageNo")).toBe("2");
    expect(fetcher.mock.calls[0]![1]).toMatchObject({
      credentials: "include",
      body: '{"id":1}',
    });
  });

  it("rejects HTTP failures with inner message and status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response('{"message":"outer","data":{"message":"inner"}}', {
          status: 401,
        }),
      ),
    );
    await expect(http.get("/example")).rejects.toMatchObject({
      name: "SdkHttpError",
      status: 401,
      message: "inner",
    });
    expect(requestLogin).toHaveBeenCalledOnce();
  });

  it.each(["navigation", "body"])(
    "preserves 401 when %s fails",
    async (failure) => {
      const cause = new Error("unavailable");
      const response = new Response("", { status: 401 });
      if (failure === "navigation")
        vi.mocked(requestLogin).mockRejectedValueOnce(cause);
      else vi.spyOn(response, "text").mockRejectedValueOnce(cause);
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      await expect(http.get("/private")).rejects.toMatchObject({
        status: 401,
        code: "ERR_BAD_REQUEST",
        originalError: cause,
      });
      expect(requestLogin).toHaveBeenCalledOnce();
    },
  );

  it("cancels the previous request with the same autoCancel key", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementationOnce(
          (_url, config: RequestInit) =>
            new Promise((_resolve, reject) => {
              config.signal?.addEventListener("abort", () =>
                reject(new DOMException("Aborted", "AbortError")),
              );
            }),
        )
        .mockResolvedValueOnce(new Response("")),
    );
    const first = expect(
      http.get("/example", { autoCancel: true }),
    ).rejects.toMatchObject({ code: "ERR_CANCELED" });
    await http.get("/example", { autoCancel: true });
    await first;
  });
});
