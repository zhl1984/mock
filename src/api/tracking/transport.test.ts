import { afterEach, expect, it, vi } from "vitest";
import platformService from "./http";
import sdkService from "./sdk";

const posts = vi.hoisted(() => ({ platform: vi.fn(), sdk: vi.fn() }));
vi.mock("@/api/http", () => ({ default: { post: posts.platform } }));
vi.mock("@/api/http-sdk", () => ({ default: { post: posts.sdk } }));

const event = {
  eventType: "heartbeat",
  eventKey: "working",
  pagePath: "/work",
  properties: {
    ...{ taskId: 12, itemId: 34 },
    activityId: "a",
    action: "ENTER" as const,
    elapsedMs: 0,
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

// API 实现只执行自身请求，不因浏览器能力切换通道。
it.each([
  ["platform", platformService],
  ["sdk", sdkService],
] as const)(
  "direct %s import remains HTTP when Beacon exists",
  (_name, service) => {
    const sendBeacon = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { sendBeacon });
    service.recordHeartbeat(event);
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(
      _name === "platform" ? posts.platform : posts.sdk,
    ).toHaveBeenCalledTimes(1);
  },
);

// 两个入口必须降级到自身请求层，避免 SDK 误引入平台依赖。
it.each([
  ["platform", platformService, posts.platform, posts.sdk],
  ["sdk", sdkService, posts.sdk, posts.platform],
] as const)(
  "direct %s import falls back to its HTTP implementation",
  (_name, service, post, other) => {
    vi.stubGlobal("navigator", {});
    service.recordHeartbeat(event);
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining("/api/task-items/12/items/34/heartbeat"),
      { action: "ENTER" },
      expect.objectContaining({ autoCancel: false }),
    );
    expect(other).not.toHaveBeenCalled();
  },
);
