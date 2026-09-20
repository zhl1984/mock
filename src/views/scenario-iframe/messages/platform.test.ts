import { afterEach, describe, expect, it, vi } from "vitest";

import { PlatformMessageClient } from "./platform";

const clients: PlatformMessageClient[] = [];

afterEach(() => clients.splice(0).forEach((client) => client.destroy()));

/** 向平台客户端派发来自顶级场景窗口的受控协议消息。 */
function dispatchScenarioMessage(type: string) {
  window.dispatchEvent(
    new MessageEvent("message", {
      source: window,
      origin: window.location.origin,
      data: {
        channel: "scenario-annotation",
        protocolVersion: "1.0",
        source: "scenario",
        target: "label",
        type,
      },
    }),
  );
}

describe("PlatformMessageClient", () => {
  it("maps the save collection message to save mode", () => {
    const onCollectRequest = vi.fn();
    const client = new PlatformMessageClient({
      type: "label",
      targetWindow: window,
      targetOrigin: window.location.origin,
      onCollectRequest,
    });
    clients.push(client);
    client.init();

    dispatchScenarioMessage("COLLECT_SAVE_DATA");

    expect(onCollectRequest).toHaveBeenCalledWith({ mode: "save" });
  });

  it("maps the submit collection message to submit mode", () => {
    const onCollectRequest = vi.fn();
    const client = new PlatformMessageClient({
      type: "label",
      targetWindow: window,
      targetOrigin: window.location.origin,
      onCollectRequest,
    });
    clients.push(client);
    client.init();

    dispatchScenarioMessage("COLLECT_SUBMIT_DATA");

    expect(onCollectRequest).toHaveBeenCalledWith({ mode: "submit" });
  });
});
