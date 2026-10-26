import { afterEach, describe, expect, it, vi } from "vitest";
import { Tracking } from "./tracking";
import service from "@/api/tracking/http";
vi.mock("@/api/tracking/http", () => ({
  default: { recordEvent: vi.fn(), recordHeartbeat: vi.fn() },
}));

describe("Tracking error isolation", () => {
  it("uses fixed heartbeat routing and defaults other types to the generic interface", () => {
    const tracker = new Tracking();
    tracker.record("heartbeat", "working");
    tracker.record("action", "saved");
    tracker.record("unknown", "saved");
    expect(service.recordHeartbeat).toHaveBeenCalledTimes(1);
    expect(service.recordEvent).toHaveBeenCalledTimes(2);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });
  it("reads the current URL per call and accepts an explicit page address", () => {
    const report = vi.mocked(service.recordEvent);
    const tracker = new Tracking();
    tracker.record("page", "opened");
    expect(report).toHaveBeenLastCalledWith({
      eventType: "page",
      eventKey: "opened",
      properties: {},
      pagePath: location.href,
    });
    tracker.record("custom", "opened", {}, "/host");
    expect(report).toHaveBeenLastCalledWith({
      eventType: "custom",
      eventKey: "opened",
      properties: {},
      pagePath: "/host",
    });
  });
  it("snapshots properties so caller mutations cannot change a recorded event", () => {
    const tracker = new Tracking();
    const properties = { nested: { value: 1 } };
    tracker.record("action", "saved", properties);
    properties.nested.value = 2;
    expect(vi.mocked(service.recordEvent).mock.calls[0]?.[0]).toMatchObject({
      eventType: "action",
      eventKey: "saved",
      pagePath: location.href,
      properties: { nested: { value: 1 } },
    });
    expect(
      vi.mocked(service.recordEvent).mock.calls[0]?.[0],
    ).not.toHaveProperty("occurredAt");
  });

  it("logs synchronous errors without interrupting the caller", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const error = new Error("offline");
    vi.mocked(service.recordEvent).mockImplementation(() => {
      throw error;
    });
    const tracker = new Tracking();
    expect(() => tracker.record("action", "saved")).not.toThrow();
    expect(log).toHaveBeenCalledWith("[Tracking]", error);
  });

  it("handles rejected requests without creating unhandled rejections", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const error = new Error("offline");
    vi.mocked(service.recordEvent).mockRejectedValue(error);
    const tracker = new Tracking();
    tracker.record("action", "saved");
    await Promise.resolve();
    expect(log).toHaveBeenCalledWith("[Tracking]", error);
  });
});
