import { afterEach, describe, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "./scenario";
import { PlatformMessageClient } from "./platform";
import { scenarioIframeApi } from "../api";

const clients: ScenarioMessageClient[] = [];
afterEach(() => {
  clients.splice(0).forEach((client) => client.destroy());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** 在真实窗口校验入口回复协议消息，模拟 iframe 的握手与业务结果。 */
function receiver(
  client: ScenarioMessageClient,
  accepted: boolean,
  result: unknown = { status: true, data: { value: 1 } },
) {
  const frame = client.createIframe(location.href, { type: "label" });
  vi.spyOn(frame.contentWindow!, "postMessage").mockImplementation(
    (request: unknown) => {
      const message = request as {
        type: string;
        receiptId: string;
        handshakeId: string;
      };
      const reply = (type: string, payload: unknown) =>
        client.handleMessage(
          new MessageEvent("message", {
            source: frame.contentWindow,
            origin: location.origin,
            data: {
              ...message,
              channel: "scenario-annotation",
              protocolVersion: "1.0",
              source: "label",
              target: "scenario",
              type,
              payload,
            },
          }),
        );
      reply("RECEIPT_HANDSHAKE", { accepted });
      if (accepted) reply("RECEIPT_RESULT", result);
    },
  );
  return frame;
}

describe("按用途收集平台数据", () => {
  it.each(["submitAnnotations", "saveQualityIssue"] as const)(
    "%s 仅拒绝明确的 valid false，缺少 valid 仍可提交",
    async (method) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      const collect = vi.spyOn(client, "collectData");
      const api = vi
        .spyOn(
          client.api,
          method === "submitAnnotations" ? "submitSample" : method,
        )
        .mockResolvedValue({ success: true });
      collect.mockResolvedValueOnce([{ status: false }]);
      await expect(client[method]()).rejects.toThrow(
        "Collection validation failed",
      );
      expect(api).not.toHaveBeenCalled();
      collect.mockResolvedValueOnce([{ data: { frames: [] } }]);
      vi.spyOn(client.api, "saveAnnotations").mockResolvedValue(true);
      await client[method]();
      expect(api).toHaveBeenCalledOnce();
    },
  );
  it("exposes every API and isolates instance overrides", () => {
    const client = new ScenarioMessageClient({ log: false });
    const other = new ScenarioMessageClient({ log: false });
    clients.push(client, other);
    expect(client.api).toEqual(scenarioIframeApi);
    expect(client.api).not.toBe(scenarioIframeApi);
    expect(client.api).not.toBe(other.api);
    expect(client.api.submitSample).toBe(scenarioIframeApi.submitSample);
    const replacement = vi.spyOn(client.api, "getTaskInfo");
    expect(other.api.getTaskInfo).toBe(scenarioIframeApi.getTaskInfo);
    expect(other.api.getTaskInfo).not.toBe(replacement);
  });
  it.each(["reviewSample"] as const)(
    "%s 原样转交审核参数且不隐式提交意见",
    async (method) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      const collect = vi.spyOn(client, "collectData");
      const submit = vi.spyOn(client, "saveQualityIssue");
      const api = vi
        .spyOn(client.api, method)
        .mockResolvedValue({ success: true, message: "未调用 API" });
      const data = { reviewResult: "APPROVED" } as const;
      await expect(client[method](data)).resolves.toBe(true);
      expect(api).toHaveBeenCalledExactlyOnceWith(undefined, undefined, data);
      expect(api.mock.calls[0]![2]).toBe(data);
      expect(collect).not.toHaveBeenCalled();
      expect(submit).not.toHaveBeenCalled();
      api.mockRejectedValueOnce(new Error("review failed"));
      await expect(client[method](data)).rejects.toThrow("review failed");
    },
  );
  it("URL 初始化任务上下文，配置及单次审核参数依次覆盖且不污染默认值", async () => {
    const originalUrl = location.href;
    history.replaceState(
      null,
      "",
      "/?taskId=url-task&itemId=url-item&mode=quality",
    );
    try {
      const client = new ScenarioMessageClient({
        log: false,
        params: { taskId: "configured-task" },
      });
      clients.push(client);
      const approve = vi
        .spyOn(client.api, "reviewSample")
        .mockResolvedValue({ success: true, message: "done" });
      await client.reviewSample({ reviewResult: "APPROVED" });
      expect(approve).toHaveBeenCalledWith("configured-task", "url-item", {
        reviewResult: "APPROVED",
      });
      const input = {
        reviewResult: "REJECTED",
        reason: "check",
        feedbackType: "REQUIRED_CHANGE",
      } as const;
      await client.reviewSample(input, { itemId: "override-item" });
      expect(approve).toHaveBeenLastCalledWith(
        "configured-task",
        "override-item",
        input,
      );
      expect(client.params.itemId).toBe("url-item");
    } finally {
      history.replaceState(null, "", originalUrl);
    }
  });
  it.each([["saveQualityIssue", "quality-submit"]] as const)(
    "%s 只收集一次，明确补充任务字段并支持单次覆盖",
    async (method, purpose) => {
      const client = new ScenarioMessageClient({
        log: false,
        params: {
          taskId: "task",
          itemId: "item",
          mode: "annotation",
          ignored: "private",
        },
      });
      clients.push(client);
      receiver(client, true);
      const collect = vi.spyOn(client, "collectData");
      const api = vi.spyOn(client.api, method).mockResolvedValue(123);
      await expect(client[method]({ taskId: "override" })).resolves.toBe(true);
      expect(collect).toHaveBeenCalledExactlyOnceWith(purpose);
      const data = await collect.mock.results[0]!.value;
      expect(api).toHaveBeenCalledExactlyOnceWith("override", data[0].data);
      expect(client.params.taskId).toBe("task");
      expect(client.params.itemId).toBe("item");
    },
  );
  it("收集失败不调用 API，且覆写 API 不影响其他客户端", async () => {
    const client = new ScenarioMessageClient({ log: false });
    const other = new ScenarioMessageClient({ log: false });
    clients.push(client, other);
    vi.spyOn(client, "collectData").mockRejectedValue(new Error("invalid"));
    const original = other.api.submitSample;
    const api = vi.spyOn(client.api, "submitSample");
    await expect(client.submitAnnotations()).rejects.toThrow("invalid");
    expect(api).not.toHaveBeenCalled();
    expect(other.api.submitSample).toBe(original);
  });
  it("已接受但业务超时会失败，而不是按不参与跳过", async () => {
    vi.useFakeTimers();
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    const frame = receiver(client, false);
    vi.mocked(frame.contentWindow!.postMessage).mockImplementation(
      (request: unknown) => {
        const message = request as Record<string, unknown>;
        client.handleMessage(
          new MessageEvent("message", {
            source: frame.contentWindow,
            origin: location.origin,
            data: {
              ...message,
              source: "label",
              target: "scenario",
              type: "RECEIPT_HANDSHAKE",
              payload: { accepted: true },
            },
          }),
        );
      },
    );
    const result = client.collectData("annotation-submit", {
      receiptTimeout: 500,
    });
    const check = expect(result).rejects.toThrow("Message receipt timeout");
    await vi.advanceTimersByTimeAsync(500);
    await check;
  });

  it("移除参与窗口会取消收集等待", async () => {
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    const frame = client.createIframe(location.href, { type: "label" });
    const result = client.collectData("quality-submit");
    const check = expect(result).rejects.toThrow("Collection target removed");
    client.removeIframe(frame);
    await check;
  });

  it("业务校验失败阻止提交", async () => {
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    const frame = receiver(client, true);
    vi.mocked(frame.contentWindow!.postMessage).mockImplementation(
      (request: unknown) => {
        const message = request as Record<string, unknown>;
        for (const response of [
          { type: "RECEIPT_HANDSHAKE", payload: { accepted: true } },
          {
            type: "RECEIPT_RESULT",
            payload: { status: false, message: "invalid field" },
          },
        ])
          client.handleMessage(
            new MessageEvent("message", {
              source: frame.contentWindow,
              origin: location.origin,
              data: {
                ...message,
                source: "label",
                target: "scenario",
                ...response,
              },
            }),
          );
      },
    );
    await expect(client.collectData("annotation-submit")).resolves.toEqual([
      expect.objectContaining({
        status: false,
        message: "invalid field",
      }),
    ]);
    const api = vi.spyOn(client.api, "submitSample");
    await expect(client.submitAnnotations()).rejects.toThrow("invalid field");
    expect(api).not.toHaveBeenCalled();
  });

  it.each([false, 0, "", null, { custom: "result" }])(
    "透传无需校验的回执 %j",
    async (payload) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      const result = { status: true, message: "", data: payload };
      const frame = receiver(client, true, result);
      await expect(
        client.requestPeer("custom", {
          type: "label",
          targetWindow: frame.contentWindow,
          targetOrigin: location.origin,
        }),
      ).resolves.toEqual(result);
    },
  );
  it("汇总同类型的独立 iframe 并跳过不参与的目标", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const client = new ScenarioMessageClient({ log: true });
    clients.push(client);
    receiver(client, true);
    receiver(client, false);
    receiver(client, true);
    const result = await client.collectData("annotation-draft");
    expect(result).toHaveLength(2);
    expect(
      result.map(({ iframeId, platformType }) => ({ iframeId, platformType })),
    ).toEqual([
      { iframeId: 0, platformType: "label" },
      { iframeId: 2, platformType: "label" },
    ]);
    expect(result).not.toContain(undefined);
    expect(log).toHaveBeenCalledWith("[Scenario] collectData", {
      purpose: "annotation-draft",
      results: result,
    });
    expect(result.map((item: { data: unknown }) => item.data)).toEqual([
      { value: 1 },
      { value: 1 },
    ]);
  });

  it("支持调用方自定义收集用途并原样发送给平台", async () => {
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    const frame = receiver(client, true);
    const result = await client.collectData("custom-export");
    expect(result).toHaveLength(1);
    expect(frame.contentWindow!.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "COLLECT_DATA",
        payload: { purpose: "custom-export" },
      }),
      location.origin,
    );
  });

  it("没有目标或所有目标不响应时返回空数组", async () => {
    vi.useFakeTimers();
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    await expect(client.collectData("annotation-draft")).resolves.toEqual([]);
    client.createIframe(location.href, { type: "label" });
    const result = client.collectData("annotation-submit");
    await vi.advanceTimersByTimeAsync(200);
    await expect(result).resolves.toEqual([]);
  });

  it("平台根据 purpose 接受并在业务完成后回复数据", async () => {
    const send = vi.spyOn(window, "postMessage").mockImplementation(() => {});
    const platform = new PlatformMessageClient({
      type: "label",
      log: false,
      targetWindow: window,
      collectHandlers: {
        "annotation-draft": async () => ({ status: true, data: { count: 2 } }),
      },
    });
    try {
      platform.handleMessage(
        new MessageEvent("message", {
          source: window,
          origin: location.origin,
          data: {
            channel: "scenario-annotation",
            protocolVersion: "1.0",
            source: "scenario",
            target: "label",
            type: "COLLECT_DATA",
            receiptId: "r",
            handshakeId: "h",
            payload: { purpose: "annotation-draft" },
          },
        }),
      );
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
      expect(send).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          type: "RECEIPT_HANDSHAKE",
          payload: { accepted: true },
        }),
        location.origin,
      );
      expect(send).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          type: "RECEIPT_RESULT",
          payload: { status: true, data: { count: 2 } },
        }),
        location.origin,
      );
    } finally {
      platform.destroy();
    }
  });
});
