import { afterEach, describe, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "./scenario";

vi.mock("@/router/toLogin", () => ({ toLogin: vi.fn() }));
import { toLogin } from "@/router/toLogin";

const clients: ScenarioMessageClient[] = [];

afterEach(() => {
  clients.splice(0).forEach((client) => client.destroy());
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("ScenarioMessageClient annotation state", () => {
  it("does not forward TO_LOGIN to business callbacks", () => {
    const onMessage = vi.fn();
    const client = new ScenarioMessageClient({ log: false, onMessage });
    clients.push(client);
    const frames = ["label", "qc"].map((type) =>
      client.createIframe(location.href, { type }),
    );
    for (const frame of frames) {
      client.handleMessage(
        new MessageEvent("message", {
          origin: location.origin,
          source: frame.contentWindow,
          data: {
            channel: "scenario-annotation",
            protocolVersion: "1.0",
            type: "TO_LOGIN",
            source: frame.dataset.scenarioPlatformType,
            target: "scenario",
          },
        }),
      );
    }

    expect(toLogin).toHaveBeenCalledTimes(2);
    expect(onMessage).not.toHaveBeenCalled();
  });

  it.each(["origin", "window", "identity", "target"])(
    "rejects TO_LOGIN with an invalid %s",
    (invalid) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      const frame = client.createIframe(location.href, { type: "label" });
      const send = vi.spyOn(frame.contentWindow!, "postMessage");
      client.handleMessage(
        new MessageEvent("message", {
          origin:
            invalid === "origin" ? "https://untrusted.test" : location.origin,
          source: invalid === "window" ? window : frame.contentWindow,
          data: {
            channel: "scenario-annotation",
            protocolVersion: "1.0",
            type: "TO_LOGIN",
            source: invalid === "identity" ? "qc" : "label",
            target: invalid === "target" ? "platform" : "scenario",
          },
        }),
      );

      expect(toLogin).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("routes custom endpoints independently and retains platform broadcast", async () => {
    const client = new ScenarioMessageClient({ log: false });
    clients.push(client);
    const actions = client.createIframe(location.href, { type: "actions" });
    const properties = client.createIframe(location.href, {
      type: "actionProperties",
    });
    const sendActions = vi.spyOn(actions.contentWindow!, "postMessage");
    const sendProperties = vi.spyOn(properties.contentWindow!, "postMessage");
    await client.post("CUSTOM_STATE", {}, { target: "actions" });
    expect(sendActions).toHaveBeenCalledOnce();
    expect(sendProperties).not.toHaveBeenCalled();
    await client.post("CUSTOM_STATE", {});
    expect(sendActions).toHaveBeenCalledTimes(2);
    expect(sendProperties).toHaveBeenCalledOnce();
    // 自定义身份之间沿用场景中继，来源仍须与登记的窗口身份一致。
    client.handleMessage(
      new MessageEvent("message", {
        source: actions.contentWindow,
        origin: location.origin,
        data: {
          channel: "scenario-annotation",
          protocolVersion: "1.0",
          source: "actions",
          target: "actionProperties",
          type: "CUSTOM_RELAY",
          payload: { value: 1 },
        },
      }),
    );
    expect(sendActions).toHaveBeenCalledTimes(2);
    expect(sendProperties).toHaveBeenLastCalledWith(
      expect.objectContaining({ source: "actions", type: "CUSTOM_RELAY" }),
      location.origin,
    );
  });

  it.each(["", " ", " actions", "actions ", "scenario", "platform"])(
    "rejects invalid or reserved iframe identity %j",
    (type) => {
      const client = new ScenarioMessageClient({ log: false });
      clients.push(client);
      expect(() => client.createIframe(location.href, { type })).toThrow();
    },
  );
  it("将样本级历史消息的 qcId 交给现有激活回调", () => {
    const active = vi.fn();
    const client = new ScenarioMessageClient({
      log: false,
      onAnnotationActive: active,
    });
    clients.push(client);
    const frame = client.createIframe(location.href, { type: "qc-history" });
    const payload = { qcId: "qc-1" };
    client.handleMessage(
      new MessageEvent("message", {
        source: frame.contentWindow,
        origin: location.origin,
        data: {
          channel: "scenario-annotation",
          protocolVersion: "1.0",
          source: "qc-history",
          target: "scenario",
          type: "ANNOTATION_ACTIVATE",
          payload,
        },
      }),
    );
    expect(active).toHaveBeenCalledWith(undefined, payload);
  });
  it("passes trusted scenario business messages to the custom callback", () => {
    const receive = vi.fn();
    const client = new ScenarioMessageClient({
      onMessage: receive,
      log: false,
    });
    clients.push(client);
    const frame = client.createIframe(location.href, { type: "label" });
    const message = {
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "label",
      target: "scenario",
      type: "CUSTOM_NOTICE",
      payload: { value: 1 },
    };
    // 外部消息必须通过已有来源校验，不能借自定义回调绕过窗口约束。
    client.handleMessage(
      new MessageEvent("message", {
        source: window,
        origin: location.origin,
        data: message,
      }),
    );
    expect(receive).not.toHaveBeenCalled();
    client.handleMessage(
      new MessageEvent("message", {
        source: frame.contentWindow,
        origin: location.origin,
        data: message,
      }),
    );
    expect(receive).toHaveBeenCalledExactlyOnceWith(message);
  });
  it("initializes context through URL and uses messages only for later changes", () => {
    const client = new ScenarioMessageClient();
    clients.push(client);
    const sendContext = vi.spyOn(client, "sendContext");
    const iframe = client.createIframe(location.href, { type: "label" });
    const post = vi.spyOn(iframe.contentWindow!, "postMessage");
    expect(post).not.toHaveBeenCalled();
    iframe.dispatchEvent(new Event("load"));
    expect(sendContext).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(new URL(iframe.src).searchParams.get("theme")).toBe("light");
    expect(new URL(iframe.src).searchParams.get("locale")).toBe("zh-CN");
    client.setContext({ theme: "dark", locale: "en-US" });
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: "SCENARIO_CONTEXT" }),
      location.origin,
    );
  });

  it("preserves explicit URL context and fills only missing parameters", () => {
    const client = new ScenarioMessageClient({
      params: { taskMode: "REWORK", itemMode: 0 },
    });
    clients.push(client);
    client.setContext({ theme: "dark", locale: "en-US" });
    const iframe = client.createIframe(
      "/panel?theme=light&layoutId=label-panel#details",
      { type: "label" },
    );
    const url = new URL(iframe.src);
    expect(url.searchParams.get("theme")).toBe("light");
    expect(url.searchParams.get("locale")).toBe("en-US");
    expect(url.searchParams.get("layoutId")).toBe("label-panel");
    expect(url.hash).toBe("#details");
    expect(url.searchParams.get("taskMode")).toBe("REWORK");
    expect(url.searchParams.get("itemMode")).toBe("0");
    const explicit = client.createIframe("/panel?locale=zh-CN&itemMode=1", {
      type: "label",
    });
    expect(new URL(explicit.src).searchParams.get("theme")).toBe("dark");
    expect(new URL(explicit.src).searchParams.get("locale")).toBe("zh-CN");
    expect(new URL(explicit.src).searchParams.get("itemMode")).toBe("1");
  });

  it("forwards platform state as a business message without caching it", () => {
    const receive = vi.fn();
    const client = new ScenarioMessageClient({
      onMessage: receive,
      log: false,
    });
    clients.push(client);
    const frame = client.createIframe(location.href, { type: "label" });
    const message = {
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "label",
      target: "scenario",
      type: "PLATFORM_STATE_SYNC",
      payload: { customBusinessData: true },
    };
    client.handleMessage(
      new MessageEvent("message", {
        source: frame.contentWindow,
        origin: location.origin,
        data: message,
      }),
    );
    expect(receive).toHaveBeenCalledWith(message);
    expect("state" in client).toBe(false);
  });
});
