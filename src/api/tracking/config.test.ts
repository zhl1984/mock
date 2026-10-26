import { afterEach, expect, it, vi } from "vitest";
import { createTrackingService } from "./config";
import { preferBeacon } from "@/utils/tracking/service";
import beacon from "./beacon";

afterEach(() => vi.unstubAllGlobals());

it.each([undefined, null, "start", 1, {}])(
  "rejects an invalid action before requesting: %s",
  (action) => {
    const post = vi.fn();
    expect(() =>
      createTrackingService(post).recordHeartbeat({
        eventType: "heartbeat",
        eventKey: "working",
        pagePath: "/work",
        properties: {
          taskId: 1,
          itemId: 2,
          ...(action === undefined ? {} : { action }),
        },
      }),
    ).toThrow(TypeError);
    expect(post).not.toHaveBeenCalled();
  },
);

it.each([
  ["start", "ENTER"],
  ["heartbeat", "TICK"],
  ["end", "LEAVE"],
] as const)("maps %s to the JSON body action %s", (type, action) => {
  const post = vi.fn();
  createTrackingService(post).recordHeartbeat({
    // 接口方法不根据分类分发，其他分类也可显式调用该接口。
    eventType: "custom-timing",
    eventKey: "working",
    pagePath: "/work",
    properties: {
      ...{ taskId: 12, itemId: 34 },
      activityId: "a",
      action,
      elapsedMs: 100,
    },
  });
  expect(post).toHaveBeenCalledWith(
    expect.stringContaining("/api/task-items/12/items/34/heartbeat"),
    { action },
  );
});

it("validates target IDs for each activity before requesting", () => {
  const post = vi.fn();
  expect(() =>
    createTrackingService(post).recordHeartbeat({
      eventType: "heartbeat",
      eventKey: "working",
      pagePath: "/work",
      properties: {
        ...{ taskId: 0, itemId: 1 },
        activityId: "a",
        action: "ENTER",
        elapsedMs: 0,
      },
    }),
  ).toThrow(RangeError);
  expect(post).not.toHaveBeenCalled();
});

it("keeps ordinary events on console", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const post = vi.fn();
  const event = {
    eventType: "action",
    eventKey: "saved",
    pagePath: "/work",
    // 即使附带同名参数，普通事件也不能误发至心跳接口。
    properties: { heartbeat: {}, action: "ENTER" },
  };
  createTrackingService(post).recordEvent(event);
  expect(post).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith("[Tracking]", event);
  log.mockRestore();
});

it.each([true, false])(
  "uses Beacon without fallback when accepted=%s",
  async (accepted) => {
    const sendBeacon = vi.fn().mockReturnValue(accepted);
    vi.stubGlobal("navigator", { sendBeacon });
    const fallback = { recordEvent: vi.fn(), recordHeartbeat: vi.fn() };
    const service = preferBeacon(beacon, fallback);
    const event = {
      eventType: "heartbeat",
      eventKey: "working",
      pagePath: "/work",
      properties: {
        taskId: 1,
        itemId: 2,
        activityId: "a",
        action: "LEAVE" as const,
        elapsedMs: 1,
      },
    };
    if (accepted) service.recordHeartbeat(event);
    else
      expect(() => service.recordHeartbeat(event)).toThrow(
        "Beacon did not accept",
      );
    expect(JSON.parse(await sendBeacon.mock.calls[0]![1].text())).toEqual({
      action: "LEAVE",
    });
    expect(fallback.recordHeartbeat).not.toHaveBeenCalled();
  },
);

it("only falls back when Beacon is absent, not when it throws", () => {
  const event = {
    eventType: "heartbeat",
    eventKey: "working",
    pagePath: "/work",
    properties: {
      ...{ taskId: 1, itemId: 2 },
      activityId: "a",
      action: "ENTER" as const,
      elapsedMs: 0,
    },
  };
  const fallback = { recordEvent: vi.fn(), recordHeartbeat: vi.fn() };
  const service = preferBeacon(beacon, fallback);
  vi.stubGlobal("navigator", {});
  service.recordHeartbeat(event);
  expect(fallback.recordHeartbeat).toHaveBeenCalledTimes(1);
  vi.stubGlobal("navigator", {
    sendBeacon: () => {
      throw new Error("blocked");
    },
  });
  expect(() => service.recordHeartbeat(event)).toThrow("blocked");
  expect(fallback.recordHeartbeat).toHaveBeenCalledTimes(1);
});
