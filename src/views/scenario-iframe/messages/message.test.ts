import { it, expect, vi, afterEach } from "vitest";
import { MessageHost, MessageRequests } from "./message";
import { PlatformMessageClient } from "./platform";
afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});
it("exposes the native overlay API through the actual platform SDK", () => {
  const postMessage = vi.fn();
  const targetWindow = { postMessage } as unknown as Window;
  const client = new PlatformMessageClient({
    type: "property",
    targetWindow,
    log: false,
  });
  const handle = client.openMessage({
    kind: "confirm",
    props: { title: "delete" },
  });
  expect(postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ type: "MESSAGE_OPEN", target: "scenario" }),
    window.location.origin,
  );
  handle.close();
  client.destroy();
});
it("isolates ownership and returns events to the requesting window only", () => {
  const send = vi.fn();
  const host = new MessageHost({ context: {}, sendToRecipients: send });
  const first = { element: document.createElement("iframe"), type: "property" };
  const other = { element: document.createElement("iframe"), type: "property" };
  document.body.append(first.element, other.element);
  host.receive(
    {
      type: "MESSAGE_OPEN",
      payload: { id: "one", kind: "confirm", props: { title: "delete" } },
    },
    first,
  );
  host.receive({ type: "MESSAGE_CLOSE", payload: { id: "one" } }, other);
  expect(document.querySelector("[data-message-host]")).not.toBeNull();
  document
    .querySelector("[data-message-host]")!
    .shadowRoot!.querySelector<HTMLButtonElement>('[data-action="confirm"]')!
    .click();
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({ payload: { id: "one", action: "confirm" } }),
    [first],
  );
  host.destroy();
  expect(document.querySelector("[data-message-host]")).toBeNull();
});
it("keeps callbacks local and ignores duplicate and late asynchronous results", async () => {
  const post = vi.fn();
  const client = new MessageRequests({ post });
  let done: ((value: boolean) => void) | undefined;
  const confirm = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        done = resolve;
      }),
  );
  const closed = vi.fn();
  const handle = client.open({
    kind: "confirm",
    props: {},
    on: { confirm, close: closed },
  });
  const id = post.mock.calls[0]![1].id;
  expect(post.mock.calls[0]![1]).not.toHaveProperty("on");
  await client.receive({
    type: "MESSAGE_EVENT",
    payload: { id, action: "opened" },
  });
  const pending = client.receive({
    type: "MESSAGE_EVENT",
    payload: { id, action: "confirm" },
  });
  await client.receive({
    type: "MESSAGE_EVENT",
    payload: { id, action: "confirm" },
  });
  expect(confirm).toHaveBeenCalledTimes(1);
  handle.close();
  done?.(false);
  await pending;
  expect(closed).toHaveBeenCalledTimes(1);
  expect(post).not.toHaveBeenCalledWith("MESSAGE_UPDATE", expect.anything());
  client.destroy();
});
it("failed confirmation unlocks the current overlay for retry", async () => {
  const post = vi.fn();
  const client = new MessageRequests({ post });
  const error = vi.fn();
  client.open({
    kind: "confirm",
    props: {},
    on: { confirm: () => Promise.reject(new Error("failed")), error },
  });
  const id = post.mock.calls[0]![1].id;
  await client.receive({
    type: "MESSAGE_EVENT",
    payload: { id, action: "confirm" },
  });
  expect(error).toHaveBeenCalledOnce();
  expect(post).toHaveBeenLastCalledWith("MESSAGE_UPDATE", { id, busy: false });
  client.destroy();
});
