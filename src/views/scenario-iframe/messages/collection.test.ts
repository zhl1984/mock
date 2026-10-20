import { afterEach, describe, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "./scenario";
import { PlatformMessageClient } from "./platform";
import {
  saveScenarioAnnotationDraftApi,
  submitScenarioAnnotationsApi,
  submitScenarioQualityDataApi,
  approveScenarioQualityApi,
  rejectScenarioQualityApi,
} from "../api";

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
  result: unknown = { valid: true, data: { value: 1 } },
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
  it.each(["submitAnnotations", "submitQuality"] as const)(
    "%s 仅拒绝明确的 valid false，缺少 valid 仍可提交",
    async (method) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      const collect = vi.spyOn(client, "collectData");
      const api = vi
        .spyOn(client.api, method)
        .mockResolvedValue({ success: true });
      collect.mockResolvedValueOnce([{ valid: false }]);
      await expect(client[method]()).rejects.toThrow(
        "Collection validation failed",
      );
      expect(api).not.toHaveBeenCalled();
      collect.mockResolvedValueOnce([{ data: { custom: true } }]);
      await client[method]();
      expect(api).toHaveBeenCalledOnce();
    },
  );
  it("客户端只映射写入与审核 API，不暴露布局查询接口", () => {
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    expect(client.api).toEqual({
      saveAnnotationDraft: saveScenarioAnnotationDraftApi,
      submitAnnotations: submitScenarioAnnotationsApi,
      submitQuality: submitScenarioQualityDataApi,
      approveQuality: approveScenarioQualityApi,
      rejectQuality: rejectScenarioQualityApi,
    });
  });
  it.each([
    ["saveAnnotationDraft", "annotation-draft"],
    ["submitAnnotations", "annotation-submit"],
    ["submitQuality", "quality-submit"],
    ["approveQuality", "quality-approve"],
    ["rejectQuality", "quality-reject"],
  ] as const)("%s 仅输出调用方参数，不隐式收集", async (method, purpose) => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    const frame = receiver(client, true);
    const collect = vi.spyOn(client, "collectData");
    const snapshot = { annotations: [], customPayload: { value: 2 } };
    const result = await client.api[method](snapshot);
    expect(collect).not.toHaveBeenCalled();
    expect(frame.contentWindow!.postMessage).not.toHaveBeenCalled();
    expect(result.success).toBe(true);
    expect(result.message).toContain("未调用 API");
    expect(log).toHaveBeenCalledWith("[ScenarioMessageClient] API 参数", {
      purpose,
      snapshot,
    });
    expect(result.snapshot).toBe(snapshot);
  });
  it.each(["approveQuality", "rejectQuality"] as const)(
    "%s 原样转交审核参数且不隐式提交意见",
    async (method) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      const collect = vi.spyOn(client, "collectData");
      const submit = vi.spyOn(client, "submitQuality");
      const api = vi
        .spyOn(client.api, method)
        .mockResolvedValue({ success: true, message: "未调用 API" });
      const data = {
        taskId: "annotation-1",
        itemId: "sample-1",
        mode: "quality",
      };
      await client[method](data);
      expect(api).toHaveBeenCalledExactlyOnceWith(data);
      expect(api.mock.calls[0]![0]).toEqual(data);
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
        .spyOn(client.api, "approveQuality")
        .mockResolvedValue({ success: true, message: "done" });
      const reject = vi
        .spyOn(client.api, "rejectQuality")
        .mockResolvedValue({ success: true, message: "done" });
      await client.approveQuality();
      expect(approve).toHaveBeenCalledWith({
        taskId: "configured-task",
        itemId: "url-item",
        mode: "quality",
      });
      await client.rejectQuality({ itemId: "override-item", reason: "check" });
      expect(reject).toHaveBeenCalledWith({
        taskId: "configured-task",
        itemId: "override-item",
        mode: "quality",
        reason: "check",
      });
      expect(client.params.itemId).toBe("url-item");
    } finally {
      history.replaceState(null, "", originalUrl);
    }
  });
  it.each([
    ["saveAnnotationDraft", "annotation-draft"],
    ["submitAnnotations", "annotation-submit"],
    ["submitQuality", "quality-submit"],
  ] as const)(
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
      const api = vi
        .spyOn(client.api, method)
        .mockResolvedValue({ success: true, message: "done" });
      await expect(
        client[method]({ itemId: "override", extra: true }),
      ).resolves.toEqual({
        success: true,
        message: "done",
      });
      expect(collect).toHaveBeenCalledExactlyOnceWith(purpose);
      const data = await collect.mock.results[0]!.value;
      expect(api).toHaveBeenCalledExactlyOnceWith({
        taskId: "task",
        itemId: "override",
        mode: "annotation",
        data,
        extra: true,
      });
      expect((api.mock.calls[0]![0] as { data: unknown }).data).toBe(data);
      expect(client.params.itemId).toBe("item");
    },
  );
  it("收集失败不调用 API，且覆写 API 不影响其他客户端", async () => {
    const client = new ScenarioMessageClient({ log: false });
    const other = new ScenarioMessageClient({ log: false });
    clients.push(client, other);
    vi.spyOn(client, "collectData").mockRejectedValue(new Error("invalid"));
    const original = other.api.submitAnnotations;
    const api = vi.spyOn(client.api, "submitAnnotations");
    await expect(client.submitAnnotations()).rejects.toThrow("invalid");
    expect(api).not.toHaveBeenCalled();
    expect(other.api.submitAnnotations).toBe(original);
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
            payload: { valid: false, errors: [{ message: "invalid field" }] },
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
        valid: false,
        errors: [{ message: "invalid field" }],
      }),
    ]);
    const api = vi.spyOn(client.api, "submitAnnotations");
    await expect(client.submitAnnotations()).rejects.toThrow("invalid field");
    expect(api).not.toHaveBeenCalled();
  });

  it.each([false, 0, "", null, { custom: "result" }])(
    "透传无需校验的回执 %j",
    async (payload) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      const frame = receiver(client, true, payload);
      await expect(
        client.requestPeer("custom", {
          type: "label",
          targetWindow: frame.contentWindow,
          targetOrigin: location.origin,
        }),
      ).resolves.toEqual(payload);
    },
  );
  it("汇总同类型的独立 iframe 并跳过不参与的目标", async () => {
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    receiver(client, true);
    receiver(client, false);
    receiver(client, true);
    const result = await client.collectData("annotation-draft");
    expect(result).toHaveLength(2);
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
        "annotation-draft": async () => ({ valid: true, data: { count: 2 } }),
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
          payload: { valid: true, data: { count: 2 } },
        }),
        location.origin,
      );
    } finally {
      platform.destroy();
    }
  });
});
