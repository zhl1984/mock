import http from "@/api/http";

/** 统一埋点 POST 发送器：浏览器支持 Beacon 时直接发送，否则使用 HTTP 实现。 */
export function postTracking(
  url: string,
  body: Record<string, unknown>,
): void | Promise<unknown> {
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.sendBeacon === "function"
  ) {
    const payload = new Blob([JSON.stringify(body)], {
      type: "application/json",
    });
    if (!navigator.sendBeacon(url, payload)) {
      throw new Error("Beacon did not accept the tracking event");
    }
    return;
  }
  return http.post(url, body, {
    skipError: true,
    autoCancel: false,
    validateStatus: () => true,
  });
}
