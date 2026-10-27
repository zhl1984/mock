import { afterEach, expect, it, vi } from "vitest";
import * as service from "./tracking";
const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/beacon", () => ({ postTracking: post }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each([undefined, null, "start", 1, {}])(
  "rejects an invalid action before requesting: %s",
  (action) => {
    expect(() =>
      service.recordHeartbeat({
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
  service.recordHeartbeat({
    // 接口方法不根据分类分发，其他分类也可显式调用该接口。
    eventType: "custom-timing",
    eventKey: "working",
    pagePath: "/work",
    properties: {
      ...{ taskId: 12, itemId: 34 },
      activityId: "a",
      clientId: "segment-a",
      requestSeq: 0,
      action,
      elapsedMs: 100,
    },
  });
  expect(post).toHaveBeenCalledWith(
    expect.stringContaining("/dashboard/work-session/heartbeat"),
    { taskId: 12, itemId: 34, clientId: "segment-a", requestSeq: 0, action },
  );
});

it("validates target IDs for each activity before requesting", () => {
  expect(() =>
    service.recordHeartbeat({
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
  const event = {
    eventType: "action",
    eventKey: "saved",
    pagePath: "/work",
    // 即使附带同名参数，普通事件也不能误发至心跳接口。
    properties: { heartbeat: {}, action: "ENTER" },
  };
  service.recordEvent(event);
  expect(post).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith("[Tracking]", event);
  log.mockRestore();
});
