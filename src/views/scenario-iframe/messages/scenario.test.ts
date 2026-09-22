import { afterEach, describe, expect, it, vi } from "vitest";
import { ScenarioMessageClient } from "./scenario";

const clients: ScenarioMessageClient[] = [];

/** 登记真实 iframe 并通过浏览器事件入口模拟平台状态通知。 */
function setup() {
  const client = new ScenarioMessageClient();
  clients.push(client);
  const iframe = client.createIframe(location.href, { type: "label" });
  client.init();
  const post = vi.spyOn(iframe.contentWindow!, "postMessage");
  /** 允许覆盖来源信息，验证不可信消息不会改变场景状态。 */
  function dispatch(payload: unknown, overrides: MessageEventInit = {}) {
    window.dispatchEvent(
      new MessageEvent("message", {
        source: iframe.contentWindow,
        origin: location.origin,
        data: {
          channel: "scenario-annotation",
          protocolVersion: "1.0",
          source: "label",
          target: "scenario",
          type: "PLATFORM_STATE_SYNC",
          payload,
        },
        ...overrides,
      }),
    );
  }
  return { client, dispatch, post };
}

afterEach(() => {
  clients.splice(0).forEach((client) => client.destroy());
  vi.restoreAllMocks();
});

describe("ScenarioMessageClient annotation state", () => {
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
    const client = new ScenarioMessageClient();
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
    const explicit = client.createIframe("/panel?locale=zh-CN", {
      type: "label",
    });
    expect(new URL(explicit.src).searchParams.get("theme")).toBe("dark");
    expect(new URL(explicit.src).searchParams.get("locale")).toBe("zh-CN");
  });

  it("starts empty and stores state without broadcasting it", () => {
    const { client, dispatch, post } = setup();
    expect(client.state).toEqual({});
    const state = { status: true, errorMessage: "", data: { annotations: [] } };
    dispatch(state);
    expect(client.state).toEqual({ label: state });
    expect(post).not.toHaveBeenCalled();
  });

  it("replaces a successful state with a business error including null data", () => {
    const { client, dispatch } = setup();
    dispatch({ status: true, errorMessage: "", data: {} });
    const state = { status: false, errorMessage: "属性未填写", data: null };
    dispatch(state);
    expect(client.state).toEqual({ label: state });
  });

  it("ignores malformed payloads and untrusted origins without losing the previous state", () => {
    const { client, dispatch } = setup();
    const state = { status: true, errorMessage: "", data: {} };
    dispatch(state);
    for (const payload of [
      null,
      [],
      {},
      { status: "true", errorMessage: "", data: {} },
      { status: true, data: {} },
      { status: true, errorMessage: "" },
    ])
      dispatch(payload);
    dispatch(
      { status: false, errorMessage: "invalid origin", data: null },
      { origin: "https://untrusted.example" },
    );
    dispatch(state, { source: window });
    expect(client.state).toEqual({ label: state });
  });

  it("keeps platform states separate and rejects a forged platform identity", () => {
    const { client, dispatch } = setup();
    const labelState = {
      status: true,
      errorMessage: "",
      data: { objects: [] },
    };
    dispatch(labelState);
    const qc = client.createIframe(location.href, { type: "qc" });
    const qcState = {
      status: false,
      errorMessage: "待复核",
      data: { count: 2 },
    };
    const message = {
      channel: "scenario-annotation",
      protocolVersion: "1.0",
      source: "qc",
      target: "scenario",
      type: "PLATFORM_STATE_SYNC",
      payload: qcState,
    };
    dispatch(qcState, { source: qc.contentWindow, data: message });
    expect(client.state).toEqual({ label: labelState, qc: qcState });
    // label 窗口不能冒充 qc，缓存键只取已校验的登记类型。
    dispatch(qcState, { data: message });
    const nextLabelState = {
      ...labelState,
      status: false,
      errorMessage: "必填属性缺失",
    };
    dispatch(nextLabelState);
    expect(client.state).toEqual({ label: nextLabelState, qc: qcState });
  });
});
