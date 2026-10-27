import type { TrackingEvent, TrackingService } from "@/utils/tracking/types";

/** 按调用时的浏览器能力选择服务；拒收和发送异常不切换通道。 */
export function preferBeacon(
  beacon: TrackingService,
  fallback: TrackingService,
): TrackingService {
  /** 根据浏览器能力调用同名接口，不参与业务分类分发。 */
  function invoke(method: keyof TrackingService, event: TrackingEvent) {
    const supported =
      typeof navigator !== "undefined" &&
      typeof navigator.sendBeacon === "function";
    return (supported ? beacon : fallback)[method](event);
  }
  return {
    /** 通用接口沿用所选通道提供的实现。 */
    recordEvent(event) {
      return invoke("recordEvent", event);
    },
    /** 仅缺少 Beacon API 时使用宿主对应的计时 HTTP 接口。 */
    recordHeartbeat(event) {
      return invoke("recordHeartbeat", event);
    },
  };
}
