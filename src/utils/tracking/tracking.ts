import http from "@/api/tracking/http";
import beacon from "@/api/tracking/beacon";
import { preferBeacon } from "./service";
import type { EventProperties, TrackingService } from "./types";

/** 手动记录入口；传输错误只用于诊断，不影响业务流程。 */
export class Tracking {
  // 固定使用平台 HTTP 作为降级服务，构造时不接受外部配置。
  private readonly service = preferBeacon(beacon, http);
  // 事件类型仅决定接口，未知类型统一使用通用接口。
  private readonly routes = new Map<string, keyof TrackingService>([
    ["heartbeat", "recordHeartbeat"],
  ]);
  /** 按类型和事件标识快照参数；页面地址默认取当前窗口，不生成前端时间戳。 */
  record(
    eventType: string,
    eventKey: string,
    properties: EventProperties = {},
    pagePath: string = location.href,
  ): void {
    try {
      const event = {
        eventType,
        eventKey,
        properties: JSON.parse(JSON.stringify(properties)) as EventProperties,
        pagePath,
      };
      // 同时接住同步异常和异步拒绝，避免未处理的 Promise rejection。
      const route = this.routes.get(eventType) ?? "recordEvent";
      void Promise.resolve(this.service[route](event)).catch(
        (error: unknown) => {
          console.error("[Tracking]", error);
        },
      );
    } catch (error) {
      console.error("[Tracking]", error);
    }
  }
}
