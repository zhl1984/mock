// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Heartbeat } from "./heartbeat";
import service from "@/api/tracking/http";
vi.mock("@/api/tracking/http", () => ({
  default: { recordEvent: vi.fn(), recordHeartbeat: vi.fn() },
}));
import type { TrackingEvent } from "./types";

/** 读取 Heartbeat 写入的普通事件参数，通用事件类型不依赖心跳。 */
function info(event: TrackingEvent | undefined) {
  return event?.properties;
}

let hidden = false;
let clock = 0;
const instances: Heartbeat[] = [];

/** 用受控单调时钟验证实际时差，防止实现按心跳次数累计。 */
function advance(ms: number) {
  clock += ms;
  vi.advanceTimersByTime(ms);
}

/** 通过真实 DOM 事件驱动可见性策略。 */
function setHidden(value: boolean) {
  hidden = value;
  document.dispatchEvent(new Event("visibilitychange"));
}

/** 收集业务事件，不模拟计时和活动生命周期。 */
function create(options: ConstructorParameters<typeof Heartbeat>[0] = {}) {
  const events: TrackingEvent[] = [];
  vi.mocked(service.recordHeartbeat).mockImplementation((event) => {
    events.push(event);
  });
  const heartbeat = new Heartbeat({ intervalMs: 1000, ...options });
  instances.push(heartbeat);
  return { heartbeat, events };
}

beforeEach(() => {
  vi.useFakeTimers();
  clock = 0;
  hidden = false;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
});
afterEach(() => {
  instances.splice(0).forEach((instance) => instance.destroy());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Heartbeat lifecycle", () => {
  it("retains the event key, target snapshot and original page across lifecycle reports", () => {
    const { heartbeat, events } = create();
    const properties = { taskId: 12, itemId: 34 };
    const activity = heartbeat.start(
      "annotation.working",
      properties,
      "/original",
    );
    properties.itemId = 99;
    advance(1000);
    activity.end();
    expect(
      events.map((event) => ({
        eventType: event.eventType,
        eventKey: event.eventKey,
        pagePath: event.pagePath,
        itemId: event.properties.itemId,
      })),
    ).toEqual(
      Array.from({ length: 3 }, () => ({
        eventType: "heartbeat",
        eventKey: "annotation.working",
        pagePath: "/original",
        itemId: 34,
      })),
    );
  });
  it("emits one tick after a delayed callback without replaying missed heartbeats", () => {
    const { heartbeat, events } = create();
    const activity = heartbeat.start("working");
    clock = 8000;
    vi.advanceTimersByTime(1000);
    expect(info(events.at(-1))?.action).toBe("TICK");
    expect(events).toHaveLength(2);
    activity.end();
  });
  it("pauses while hidden and resumes without counting hidden time", () => {
    const { heartbeat, events } = create();
    const activity = heartbeat.start("working", { id: 1 });
    advance(400);
    setHidden(true);
    advance(5000);
    expect(events).toHaveLength(1);
    setHidden(false);
    advance(1000);
    activity.end();
    activity.end();
    expect(events.map((value) => info(value))).toEqual([
      { id: 1, action: "ENTER" },
      { id: 1, action: "TICK" },
      { id: 1, action: "LEAVE" },
    ]);
    expect(
      events.every(
        (event) =>
          event.eventType === "heartbeat" && event.eventKey === "working",
      ),
    ).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    [true, false, 2],
    [false, true, 1],
    [false, false, 2],
  ])(
    "separates hidden timing %s from sending %s",
    (pauseWhenHidden, suspendHeartbeatWhenHidden, count) => {
      const { heartbeat, events } = create({
        pauseWhenHidden,
        suspendHeartbeatWhenHidden,
      });
      setHidden(true);
      const activity = heartbeat.start("working");
      advance(1000);
      expect(events).toHaveLength(count);
      activity.end();
      expect(info(events.at(-1))?.action).toBe("LEAVE");
    },
  );

  it("handles initially hidden pages and concurrent activities independently", () => {
    setHidden(true);
    const { heartbeat, events } = create();
    const first = heartbeat.start("working");
    advance(3000);
    setHidden(false);
    advance(200);
    const second = heartbeat.start("working");
    advance(300);
    heartbeat.end(first.id);
    second.end();
    expect(first.id).not.toBe(second.id);
    expect(
      events
        .filter((value) => info(value)?.action === "LEAVE")
        .map((value) => info(value)?.action),
    ).toEqual(["LEAVE", "LEAVE"]);
  });

  it("honors report flags and destroys timers and listeners without implicit end", () => {
    const { heartbeat, events } = create({
      reportOnStart: false,
      reportOnEnd: false,
    });
    const first = heartbeat.start("working");
    advance(1000);
    first.end();
    heartbeat.start("working");
    heartbeat.destroy();
    setHidden(true);
    setHidden(false);
    advance(5000);
    expect(events).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(() => heartbeat.start("working")).toThrow();
  });

  it("can emit final records on destroy exactly once", () => {
    const { heartbeat, events } = create({
      reportOnDestroy: true,
      reportOnEnd: false,
    });
    heartbeat.start("working");
    advance(300);
    heartbeat.destroy();
    heartbeat.destroy();
    expect(info(events.at(-1))).toMatchObject({
      action: "LEAVE",
    });
    expect(events).toHaveLength(2);
  });

  it.each([0, -1, NaN, Infinity, 2147483648])(
    "rejects invalid timer interval %s",
    (intervalMs) => {
      expect(() => create({ intervalMs })).toThrow(RangeError);
    },
  );
});
