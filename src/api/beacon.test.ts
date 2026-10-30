import { afterEach, expect, it, vi } from "vitest";
import { postTracking } from "./beacon";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/http", () => ({ default: { post } }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("sends JSON through Beacon without invoking HTTP", async () => {
  const sendBeacon = vi.fn().mockReturnValue(true);
  vi.stubGlobal("navigator", { sendBeacon });
  postTracking("/events", { action: "ENTER" });
  expect(post).not.toHaveBeenCalled();
  expect(JSON.parse(await sendBeacon.mock.calls[0]![1].text())).toEqual({
    action: "ENTER",
  });
});

it("falls back to HTTP only when Beacon is unavailable", () => {
  vi.stubGlobal("navigator", {});
  postTracking("/events", { action: "TICK" });
  expect(post).toHaveBeenCalledWith(
    "/events",
    { action: "TICK" },
    expect.objectContaining({ autoCancel: false }),
  );
});

it("does not resend through HTTP when Beacon rejects or throws", () => {
  const sendBeacon = vi.fn().mockReturnValue(false);
  vi.stubGlobal("navigator", { sendBeacon });
  expect(() => postTracking("/events", {})).toThrow("Beacon did not accept");
  sendBeacon.mockImplementation(() => {
    throw new Error("blocked");
  });
  expect(() => postTracking("/events", {})).toThrow("blocked");
  expect(post).not.toHaveBeenCalled();
});
