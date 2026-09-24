import { describe, expect, it, vi } from "vitest";

import { BaseMessageClient } from "./base";

class TestMessageClient extends BaseMessageClient {
  sent: Array<{ type: string; payload: unknown; options: object }> = [];

  /** 记录子类接收的发送请求，模拟特定窗口的实际投递。 */
  post(type: string, payload?: unknown, options: object = {}) {
    this.sent.push({ type, payload, options });
    return this.createPendingReceipt(options as { receiptId?: string });
  }
}

describe("BaseMessageClient", () => {
  it("creates a receipt ID and delegates requests to the subclass post method", () => {
    const client = new TestMessageClient();

    client.request("LOAD_DATA", { id: "item-1" });

    expect(client.sent).toHaveLength(1);
    expect(client.sent[0]).toEqual(
      expect.objectContaining({
        type: "LOAD_DATA",
        payload: { id: "item-1" },
        options: expect.objectContaining({
          receiptId: expect.stringMatching(/^LOAD_DATA-/),
        }),
      }),
    );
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
    client.initialized = true;

    client.destroy();

    expect(eventListener).toHaveBeenCalledWith("message", client.handleMessage);
    await expect(pending).rejects.toThrow("Message receipt manager destroyed");
    eventListener.mockRestore();
  });
});
