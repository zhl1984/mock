import { createTrackingService } from "./config";

/** Beacon 版本 Service；能力判断和降级由入口组合，不在发送失败后重试。 */
const service = createTrackingService((url, data) => {
  const body = new Blob([JSON.stringify(data)], {
    // 与 HTTP 通道使用相同 JSON body 协议。
    type: "application/json",
  });
  // false 仅保留诊断，不代表可以安全重发。
  if (!navigator.sendBeacon(url, body)) {
    throw new Error("Beacon did not accept the tracking event");
  }
});

export default service;
