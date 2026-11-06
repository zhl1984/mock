import { withBase } from "vitepress";
import type {
  EventProperties,
  HeartbeatOptions,
  HeartbeatActivity,
} from "../../../../src/utils/tracking/types";
import type {
  ActivityTimer,
  ActivityTimerOptions,
} from "../../../../src/utils/tracking/timer";

/** 只描述示例消费的公开接口，运行时始终使用发布产物，不打包业务源码。 */
export interface TrackingSDK {
  Tracking: new () => {
    record(
      type: string,
      key: string,
      properties?: EventProperties,
      pagePath?: string,
    ): void;
  };
  ActivityTimer: new (options?: ActivityTimerOptions) => ActivityTimer;
  Heartbeat: new (options?: HeartbeatOptions) => {
    start(
      key?: string,
      properties?: EventProperties,
      pagePath?: string,
    ): HeartbeatActivity;
    pause(): void;
    resume(): void;
    destroy(): void;
  };
  startActivityTracking(options: {
    eventKey?: string;
    properties?: EventProperties;
    pagePath?: string;
    heartbeat?: HeartbeatOptions;
    timer?: ActivityTimerOptions;
    pauseWhenHidden?: boolean;
  }): () => void;
}

/** 浏览器加载真实 ES 产物；失败后可再次加载，不在 SSR 期间访问浏览器。 */
export async function loadTrackingSDK(): Promise<TrackingSDK> {
  // Vite 会给动态相对路径追加 ?import，导致 public 文件进入源码转换。
  // 使用同源绝对 URL 保留浏览器原生加载，同时兼容站点部署 base。
  const url = new URL(withBase("/sdk/tracking.es.js"), window.location.origin);
  const sdk: unknown = await import(/* @vite-ignore */ url.href);
  // 边界校验拦截错误部署和返回 HTML 的静态路径。
  if (
    !sdk ||
    typeof sdk !== "object" ||
    !["Tracking", "ActivityTimer", "Heartbeat", "startActivityTracking"].every(
      (key) => typeof Reflect.get(sdk, key) === "function",
    )
  ) {
    throw new Error("SDK 产物不完整，请重新运行 yarn prepare:sdk");
  }
  return sdk as TrackingSDK;
}
