// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Heartbeat } from "./heartbeat";
import * as service from "@/api/tracking";
vi.mock("@/api/tracking", () => ({
  recordEvent: vi.fn(),
  recordHeartbeat: vi.fn(),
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
  it("ends a segment on pause and starts a new one on resume", () => {
    const { heartbeat, events } = create();
    const activity = heartbeat.start();
    heartbeat.pause();
    heartbeat.pause();
    advance(5000);
    expect(events.map((event) => event.properties.action)).toEqual([
      "ENTER",
      "LEAVE",
    ]);
    heartbeat.resume();
    heartbeat.resume();
    advance(1000);
    activity.end();
    expect(events.map((event) => event.properties.action)).toEqual([
      "ENTER",
      "LEAVE",
      "ENTER",
      "TICK",
      "LEAVE",
    ]);
    expect(events.map((event) => event.properties.requestSeq)).toEqual([
      0, 1, 0, 1, 2,
    ]);
    expect(events[0]?.properties.clientId).toBe(events[1]?.properties.clientId);
    expect(events[2]?.properties.clientId).toBe(events[4]?.properties.clientId);
    expect(events[0]?.properties.clientId).not.toBe(
      events[2]?.properties.clientId,
    );
  });
  it("does not repeat LEAVE when ending or destroying a paused activity", () => {
    const { heartbeat, events } = create();
    const activity = heartbeat.start();
    heartbeat.pause();
    activity.end();
    heartbeat.destroy();
    heartbeat.resume();
    advance(5000);
    expect(events.map((event) => event.properties.action)).toEqual([
      "ENTER",
      "LEAVE",
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("defers a new activity while paused until resume and closes it on destroy", () => {
    const { heartbeat, events } = create();
    heartbeat.pause();
    heartbeat.start();
    advance(5000);
    expect(events).toHaveLength(0);
    heartbeat.resume();
    heartbeat.destroy();
    expect(events.map((event) => event.properties.action)).toEqual([
      "ENTER",
      "LEAVE",
    ]);
  });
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
      reportOnDestroy: false,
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
