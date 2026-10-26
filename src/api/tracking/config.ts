import type { TrackingService } from "@/utils/tracking/types";

/** 心跳请求体；生命周期动作由调用方提供，API 层校验后发送。 */
export interface HeartbeatBody {
  /** 进入、周期心跳或离开，不要求三个阶段完整送达。 */
  action: "ENTER" | "TICK" | "LEAVE";
}

/** 三种发送实现共用的最小 POST 能力，不等待后端业务确认。 */
export type TrackingPost = (
  url: string,
  body: HeartbeatBody,
) => void | Promise<unknown>;

/** 定义独立接口能力，各传输服务共用协议，不参与事件类型分发。 */
export function createTrackingService(post: TrackingPost): TrackingService {
  return {
    /** 通用接口尚未确定，暂时只输出完整事件供开发调试。 */
    recordEvent(event) {
      console.log("[Tracking]", event);
    },
    /** 计时接口独立适配路径和 JSON action，不判断调用方的分类。 */
    recordHeartbeat(event) {
      const { taskId, itemId, action } = event.properties;
      // 通用附带参数可能是任意 JSON 值，必须收窄为接口允许的动作。
      if (action !== "ENTER" && action !== "TICK" && action !== "LEAVE") {
        throw new TypeError("action must be ENTER, TICK or LEAVE");
      }
      // 在每次请求前校验，防止不同活动向非法任务或样本路径发送。
      if (
        ![taskId, itemId].every(
          (id) => typeof id === "number" && Number.isSafeInteger(id) && id > 0,
        )
      ) {
        throw new RangeError(
          "taskId and itemId must be positive safe integers",
        );
      }
      const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
      return post(
        `${base}/api/task-items/${taskId}/items/${itemId}/heartbeat`,
        { action },
      );
    },
  };
}
