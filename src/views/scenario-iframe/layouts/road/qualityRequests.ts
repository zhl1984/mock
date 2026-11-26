import { generateId } from "@/utils/id";
import type { QualityActionResult } from "../common/qualitySession";

type Action = "validate" | "locate";
type Request = Pick<QualityActionResult, "sessionId" | "requestId">;

/** 为单个 iframe 关联宿主回执，切换会话、撤权和超时均结束旧请求。 */
export function createRoadQualityRequests() {
  const waiting = new Map<
    string,
    {
      sessionId: string;
      action: Action;
      finish: (status: QualityActionResult["status"]) => void;
    }
  >();

  /** 注册后再发消息，宿主同步返回也能关联原始请求。 */
  function request(
    sessionId: string,
    action: Action,
    send: (payload: Request) => void,
  ): Promise<QualityActionResult> {
    const requestId = generateId();
    if (!sessionId)
      return Promise.resolve({ sessionId, requestId, status: "unavailable" });
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish("failed"), 10000);
      function finish(status: QualityActionResult["status"]) {
        clearTimeout(timer);
        waiting.delete(requestId);
        resolve({ sessionId, requestId, status });
      }
      waiting.set(requestId, { sessionId, action, finish });
      send({ sessionId, requestId });
    });
  }

  /** 忽略跨窗口、过期会话和用途不同的回执。 */
  function receive(action: Action, payload: unknown, sessionId?: string) {
    if (!payload || typeof payload !== "object") return;
    const result = payload as Partial<QualityActionResult>;
    const waiter = waiting.get(result.requestId ?? "");
    if (
      !waiter ||
      !sessionId ||
      waiter.sessionId !== sessionId ||
      result.sessionId !== sessionId ||
      waiter.action !== action ||
      (result.status !== "success" &&
        result.status !== "unavailable" &&
        result.status !== "failed")
    )
      return;
    waiter.finish(result.status);
  }

  /** 撤销写权限仅结束校验；关闭窗口同时结束定位。 */
  function cancel(action?: Action) {
    waiting.forEach((waiter) => {
      if (!action || waiter.action === action) waiter.finish("unavailable");
    });
  }
  return { request, receive, cancel };
}
