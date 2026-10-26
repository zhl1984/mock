import { postTracking } from "@/api/beacon";
import type { TrackingEvent } from "@/utils/tracking/types";

/** 心跳请求体；生命周期动作由调用方提供，API 层校验后发送。 */
export interface HeartbeatBody {
  /** 进入、周期心跳或离开，不要求三个阶段完整送达。 */
  action: "ENTER" | "TICK" | "LEAVE";
}

/** 通用接口尚未确定，暂时只输出完整事件供开发调试。 */
export function recordEvent(event: TrackingEvent): void {
  console.log("[Tracking]", event);
}

/** 校验心跳参数后发送对应的生命周期动作。 */
export function recordHeartbeat(event: TrackingEvent): void | Promise<unknown> {
  const { taskId, itemId, action } = event.properties;
  if (action !== "ENTER" && action !== "TICK" && action !== "LEAVE") {
    throw new TypeError("action must be ENTER, TICK or LEAVE");
  }
  if (
    ![taskId, itemId].every(
      (id) => typeof id === "number" && Number.isSafeInteger(id) && id > 0,
    )
  ) {
    throw new RangeError("taskId and itemId must be positive safe integers");
  }
  const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  return postTracking(
    `${base}/api/task-items/${taskId}/items/${itemId}/heartbeat`,
    { action },
  );
}
