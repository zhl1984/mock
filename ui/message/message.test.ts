import { it, expect, vi, afterEach } from "vitest";
import { openMessage } from "./index";
afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});
it("renders isolated text without an iframe and confirms once while busy", () => {
  const action = vi.fn();
  const view = openMessage({
    kind: "confirm",
    props: { title: "<script>bad</script>", content: "body" },
    onAction: action,
  });
  const root = document.querySelector("[data-message-host]")!.shadowRoot!;
  expect(document.querySelector("iframe")).toBeNull();
  expect(root.querySelector("script")).toBeNull();
  const button = root.querySelector<HTMLButtonElement>(
    '[data-action="confirm"]',
  )!;
  button.click();
  button.click();
  expect(action).toHaveBeenCalledTimes(1);
  view.update({ busy: false });
  button.click();
  expect(action).toHaveBeenCalledTimes(2);
  view.destroy();
  expect(document.querySelector("[data-message-host]")).toBeNull();
});
it("cancels without putting the confirm button into loading", () => {
  vi.useFakeTimers();
  const action = vi.fn();
  openMessage({ kind: "confirm", props: {}, onAction: action });
  const root = document.querySelector("[data-message-host]")!.shadowRoot!;
  root.querySelector<HTMLButtonElement>('[data-action="cancel"]')!.click();
  expect(
    root.querySelector('[data-action="confirm"]')!.classList.contains("busy"),
  ).toBe(false);
  expect(root.querySelector('[role="dialog"]')!.getAttribute("aria-busy")).toBe(
    "false",
  );
  expect(action.mock.calls).toEqual([["cancel"], ["closed"]]);
  vi.advanceTimersByTime(200);
  expect(document.querySelector("[data-message-host]")).toBeNull();
});
it("auto closes message and reports a single close", () => {
  vi.useFakeTimers();
  const action = vi.fn();
  openMessage({
    kind: "message",
    props: { content: "done" },
    onAction: action,
  });
  vi.advanceTimersByTime(3300);
  expect(action).toHaveBeenCalledWith("closed");
  expect(document.querySelector("[data-message-host]")).toBeNull();
});
