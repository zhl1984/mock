import { describe, expect, it, vi } from "vitest";

import { BaseMessageClient } from "./base";

class TestMessageClient extends BaseMessageClient {
  sent: Array<{ type: string; payload: unknown; options: object }> = [];

  /** 记录子类接收的发送请求，模拟特定窗口的实际投递。 */
  post(type: string, payload?: unknown, options: object = {}) {
    this.sent.push({ type, payload, options });
    return this.createPendingReceipt(
      options as {
        receiptId?: string;
        handshakeId?: string;
        handshakeTimeout?: number;
        receiptTimeout?: number;
      },
    );
  }
}

describe("BaseMessageClient", () => {
  it("starts listening during construction and stops after destroy", () => {
    const client = new TestMessageClient();
    const receive = vi.spyOn(client, "onMessage");
    const event = new MessageEvent("message", {
      data: {
        channel: "scenario-annotation",
        protocolVersion: "1.0",
        type: "NOTICE",
      },
    });
    window.dispatchEvent(event);
    expect(receive).toHaveBeenCalledTimes(1);
    client.destroy();
    window.dispatchEvent(event);
    expect(receive).toHaveBeenCalledTimes(1);
  });
  it("creates a receipt ID and delegates requests to the subclass post method", () => {
    const client = new TestMessageClient();

    const pending = client.request("LOAD_DATA", { id: "item-1" });
    void pending.catch(() => undefined);

    expect(client.sent).toHaveLength(1);
    expect(client.sent[0]).toEqual(
      expect.objectContaining({
        type: "LOAD_DATA",
        payload: { id: "item-1" },
        options: expect.objectContaining({
          receiptId: expect.stringMatching(/^LOAD_DATA-/),
          handshakeId: expect.stringMatching(/^LOAD_DATA-.*-handshake$/),
        }),
      }),
    );
  });

  it("waits for handshake acceptance before resolving the business receipt", async () => {
    vi.useFakeTimers();
    const client = new TestMessageClient();
    const pending = client.request("LOAD_DATA", { id: "item-1" });
    const { receiptId, handshakeId } = client.sent[0]!.options as {
      receiptId: string;
      handshakeId: string;
    };

    client.resolveHandshake(handshakeId, receiptId, true);
    client.resolveReceipt(receiptId, { value: 1 });

    await expect(pending).resolves.toEqual({ value: 1 });
    vi.useRealTimers();
  });

  it("rejects immediately when the receiver declines the handshake", async () => {
    const client = new TestMessageClient();
    const pending = client.request("LOAD_DATA", { id: "item-1" });
    const { receiptId, handshakeId } = client.sent[0]!.options as {
      receiptId: string;
      handshakeId: string;
    };

    client.resolveHandshake(handshakeId, receiptId, false);

    await expect(pending).rejects.toThrow("Message receipt handshake rejected");
  });

  it("rejects when the receiver does not acknowledge within the handshake window", async () => {
    vi.useFakeTimers();
    const client = new TestMessageClient();
    const pending = client.request("LOAD_DATA", undefined, {
      handshakeTimeout: 200,
    });
    const handled = pending.catch((error) => error);

    await vi.advanceTimersByTimeAsync(200);
    await expect(pending).rejects.toThrow("Message receipt handshake timeout");
    await handled;
    vi.useRealTimers();
  });

  it("resolves an outstanding receipt through the shared receipt manager", async () => {
    const client = new TestMessageClient();
    const pending = client.createPendingReceipt({ receiptId: "receipt-1" });

    const resolved = client.resolveReceipt("receipt-1", { accepted: true });

    expect(resolved).toBe(true);
    await expect(pending).resolves.toEqual({ accepted: true });
  });

  it("removes the browser listener and rejects pending receipts on destroy", async () => {
    const client = new TestMessageClient();
    const eventListener = vi.spyOn(window, "removeEventListener");
    const pending = client.createPendingReceipt({ receiptId: "receipt-2" });

    client.destroy();

    expect(eventListener).toHaveBeenCalledWith("message", client.handleMessage);
    await expect(pending).rejects.toThrow("Message receipt manager destroyed");
    eventListener.mockRestore();
  });
});
