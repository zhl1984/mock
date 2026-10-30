import { postTracking } from "@/api/beacon";
import type { TrackingEvent } from "@/utils/tracking/types";

/** 心跳请求体；生命周期动作由调用方提供，API 层校验后发送。 */
export interface HeartbeatBody {
  /** 当前统计目标。 */
  taskId: number;
  itemId: number;
  /** 一段 ENTER 到 LEAVE 的唯一标识。 */
  clientId: string;
  /** ENTER 为 0，后续 TICK 和 LEAVE 单调递增。 */
  requestSeq: number;
  /** 进入、周期心跳或离开，不要求三个阶段完整送达。 */
  action: "ENTER" | "TICK" | "LEAVE";
}

/** 通用接口尚未确定，暂时只输出完整事件供开发调试。 */
export function recordEvent(event: TrackingEvent): void {
  console.log("[Tracking]", event);
}

/** 校验心跳参数后发送对应的生命周期动作。 */
export function recordHeartbeat(event: TrackingEvent): void | Promise<unknown> {
  const { taskId, itemId, clientId, requestSeq, action } = event.properties;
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
  // 段标识与序号由心跳层维护，手动调用接口时同样必须满足协议。
  if (typeof clientId !== "string" || !clientId.trim()) {
    throw new TypeError("clientId must be a non-empty string");
  }
  if (
    typeof requestSeq !== "number" ||
    !Number.isSafeInteger(requestSeq) ||
    requestSeq < 0 ||
    (action === "ENTER" && requestSeq !== 0)
  ) {
    throw new RangeError(
      "requestSeq must be a non-negative safe integer and ENTER must use 0",
    );
  }
  const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  return postTracking(`${base}/dashboard/work-session/heartbeat`, {
    taskId,
    itemId,
    clientId,
    requestSeq,
    action,
  });
}
